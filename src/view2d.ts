import { room } from './data/room';
import {
  computeConflicts,
  doorSwing,
  findEdge,
  footprint,
  footprintSize,
  outwardNormal,
  polygonBounds,
  polygonEdges,
  wallDistances,
} from './geometry';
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
      const arm = Math.min(16, w * 0.15);
      el('rect', { x: -w / 2, y: -d / 2, width: w, height: 20, ...fillLine }, g);
      el('rect', { x: -w / 2, y: -d / 2, width: arm, height: d, ...fillLine }, g);
      el('rect', { x: w / 2 - arm, y: -d / 2, width: arm, height: d, ...fillLine }, g);
      break;
    }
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

interface ItemView {
  root: SVGGElement;
  rotor: SVGGElement;
  label: SVGTextElement;
  def: FurnitureDef;
}

export function createPlan2D(container: HTMLElement, store: Store) {
  const t = room.wallThickness;
  const b = polygonBounds(room.outline);
  const margin = t + 34;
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
  el('polygon', { points: outlinePts, fill: 'none', stroke: '#33302c', 'stroke-width': t * 2, 'stroke-linejoin': 'miter' }, gRoom);
  el('polygon', { points: outlinePts, fill: '#fbf8f3' }, gRoom);
  el('rect', { x: b.minX, y: b.minY, width: b.maxX - b.minX, height: b.maxY - b.minY, fill: 'url(#grid-l)', 'clip-path': 'url(#room-clip)' }, gRoom);

  // edge lengths
  polygonEdges(room.outline).forEach(([a, c]) => {
    const n = outwardNormal(a, c);
    const len = Math.hypot(c.x - a.x, c.y - a.y);
    const mx = (a.x + c.x) / 2 + n.x * (t + 14);
    const my = (a.y + c.y) / 2 + n.y * (t + 14);
    const vertical = a.x === c.x;
    el('text', { x: mx, y: my, class: 'dim-label', transform: vertical ? `rotate(-90 ${mx} ${my})` : '' }, gRoom).textContent = `${len}`;
  });

  // windows
  const opening = (from: Point, to: Point) => {
    const [a, c] = polygonEdges(room.outline)[findEdge(room.outline, from, to)];
    return outwardNormal(a, c);
  };
  for (const w of room.windows) {
    const n = opening(w.from, w.to);
    const pts = [w.from, w.to, { x: w.to.x + n.x * t, y: w.to.y + n.y * t }, { x: w.from.x + n.x * t, y: w.from.y + n.y * t }];
    el('polygon', { points: pts.map((p) => `${p.x},${p.y}`).join(' '), fill: '#dcebf7', stroke: '#33302c', 'stroke-width': 1 }, gRoom);
    const m = t / 2;
    el('line', { x1: w.from.x + n.x * m, y1: w.from.y + n.y * m, x2: w.to.x + n.x * m, y2: w.to.y + n.y * m, stroke: '#5b88b0', 'stroke-width': 1.2 }, gRoom);
  }

  // doors
  const swingAreas: SVGPathElement[] = [];
  for (const d of room.doors) {
    const n = opening(d.from, d.to);
    const pts = [d.from, d.to, { x: d.to.x + n.x * (t + 1), y: d.to.y + n.y * (t + 1) }, { x: d.from.x + n.x * (t + 1), y: d.from.y + n.y * (t + 1) }];
    el('polygon', { points: pts.map((p) => `${p.x},${p.y}`).join(' '), fill: '#fbf8f3' }, gRoom);
    const s = doorSwing(d, room.outline);
    const arc = `M ${s.closedEnd.x} ${s.closedEnd.y} A ${s.radius} ${s.radius} 0 0 ${s.sweep} ${s.openEnd.x} ${s.openEnd.y}`;
    swingAreas.push(el('path', { d: `M ${s.hinge.x} ${s.hinge.y} L ${s.closedEnd.x} ${s.closedEnd.y} ${arc.slice(arc.indexOf('A'))} Z`, class: 'swing-area' }, gRoom));
    el('path', { d: arc, fill: 'none', stroke: '#33302c', 'stroke-width': 1, 'stroke-dasharray': '4 3' }, gRoom);
    el('line', { x1: s.hinge.x, y1: s.hinge.y, x2: s.openEnd.x, y2: s.openEnd.y, stroke: '#33302c', 'stroke-width': 4 }, gRoom);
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
    root.style.color = def.color;
    const rotor = el('g', {}, root);
    el('rect', {
      x: -def.w / 2,
      y: -def.d / 2,
      width: def.w,
      height: def.d,
      rx: def.kind === 'rug' ? 2 : 1.5,
      class: 'item-body',
      fill: tint(def.color, def.floor ? 0.55 : 0.35),
      stroke: def.color,
    }, rotor);
    drawSymbol(rotor, def);
    // front marker
    el('line', { x1: -def.w / 2 + 4, x2: def.w / 2 - 4, y1: def.d / 2 - 2, y2: def.d / 2 - 2, class: 'front-mark' }, rotor);
    const label = el('text', { class: 'item-label' }, root);
    label.textContent = def.name;
    items.set(p.id, { root, rotor, label, def });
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
    for (const p of store.placements) {
      const v = items.get(p.id);
      if (!v) continue;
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
}
