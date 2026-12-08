import { createElement } from 'lucide';
import type { IconNode } from 'lucide';

export {
  Armchair,
  Box,
  CircleHelp,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FolderOpen,
  Info,
  LayoutGrid,
  Magnet,
  MoveDownLeft,
  MoveDownRight,
  MoveUpLeft,
  MoveUpRight,
  PersonStanding,
  RotateCcw,
  Rotate3d,
  RotateCw,
  Ruler,
  Scan,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
  ZoomIn,
} from 'lucide';

/** Lucide icon as an SVG element. */
export function icon(node: IconNode, size = 18, strokeWidth = 1.75): SVGElement {
  const el = createElement(node, { width: size, height: size, 'stroke-width': strokeWidth, 'aria-hidden': 'true' });
  el.classList.add('icon');
  return el;
}

// ---- custom icons in Lucide style (24 × 24 grid, stroke = currentColor)

/** Brand mark, identical to the logo in the portfolio nav (ring + C, 880 grid, stroke 80). */
export function logoMark(size = 25): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 880 880');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '80');
  const c = document.createElementNS(ns, 'circle');
  c.setAttribute('cx', '440');
  c.setAttribute('cy', '440');
  c.setAttribute('r', '350');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', 'M597.6 349 A182 182 0 1 0 606.3 514');
  svg.append(c, p);
  return svg;
}

/** Camera (dot + view cone) outside the bottom-right corner of the room, looking in. Rotate for other corners. */
export const ViewCorner: IconNode = [
  ['rect', { x: '3', y: '3', width: '12', height: '12', rx: '2' }],
  ['path', { d: 'M19 19 8 13.2 13.2 8Z', fill: 'currentColor', 'fill-opacity': '0.28', stroke: 'none' }],
  ['circle', { cx: '19', cy: '19', r: '2.2', fill: 'currentColor', stroke: 'none' }],
];

/** Eye above the room: looking straight down. */
export const ViewTop: IconNode = [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2' }],
  ['path', { d: 'M7 12s1.8-3.2 5-3.2 5 3.2 5 3.2-1.8 3.2-5 3.2S7 12 7 12Z' }],
  ['circle', { cx: '12', cy: '12', r: '1.3', fill: 'currentColor', stroke: 'none' }],
];

/** Camera inside the room at the door (bottom right), looking across the room. */
export const ViewEye: IconNode = [
  ['path', { d: 'M13 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-1' }],
  ['path', { d: 'M15.5 18 6 9.5 9.5 6Z', fill: 'currentColor', 'fill-opacity': '0.28', stroke: 'none' }],
  ['circle', { cx: '15.5', cy: '17.5', r: '2', fill: 'currentColor', stroke: 'none' }],
];

/** Layout presets for the panel switcher. */
export const LayoutAll: IconNode = [
  ['rect', { x: '3', y: '4', width: '18', height: '16', rx: '2' }],
  ['path', { d: 'M8.5 4v16' }],
  ['path', { d: 'M14.5 4v16' }],
  ['path', { d: 'M5 8h1.5M5 11h1.5' }],
];
export const LayoutSplit: IconNode = [
  ['rect', { x: '3', y: '4', width: '18', height: '16', rx: '2' }],
  ['path', { d: 'M12 4v16' }],
];
export const LayoutPlan: IconNode = [
  ['rect', { x: '3', y: '4', width: '18', height: '16', rx: '2' }],
  ['path', { d: 'M8.5 4v16' }],
  ['path', { d: 'M5 8h1.5M5 11h1.5' }],
  ['rect', { x: '11.5', y: '8', width: '6.5', height: '8', rx: '0.5' }],
];
export const Layout3D: IconNode = [
  ['rect', { x: '3', y: '4', width: '18', height: '16', rx: '2' }],
  ['path', { d: 'm12 7.5 4.5 2.5v5L12 17.5 7.5 15v-5z' }],
  ['path', { d: 'M7.5 10 12 12.5l4.5-2.5M12 12.5v5' }],
];
