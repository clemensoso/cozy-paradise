import { room } from './data/room';
import {
  computeConflicts,
  doorSwing,
  findEdge,
  footprint,
  footprintSize,
  sizedDef,
  polygonBounds,
  wallDistances,
  wallParam,
  wallPoint,
  wallSpans,
} from './geometry';
import type { WallSpan } from './geometry';
import { rugCanvas } from './rugs';
import { catalog, Store } from './state';
import type { FurnitureDef, Point } from './types';

const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

function tint(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `rgb(${r},${g},${b})`;
}

function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(c * (1 - amount));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Simple plan symbols drawn in local coordinates (front = +y). */
function drawSymbol(g: SVGGElement, def: FurnitureDef) {
  const { w, d } = def;
  const line = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', opacity: 0.55 };
  const fillLine = { ...line, fill: 'rgba(255,255,255,0.55)' };
  switch (def.kind) {
    case 'bed': {
      const n = w > 120 ? 2 : 1;
      const pw = (w - 12 - (n - 1) * 6) / n;
      for (let i = 0; i < n; i++)
        el('rect', { x: -w / 2 + 6 + i * (pw + 6), y: -d / 2 + 8, width: pw, height: 32, rx: 6, ...fillLine }, g);
      el('line', { x1: -w / 2, x2: w / 2, y1: -d / 2 + 55, y2: -d / 2 + 55, ...line }, g);
      break;
    }
    case 'sofa':
    case 'armchair': {
      const arm = def.variant === 'kivik' ? 26 : Math.min(16, w * 0.15);
      el('rect', { x: -w / 2, y: -d / 2, width: w, height: def.variant === 'kivik' ? 34 : 20, ...fillLine }, g);
      el('rect', { x: -w / 2, y: -d / 2, width: arm, height: d, ...fillLine }, g);
      el('rect', { x: w / 2 - arm, y: -d / 2, width: arm, height: d, ...fillLine }, g);
      break;
    }
    case 'trestle-table':
      for (const sx of [-1, 1]) el('line', { x1: sx * (w / 2 - 30), x2: sx * (w / 2 - 30), y1: -d / 2 + 8, y2: d / 2 - 8, 'stroke-dasharray': '3 3', ...line }, g);
      break;
    case 'glass-table':
      el('rect', { x: -w / 2 + 1.5, y: -d / 2 + 1.5, width: w - 3, height: d - 3, 'stroke-dasharray': '2 2', ...line }, g);
      break;
    case 'shell-chair':
      el('path', { d: `M ${-w / 2} ${-d / 2 + 6} Q 0 ${-d / 2} ${w / 2} ${-d / 2 + 6}`, ...line, 'stroke-width': 2.5 }, g);
      break;
    case 'open-wardrobe':
      if (def.variant === 'hanging') el('line', { x1: -w / 2 + 3, x2: w / 2 - 3, y1: 0, y2: 0, 'stroke-dasharray': '5 3', ...line }, g);
      else for (const y of [-d / 4, d / 4]) el('line', { x1: -w / 2 + 3, x2: w / 2 - 3, y1: y, y2: y, ...line }, g);
      break;
    case 'sideboard-shelf':
      el('rect', { x: -Math.min(160, w) / 2, y: -d / 2, width: Math.min(160, w), height: 28, 'stroke-dasharray': '4 3', ...line }, g);
      break;
    case 'chair':
      el('rect', { x: -w / 2, y: -d / 2, width: w, height: 6, ...fillLine }, g);
      break;
    case 'wardrobe':
      el('line', { x1: -w / 2, y1: -d / 2, x2: w / 2, y2: d / 2, ...line }, g);
      el('line', { x1: w / 2, y1: -d / 2, x2: -w / 2, y2: d / 2, ...line }, g);
      break;
    case 'shelf':
    case 'sideboard':
    case 'nightstand':
      el('line', { x1: -w / 2, x2: w / 2, y1: -d / 2 + 3, y2: -d / 2 + 3, ...line }, g);
      break;
    case 'curtain': {
      const pts: string[] = [];
      for (let x = -w / 2, k = 0; x <= w / 2 + 0.01; x += 4, k++) pts.push(`${Math.min(x, w / 2)},${k % 2 ? 2 : -2}`);
      el('polyline', { points: pts.join(' '), ...line, 'stroke-linejoin': 'round' }, g);
      break;
    }
    case 'round-cabinet':
      el('circle', { r: w / 2 - 5, ...line }, g);
      break;
    case 'plant':
      el('circle', { r: Math.min(w, d) * 0.4, ...fillLine }, g);
      break;
    case 'lamp':
      el('circle', { r: Math.min(w, d) * 0.4, ...fillLine }, g);
      el('circle', { r: 3, ...fillLine }, g);
      break;
    case 'rug':
      el('rect', { x: -w / 2 + 6, y: -d / 2 + 6, width: w - 12, height: d - 12, 'stroke-dasharray': '4 3', ...line }, g);
      break;
    default:
      break;
  }
}

/** Body, pattern or symbol and front mark of a piece, in its local (unrotated) frame. */
function drawItemBody(rotor: SVGGElement, def: FurnitureDef) {
  el('rect', {
    x: -def.w / 2,
    y: -def.d / 2,
    width: def.w,
    height: def.d,
    rx: def.kind === 'round-cabinet' ? def.w / 2 : def.kind === 'rug' ? 2 : def.kind === 'pouf' ? 14 : 1.5,
    class: 'item-body',
    fill: tint(def.color, def.floor ? 0.55 : 0.35),
    stroke: darken(def.color, 0.38),
  }, rotor);
  const pattern = rugCanvas(def);
  if (pattern) {
    el('image', { href: pattern.toDataURL(), x: -def.w / 2, y: -def.d / 2, width: def.w, height: def.d, preserveAspectRatio: 'none', opacity: 0.9 }, rotor);
  } else {
    drawSymbol(rotor, def);
  }
  // front marker (not for pieces without a clear front)
  if (!['rug', 'pouf', 'round-cabinet', 'curtain'].includes(def.kind))
    el('line', { x1: -def.w / 2 + 4, x2: def.w / 2 - 4, y1: def.d / 2 - 2, y2: def.d / 2 - 2, class: 'front-mark' }, rotor);
}

interface ItemView {
  root: SVGGElement;
  rotor: SVGGElement;
  label: SVGTextElement;
  def: FurnitureDef;
}

export function createPlan2D(container: HTMLElement, store: Store) {
  const maxT = Math.max(...room.wallThickness);
  const b = polygonBounds(room.outline);
  const margin = maxT + 34;
  const svg = el('svg', {
    viewBox: `${b.minX - margin} ${b.minY - margin} ${b.maxX - b.minX + margin * 2} ${b.maxY - b.minY + margin * 2}`,
    class: 'plan',
  });
  container.appendChild(svg);

  const outlinePts = room.outline.map((p) => `${p.x},${p.y}`).join(' ');

  // --- defs: grid, hatch, clip
  const defs = el('defs', {}, svg);
  const small = el('pattern', { id: 'grid-s', width: 10, height: 10, patternUnits: 'userSpaceOnUse' }, defs);
  el('path', { d: 'M 10 0 L 0 0 0 10', fill: 'none', stroke: '#e7e1d8', 'stroke-width': 0.6 }, small);
  const big = el('pattern', { id: 'grid-l', width: 50, height: 50, patternUnits: 'userSpaceOnUse' }, defs);
  el('rect', { width: 50, height: 50, fill: 'url(#grid-s)' }, big);
  el('path', { d: 'M 50 0 L 0 0 0 50', fill: 'none', stroke: '#d8d0c4', 'stroke-width': 0.9 }, big);
  const hatch = el('pattern', { id: 'hatch', width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  el('rect', { width: 4, height: 4, fill: '#f3f3f3' }, hatch);
  el('line', { x1: 0, y1: 0, x2: 0, y2: 4, stroke: '#9a9a9a', 'stroke-width': 1.2 }, hatch);
  const clip = el('clipPath', { id: 'room-clip' }, defs);
  el('polygon', { points: outlinePts }, clip);

  // --- room
  const gRoom = el('g', {}, svg);
  const spans = wallSpans(room);
  const poly = (pts: Point[], attrs: Attrs, parent: Element = gRoom) =>
    el('polygon', { points: pts.map((p) => `${p.x},${p.y}`).join(' '), ...attrs }, parent);
  const wallRect = (w: WallSpan, s0: number, s1: number, o0: number, o1: number, attrs: Attrs, parent: Element = gRoom) =>
    poly([wallPoint(w, s0, o0), wallPoint(w, s1, o0), wallPoint(w, s1, o1), wallPoint(w, s0, o1)], attrs, parent);
  const wallLine = (w: WallSpan, s0: number, s1: number, off: number, attrs: Attrs, parent: Element = gRoom) => {
    const a = wallPoint(w, s0, off);
    const c = wallPoint(w, s1, off);
    return el('line', { x1: a.x, y1: a.y, x2: c.x, y2: c.y, ...attrs }, parent);
  };
  for (const w of spans) wallRect(w, -w.extA, w.len + w.extB, 0, w.thickness, { fill: '#33302c' });
  el('polygon', { points: outlinePts, fill: '#fbf8f3' }, gRoom);
  el('rect', { x: b.minX, y: b.minY, width: b.maxX - b.minX, height: b.maxY - b.minY, fill: 'url(#grid-l)', 'clip-path': 'url(#room-clip)' }, gRoom);

  // edge lengths
  for (const w of spans) {
    const m = wallPoint(w, w.len / 2, w.thickness + 14);
    const vertical = w.a.x === w.b.x;
    el('text', { x: m.x, y: m.y, class: 'dim-label', transform: vertical ? `rotate(-90 ${m.x} ${m.y})` : '' }, gRoom).textContent = `${w.len}`;
  }

  // windows: niche in the thick wall, frame near the outside
  const curtainEls: SVGGElement[] = [];
  for (const win of room.windows) {
    const w = spans[findEdge(room.outline, win.from, win.to)];
    const [s0, s1] = [wallParam(w, win.from), wallParam(w, win.to)].sort((p, q) => p - q);
    const D = Math.min(win.nicheDepth, w.thickness - 6);
    wallRect(w, s0, s1, 0, D, { fill: '#efe8dd' });
    wallRect(w, s0, s1, D, D + 7, { fill: '#ffffff', stroke: '#33302c', 'stroke-width': 0.8 });
    wallLine(w, s0, s1, D + 3.5, { stroke: '#5b88b0', 'stroke-width': 1.2 });
    const cur = win.curtain;
    if (cur) {
      const g = el('g', { class: 'curtain' }, gRoom);
      curtainEls.push(g);
      const zig = (p0: number, p1: number, off: number, amp: number, parent: SVGGElement, layer: 'sheer' | 'opaque') => {
        const pts: Point[] = [];
        for (let sx = p0, k = 0; sx <= p1 + 0.01; sx += 3.4, k++) pts.push(wallPoint(w, Math.min(sx, p1), off + (k % 2 ? amp : -amp)));
        const pl = el('polyline', { points: pts.map((p) => `${p.x},${p.y}`).join(' '), fill: 'none', 'stroke-width': layer === 'sheer' ? 0.9 : 1.4, 'stroke-linejoin': 'round' }, parent);
        pl.dataset.layer = layer;
      };
      // same two layers for both mounts; only the distance from the wall differs
      for (const [mount, offS, offO] of [
        ['rod', cur.offset, cur.offset + 7],
        ['rail', 14, 21],
      ] as const) {
        const mg = el('g', {}, g);
        mg.dataset.mount = mount;
        wallLine(w, s0 - cur.panelWidth - 6, s1 + cur.panelWidth + 6, -offO, { stroke: '#8c847a', 'stroke-width': 1 }, mg);
        const shut = el('g', {}, mg);
        shut.dataset.sheer = 'closed';
        zig(s0 - 6, s1 + 6, -offS, 1.6, shut, 'sheer');
        const open = el('g', {}, mg);
        open.dataset.sheer = 'open';
        zig(s0 - cur.panelWidth + cur.overlap + 3, s0 + cur.overlap + 3, -offS, 1.6, open, 'sheer');
        zig(s1 - cur.overlap - 3, s1 - cur.overlap + cur.panelWidth - 3, -offS, 1.6, open, 'sheer');
        zig(s0 - cur.panelWidth + cur.overlap, s0 + cur.overlap, -offO, 2.6, mg, 'opaque');
        zig(s1 - cur.overlap, s1 - cur.overlap + cur.panelWidth, -offO, 2.6, mg, 'opaque');
      }
    }
  }

  // doors
  const swingAreas: SVGPathElement[] = [];
  const doorEls: SVGGElement[] = [];
  for (const d of room.doors) {
    const w = spans[findEdge(room.outline, d.from, d.to)];
    const [s0, s1] = [wallParam(w, d.from), wallParam(w, d.to)].sort((p, q) => p - q);
    wallRect(w, s0, s1, -0.5, w.thickness + 1, { fill: '#fbf8f3' });
    const s = doorSwing(d, room.outline);
    const arc = `M ${s.closedEnd.x} ${s.closedEnd.y} A ${s.radius} ${s.radius} 0 0 ${s.sweep} ${s.openEnd.x} ${s.openEnd.y}`;
    swingAreas.push(el('path', { d: `M ${s.hinge.x} ${s.hinge.y} L ${s.closedEnd.x} ${s.closedEnd.y} ${arc.slice(arc.indexOf('A'))} Z`, class: 'swing-area' }, gRoom));
    const gDoor = el('g', { class: 'door' }, gRoom);
    doorEls.push(gDoor);
    el('path', { d: arc, fill: 'none', stroke: '#33302c', 'stroke-width': 1, 'stroke-dasharray': '4 3' }, gDoor);
    el('line', { x1: s.hinge.x, y1: s.hinge.y, x2: s.openEnd.x, y2: s.openEnd.y, stroke: '#33302c', 'stroke-width': 4 }, gDoor);
  }

  // fixtures (radiators)
  for (const f of room.fixtures) {
    el('rect', { x: f.x, y: f.y, width: f.sx, height: f.sy, fill: 'url(#hatch)', stroke: '#7a7a7a', 'stroke-width': 1 }, gRoom);
  }

  // --- furniture
  const gItems = el('g', {}, svg);
  const gDims = el('g', { class: 'dims' }, svg);
  const items = new Map<string, ItemView>();
  const ordered = [...store.placements].sort((a, b2) => Number(!!catalog.get(b2.id)?.floor) - Number(!!catalog.get(a.id)?.floor));
  for (const p of ordered) {
    const def = catalog.get(p.id)!;
    const root = el('g', { class: 'item', 'data-id': p.id }, gItems);
    root.style.color = darken(def.color, 0.38);
    const rotor = el('g', {}, root);
    const sized = sizedDef(def, p);
    drawItemBody(rotor, sized);
    const label = el('text', { class: 'item-label' }, root);
    label.textContent = def.name;
    items.set(p.id, { root, rotor, label, def: sized });
  }

  // --- interaction
  const toPlan = (e: PointerEvent | MouseEvent) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM()!.inverse());
  };
  let drag: { id: string; dx: number; dy: number; pointer: number } | null = null;

  svg.addEventListener('pointerdown', (e) => {
    const target = (e.target as Element).closest('.item') as SVGGElement | null;
    if (!target) {
      store.select(null);
      return;
    }
    const id = target.dataset.id!;
    const p = store.get(id)!;
    const pt = toPlan(e);
    drag = { id, dx: pt.x - p.x, dy: pt.y - p.y, pointer: e.pointerId };
    svg.setPointerCapture(e.pointerId);
    store.select(id);
    e.preventDefault();
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const pt = toPlan(e);
    store.moveTo(drag.id, pt.x - drag.dx, pt.y - drag.dy);
  });
  const end = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.pointer) drag = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('dblclick', (e) => {
    const target = (e.target as Element).closest('.item') as SVGGElement | null;
    if (target) store.rotate(target.dataset.id!, e.shiftKey ? -1 : 1);
  });

  // --- update
  function dimLine(x1: number, y1: number, x2: number, y2: number) {
    const len = Math.round(Math.hypot(x2 - x1, y2 - y1));
    if (len < 1) return;
    el('line', { x1, y1, x2, y2, class: 'dim-line' }, gDims);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const txt = `${len}`;
    const wBox = txt.length * 6.5 + 6;
    el('rect', { x: mx - wBox / 2, y: my - 7, width: wBox, height: 14, rx: 3, class: 'dim-bg' }, gDims);
    el('text', { x: mx, y: my + 0.5, class: 'dim-text' }, gDims).textContent = txt;
  }

  function update() {
    const conflicts = computeConflicts(store.placements, catalog, room);
    const s = store.settings;
    swingAreas.forEach((a) => a.classList.toggle('active', s.respectDoorSwing));
    curtainEls.forEach((c) => {
      c.style.display = s.showCurtains ? '' : 'none';
      c.querySelectorAll<SVGGElement>('[data-mount]').forEach((m) => (m.style.display = m.dataset.mount === s.curtainMount ? '' : 'none'));
      c.querySelectorAll<SVGGElement>('[data-sheer]').forEach((m) => (m.style.display = (m.dataset.sheer === 'closed') === s.sheerClosed ? '' : 'none'));
      c.querySelectorAll<SVGPolylineElement>('[data-layer]').forEach((l) =>
        l.setAttribute('stroke', l.dataset.layer === 'sheer' ? darken(s.sheerColor, 0.3) : darken(s.curtainColor, 0.35)),
      );
    });
    doorEls.forEach((d) => (d.style.display = s.showDoor ? '' : 'none'));
    for (const p of store.placements) {
      const v = items.get(p.id);
      if (!v) continue;
      const base = catalog.get(p.id)!;
      if (base.resize && sizedDef(base, p).w !== v.def.w) {
        v.def = sizedDef(base, p);
        v.rotor.replaceChildren();
        drawItemBody(v.rotor, v.def);
      }
      v.root.style.display = p.hidden ? 'none' : '';
      v.root.setAttribute('transform', `translate(${p.x} ${p.y})`);
      v.rotor.setAttribute('transform', `rotate(${p.rot * 90})`);
      const c = conflicts.get(p.id);
      const bad = !!c && (c.wall || c.door || c.overlaps.length > 0);
      v.root.classList.toggle('conflict', bad);
      v.root.classList.toggle('selected', store.selected === p.id);
      const [sx, sy] = footprintSize(v.def, p.rot);
      const vertical = sy > sx * 1.2 && sx < 80;
      v.label.setAttribute('transform', vertical ? 'rotate(-90)' : '');
      const room4label = vertical ? sy : sx;
      v.label.style.fontSize = `${Math.max(7, Math.min(12, room4label / (v.def.name.length * 0.62)))}px`;
    }
    // keep selection on top (rugs stay below)
    const sel = store.selected ? items.get(store.selected) : null;
    if (sel && !sel.def.floor) gItems.appendChild(sel.root);

    gDims.replaceChildren();
    if (s.showDimensions && store.selected) {
      const p = store.get(store.selected);
      if (p && !p.hidden) {
        const r = footprint(catalog.get(p.id)!, p);
        const d = wallDistances(r, room.outline);
        if (Number.isFinite(d.left)) dimLine(d.left, d.cy, r.minX, d.cy);
        if (Number.isFinite(d.right)) dimLine(r.maxX, d.cy, d.right, d.cy);
        if (Number.isFinite(d.top)) dimLine(d.cx, d.top, d.cx, r.minY);
        if (Number.isFinite(d.bottom)) dimLine(d.cx, r.maxY, d.cx, d.bottom);
      }
    }
  }

  store.subscribe(update);
  update();

  return {
    /** Plan coordinates (cm) of a screen point, or null outside the drawing. */
    clientToPlan(x: number, y: number) {
      const pt = svg.createSVGPoint();
      pt.x = x;
      pt.y = y;
      const r = svg.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
      const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
      return { x: p.x, y: p.y };
    },
  };
}
