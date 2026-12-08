import { defaultLayout, furniture } from './data/furniture';
import { room } from './data/room';
import {
  contactLength,
  doorSwing,
  overlapAllowed,
  wallContacts,
  wallFaces,
  fixtureRect,
  footprint,
  footprintSize,
  sizedDef,
  rectHitsSwing,
  rectInsidePolygon,
  rectsOverlap,
} from './geometry';
import type { FurnitureDef, LayoutFile, Placement, Settings } from './types';

const STORAGE_KEY = 'cozy-paradise:v2';

/** Pieces that turn their front into the room when pushed against a wall (back / long side to the wall). */
const WALL_KINDS = new Set(['wardrobe', 'open-wardrobe', 'shelf', 'sideboard', 'sideboard-shelf', 'nightstand', 'bed', 'sofa', 'desk', 'trestle-table', 'table']);
const faces = wallFaces(room);

export const catalog = new Map<string, FurnitureDef>(furniture.map((f) => [f.id, f]));

const defaultSettings: Settings = {
  snap: true,
  gridSize: 5,
  collideWalls: true,
  collideFurniture: true,
  respectDoorSwing: true,
  showDimensions: true,
  showCurtains: true,
  showDoor: true,
  showCornice: true,
  curtainMount: 'rod',
  curtainColor: '#d9cfc0',
  sheerColor: '#faf8f3',
  sheerClosed: true,
};

type Listener = () => void;

function clonePlacements(list: Placement[]): Placement[] {
  return list.map((p) => ({ ...p }));
}

/** Merge a (possibly partial or outdated) list of placements with the catalogue. */
function normalize(items: Placement[]): Placement[] {
  const byId = new Map(items.map((p) => [p.id, p]));
  return furniture.map((f) => {
    const p = byId.get(f.id) ?? defaultLayout.find((d) => d.id === f.id);
    if (p) {
      const out: Placement = { id: f.id, x: p.x, y: p.y, rot: ((p.rot % 4) + 4) % 4, hidden: !!p.hidden };
      // custom width only for resizable pieces, within their range
      if (f.resize && typeof p.w === 'number' && Number.isFinite(p.w)) out.w = Math.min(f.resize.max, Math.max(f.resize.min, p.w));
      return out;
    }
    return { id: f.id, x: 100, y: 100, rot: 0, hidden: true };
  });
}

export class Store {
  placements: Placement[];
  settings: Settings;
  selected: string | null = null;
  message: { text: string; at: number } | null = null;
  private listeners = new Set<Listener>();
  private swings = room.doors.filter((d) => d.opensInward).map((d) => doorSwing(d, room.outline));
  private fixtures = room.fixtures.map(fixtureRect);

  constructor() {
    let placements = clonePlacements(defaultLayout);
    let settings = { ...defaultSettings };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved.items)) placements = saved.items;
        if (saved.settings) settings = { ...settings, ...saved.settings };
      }
    } catch {
      /* ignore broken storage */
    }
    this.placements = normalize(placements);
    this.settings = settings;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: this.placements, settings: this.settings }));
    } catch {
      /* storage full or disabled */
    }
    this.listeners.forEach((fn) => fn());
  }

  get(id: string): Placement | undefined {
    return this.placements.find((p) => p.id === id);
  }

  notify(text: string) {
    this.message = { text, at: Date.now() };
    this.emit();
  }

  select(id: string | null) {
    if (this.selected === id) return;
    this.selected = id;
    this.emit();
  }

  setSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    this.emit();
  }

  /** Is the placement allowed under the rules that are switched on? */
  isAllowed(cand: Placement): boolean {
    const def = catalog.get(cand.id);
    if (!def) return false;
    const r = footprint(def, cand);
    const s = this.settings;
    if (s.collideWalls) {
      if (!rectInsidePolygon(r, room.outline)) return false;
      if (this.fixtures.some((f) => rectsOverlap(r, f))) return false;
    }
    if (def.floor) return true;
    if (s.collideFurniture) {
      for (const o of this.placements) {
        if (o.id === cand.id || o.hidden) continue;
        const odef = catalog.get(o.id);
        if (!odef || odef.floor) continue;
        const or = footprint(odef, o);
        if (rectsOverlap(r, or) && !overlapAllowed(def, cand, r, odef, o, or)) return false;
      }
    }
    if (s.respectDoorSwing && this.swings.some((sw) => rectHitsSwing(r, sw))) return false;
    return true;
  }

  private snapPlacement(p: Placement): Placement {
    if (!this.settings.snap) return p;
    const def = catalog.get(p.id)!;
    const [sx, sy] = footprintSize(sizedDef(def, p), p.rot);
    const g = this.settings.gridSize;
    const xs = new Set<number>(room.outline.map((v) => v.x));
    const ys = new Set<number>(room.outline.map((v) => v.y));
    for (const o of this.placements) {
      if (o.id === p.id || o.hidden) continue;
      const r = footprint(catalog.get(o.id)!, o);
      xs.add(r.minX).add(r.maxX);
      ys.add(r.minY).add(r.maxY);
    }
    const snapAxis = (min: number, size: number, lines: Set<number>) => {
      let best = Math.round(min / g) * g;
      let bestDist = Infinity;
      // magnet: align an edge with a wall or another piece when close
      for (const l of lines) {
        for (const cand of [l, l - size]) {
          const d = Math.abs(cand - min);
          if (d < Math.max(g, 4) && d < bestDist) {
            best = cand;
            bestDist = d;
          }
        }
      }
      return best;
    };
    const minX = snapAxis(p.x - sx / 2, sx, xs);
    const minY = snapAxis(p.y - sy / 2, sy, ys);
    return { ...p, x: minX + sx / 2, y: minY + sy / 2 };
  }

  /** Move a piece towards the desired centre, respecting snapping and active collisions. */
  moveTo(id: string, x: number, y: number) {
    const p = this.get(id);
    if (!p) return;
    const target = this.snapPlacement({ ...p, x, y });
    if (target.x === p.x && target.y === p.y) return;
    const free = !this.isAllowed(p); // currently stuck in a conflict: let it move out freely
    const same = (c: Placement) => c.x === p.x && c.y === p.y;
    let next: Placement | null = null;
    if (free || this.isAllowed(target)) next = target;
    else {
      // go as far as possible towards the pointer, then slide along whatever stopped us
      const base = this.slideTowards(p, target) ?? p;
      const slides = [{ ...base, x: target.x }, { ...base, y: target.y }]
        .map((c) => this.slideTowards(base, c))
        .filter((c): c is Placement => !!c && !same(c));
      slides.sort((a, b) => Math.hypot(b.x - base.x, b.y - base.y) - Math.hypot(a.x - base.x, a.y - base.y));
      next = slides[0] ?? base;
    }
    if (!next) return;
    next = this.orientToWall(p, next) ?? next;
    if (next.x === p.x && next.y === p.y && next.rot === p.rot) return;
    Object.assign(p, { x: next.x, y: next.y, rot: next.rot });
    this.emit();
  }

  /** Furthest allowed point on the way from p to target (so a piece pushed hard against a wall ends flush). */
  private slideTowards(p: Placement, target: Placement): Placement | null {
    const dist = Math.hypot(target.x - p.x, target.y - p.y);
    const steps = Math.min(400, Math.ceil(dist * 2));
    let best: Placement | null = null;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const c = { ...p, x: p.x + (target.x - p.x) * t, y: p.y + (target.y - p.y) * t };
      if (!this.isAllowed(c)) break;
      best = c;
    }
    if (!best) return null;
    // land on whole centimetres where that stays allowed
    const rounded = { ...best, x: Math.round(best.x * 2) / 2, y: Math.round(best.y * 2) / 2 };
    return this.isAllowed(rounded) ? rounded : best;
  }

  /**
   * When a wall-standing piece newly touches a wall (or radiator), turn it so its back faces
   * that wall and keep it flush. Returns null if nothing changes or the turned piece doesn't fit.
   */
  private orientToWall(prev: Placement | null, cand: Placement): Placement | null {
    const def = catalog.get(cand.id)!;
    if (!WALL_KINDS.has(def.kind)) return null;
    const before = prev && !prev.hidden ? wallContacts(footprint(def, prev), faces) : [];
    const r = footprint(def, cand);
    const after = wallContacts(r, faces);
    if (after.some((f) => f.rot === cand.rot)) return null; // already facing away from a touched wall
    const fresh = after.filter((f) => !before.includes(f));
    if (!fresh.length) return null;
    const face = fresh.sort((a, b) => contactLength(r, b) - contactLength(r, a))[0];
    const [sx, sy] = footprintSize(sizedDef(def, cand), face.rot);
    let { x, y } = cand;
    const clamp = (v: number, half: number) => (face.to - face.from >= 2 * half ? Math.min(Math.max(v, face.from + half), face.to - half) : v);
    if (face.axis === 'y') {
      y = face.rot === 0 ? face.at + sy / 2 : face.at - sy / 2;
      x = clamp(x, sx / 2);
    } else {
      x = face.rot === 3 ? face.at + sx / 2 : face.at - sx / 2;
      y = clamp(y, sy / 2);
    }
    let turned: Placement = { ...cand, x, y, rot: face.rot };
    // grid along the wall, flush across it
    const snapped = this.snapPlacement(turned);
    turned = face.axis === 'y' ? { ...turned, x: snapped.x } : { ...turned, y: snapped.y };
    if (this.isAllowed(turned)) return turned;
    // try a little sideways along the wall before giving up
    for (const d of [5, -5, 10, -10, 20, -20, 30, -30]) {
      const c = face.axis === 'y' ? { ...turned, x: turned.x + d } : { ...turned, y: turned.y + d };
      if (this.isAllowed(c)) return c;
    }
    return null;
  }

  /** Rotate by quarter turns (+1 = clockwise). Nudges the piece nearby if it no longer fits. */
  rotate(id: string, dir: number) {
    const p = this.get(id);
    if (!p) return;
    const rotated = this.snapPlacement({ ...p, rot: (((p.rot + dir) % 4) + 4) % 4 });
    if (this.isAllowed(rotated) || !this.isAllowed(p)) {
      Object.assign(p, rotated);
      this.emit();
      return;
    }
    const step = this.settings.snap ? this.settings.gridSize : 5;
    const offsets: [number, number][] = [];
    for (let dx = -120; dx <= 120; dx += step)
      for (let dy = -120; dy <= 120; dy += step) offsets.push([dx, dy]);
    offsets.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    for (const [dx, dy] of offsets) {
      const c = { ...rotated, x: rotated.x + dx, y: rotated.y + dy };
      if (this.isAllowed(c)) {
        Object.assign(p, c);
        this.emit();
        return;
      }
    }
    this.notify('Kein Platz zum Drehen – erst etwas verschieben.');
  }

  setHidden(id: string, hidden: boolean) {
    const p = this.get(id);
    if (!p) return;
    p.hidden = hidden;
    if (hidden && this.selected === id) this.selected = null;
    this.emit();
  }

  /** Nearest allowed spot to a placement (spiral search), or null. */
  private nearestFree(p: Placement, radius = 150): Placement | null {
    if (this.isAllowed(p)) return p;
    const step = this.settings.snap ? Math.max(5, this.settings.gridSize) : 5;
    const offsets: [number, number][] = [];
    for (let dx = -radius; dx <= radius; dx += step)
      for (let dy = -radius; dy <= radius; dy += step) offsets.push([dx, dy]);
    offsets.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    for (const [dx, dy] of offsets) {
      const c = { ...p, x: p.x + dx, y: p.y + dy };
      if (this.isAllowed(c)) return c;
    }
    return null;
  }

  /**
   * Put a piece at a plan position (drag from the catalogue). Shows it if hidden and
   * moves it to the closest free spot; if there is none it lands where it was dropped.
   */
  placeAt(id: string, x: number, y: number) {
    const p = this.get(id);
    if (!p) return;
    const target = this.snapPlacement({ ...p, x, y, hidden: false });
    let next = this.nearestFree(target, 60) ?? target;
    next = this.orientToWall(p, next) ?? next;
    if (!p.hidden && next.x === p.x && next.y === p.y && next.rot === p.rot && this.selected === id) return;
    Object.assign(p, { x: next.x, y: next.y, rot: next.rot, hidden: false });
    this.selected = id;
    this.emit();
  }

  /** Show a hidden piece at its last position, or the closest free spot to it. */
  addToRoom(id: string) {
    const p = this.get(id);
    if (!p) return;
    const next = this.nearestFree({ ...p, hidden: false }, 300) ?? { ...p };
    Object.assign(p, { x: next.x, y: next.y, hidden: false });
    this.selected = id;
    this.emit();
  }

  /** Restore a snapshot of one placement (cancelled drag). */
  restore(snapshot: Placement, selected: string | null) {
    const p = this.get(snapshot.id);
    if (!p) return;
    Object.assign(p, snapshot);
    this.selected = selected;
    this.emit();
  }

  /**
   * Change the width of a resizable piece. Grows around the centre, or from the left or right edge
   * when that is what fits; if nothing fits, it takes the largest width that does.
   */
  setWidth(id: string, w: number) {
    const p = this.get(id);
    const def = catalog.get(id);
    if (!p || !def?.resize) return;
    const { min, max } = def.resize;
    const want = Math.min(max, Math.max(min, w));
    const cur = p.w ?? def.w;
    if (want === cur) return;
    const dir = want > cur ? -1 : 1;
    for (let width = want; dir < 0 ? width > cur : width < cur; width += dir * def.resize.step) {
      const dw = width - cur;
      // shift along the piece's width axis: 0 = around the centre, ±dw/2 = keep one edge
      for (const shift of [0, dw / 2, -dw / 2]) {
        const along = p.rot % 2 === 0 ? { x: p.x + shift, y: p.y } : { x: p.x, y: p.y + shift };
        const c: Placement = { ...p, ...along, w: width };
        if (p.hidden || this.isAllowed(c)) {
          Object.assign(p, c);
          this.emit();
          return;
        }
      }
    }
    // shrinking never makes things worse, even if the piece is already in a conflict
    if (want < cur) {
      p.w = want;
      this.emit();
    }
  }

  /** Hide every piece. */
  clearRoom() {
    this.placements.forEach((p) => (p.hidden = true));
    this.selected = null;
    this.emit();
  }

  /** Show every piece where it was last placed. */
  showAll() {
    this.placements.forEach((p) => (p.hidden = false));
    this.emit();
  }

  resetLayout() {
    this.placements = normalize(clonePlacements(defaultLayout));
    this.selected = null;
    this.emit();
  }

  exportLayout(): LayoutFile {
    return {
      app: 'cozy-paradise',
      version: 1,
      savedAt: new Date().toISOString(),
      items: clonePlacements(this.placements),
    };
  }

  /** Returns an error message, or null on success. */
  importLayout(data: unknown): string | null {
    if (!data || typeof data !== 'object' || !Array.isArray((data as LayoutFile).items)) {
      return 'Keine gültige Layout-Datei.';
    }
    const items: Placement[] = [];
    for (const it of (data as LayoutFile).items) {
      if (!it || typeof it.id !== 'string' || !catalog.has(it.id)) continue;
      if (![it.x, it.y, it.rot].every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
      items.push({ id: it.id, x: it.x, y: it.y, rot: Math.round(it.rot), hidden: !!it.hidden, w: typeof it.w === 'number' ? it.w : undefined });
    }
    if (items.length === 0) return 'Die Datei enthält keine bekannten Möbel.';
    this.placements = normalize(items);
    this.selected = null;
    this.emit();
    return null;
  }
}
