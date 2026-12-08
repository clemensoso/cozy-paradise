import type { DoorDef, FixtureDef, FurnitureDef, Placement, Point, Rect, RoomDef } from './types';

const EPS = 0.01;

export function footprintSize(def: FurnitureDef, rot: number): [number, number] {
  return rot % 2 === 1 ? [def.d, def.w] : [def.w, def.d];
}

export function footprint(def: FurnitureDef, p: Placement): Rect {
  const [sx, sy] = footprintSize(def, p.rot);
  return { minX: p.x - sx / 2, minY: p.y - sy / 2, maxX: p.x + sx / 2, maxY: p.y + sy / 2 };
}

export function fixtureRect(f: FixtureDef): Rect {
  return { minX: f.x, minY: f.y, maxX: f.x + f.sx, maxY: f.y + f.sy };
}

export function polygonEdges(poly: Point[]): [Point, Point][] {
  return poly.map((p, i) => [p, poly[(i + 1) % poly.length]]);
}

export function pointInPolygon(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function polygonBounds(poly: Point[]): Rect {
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

/** Rect fully inside an axis-aligned polygon (touching the walls is fine). */
export function rectInsidePolygon(r: Rect, poly: Point[]): boolean {
  const s = { minX: r.minX + EPS, minY: r.minY + EPS, maxX: r.maxX - EPS, maxY: r.maxY - EPS };
  const corners = [
    { x: s.minX, y: s.minY },
    { x: s.maxX, y: s.minY },
    { x: s.maxX, y: s.maxY },
    { x: s.minX, y: s.maxY },
  ];
  if (!corners.every((c) => pointInPolygon(c, poly))) return false;
  for (const [a, b] of polygonEdges(poly)) {
    if (a.y === b.y) {
      if (a.y > s.minY && a.y < s.maxY && Math.min(a.x, b.x) < s.maxX && Math.max(a.x, b.x) > s.minX) return false;
    } else if (a.x === b.x) {
      if (a.x > s.minX && a.x < s.maxX && Math.min(a.y, b.y) < s.maxY && Math.max(a.y, b.y) > s.minY) return false;
    }
  }
  return true;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.minX < b.maxX - EPS && a.maxX > b.minX + EPS && a.minY < b.maxY - EPS && a.maxY > b.minY + EPS;
}

/** Outward normal of an edge of a clockwise (y-down) polygon. */
export function outwardNormal(a: Point, b: Point): Point {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.y - a.y) / len, y: -(b.x - a.x) / len };
}

/** Is the corner at poly[i] convex (pointing outwards)? */
export function isConvexCorner(poly: Point[], i: number): boolean {
  const prev = poly[(i - 1 + poly.length) % poly.length];
  const cur = poly[i];
  const next = poly[(i + 1) % poly.length];
  const d1 = { x: cur.x - prev.x, y: cur.y - prev.y };
  const d2 = { x: next.x - cur.x, y: next.y - cur.y };
  return d1.x * d2.y - d1.y * d2.x > 0;
}

/** Index of the outline edge that contains the segment from-to, or -1. */
export function findEdge(poly: Point[], from: Point, to: Point): number {
  const onSeg = (p: Point, a: Point, b: Point) => {
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (Math.abs(cross) > EPS) return false;
    return (
      p.x >= Math.min(a.x, b.x) - EPS &&
      p.x <= Math.max(a.x, b.x) + EPS &&
      p.y >= Math.min(a.y, b.y) - EPS &&
      p.y <= Math.max(a.y, b.y) + EPS
    );
  };
  return polygonEdges(poly).findIndex(([a, b]) => onSeg(from, a, b) && onSeg(to, a, b));
}

export interface DoorSwing {
  hinge: Point;
  closedEnd: Point;
  openEnd: Point;
  radius: number;
  /** Bounding square of the quarter circle. */
  bbox: Rect;
  /** SVG arc sweep flag from closedEnd to openEnd. */
  sweep: 0 | 1;
  inside: boolean;
}

export function doorSwing(door: DoorDef, poly: Point[]): DoorSwing {
  const hinge = door.hinge === 'to' ? door.to : door.from;
  const closedEnd = door.hinge === 'to' ? door.from : door.to;
  const radius = Math.hypot(closedEnd.x - hinge.x, closedEnd.y - hinge.y);
  const ux = (closedEnd.x - hinge.x) / radius;
  const uy = (closedEnd.y - hinge.y) / radius;
  const mid = { x: (hinge.x + closedEnd.x) / 2, y: (hinge.y + closedEnd.y) / 2 };
  let n = { x: -uy, y: ux };
  if (!pointInPolygon({ x: mid.x + n.x * 2, y: mid.y + n.y * 2 }, poly)) n = { x: uy, y: -ux };
  if (!door.opensInward) n = { x: -n.x, y: -n.y };
  const openEnd = { x: hinge.x + n.x * radius, y: hinge.y + n.y * radius };
  const far = { x: closedEnd.x + n.x * radius, y: closedEnd.y + n.y * radius };
  const xs = [hinge.x, closedEnd.x, openEnd.x, far.x];
  const ys = [hinge.y, closedEnd.y, openEnd.y, far.y];
  const cross = (closedEnd.x - hinge.x) * (openEnd.y - hinge.y) - (closedEnd.y - hinge.y) * (openEnd.x - hinge.x);
  return {
    hinge,
    closedEnd,
    openEnd,
    radius,
    bbox: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) },
    sweep: cross > 0 ? 1 : 0,
    inside: door.opensInward,
  };
}

/** Does the rect intersect the quarter circle swept by the door leaf? */
export function rectHitsSwing(r: Rect, s: DoorSwing): boolean {
  const c = {
    minX: Math.max(r.minX, s.bbox.minX),
    minY: Math.max(r.minY, s.bbox.minY),
    maxX: Math.min(r.maxX, s.bbox.maxX),
    maxY: Math.min(r.maxY, s.bbox.maxY),
  };
  if (c.minX >= c.maxX - EPS || c.minY >= c.maxY - EPS) return false;
  const nx = Math.min(Math.max(s.hinge.x, c.minX), c.maxX);
  const ny = Math.min(Math.max(s.hinge.y, c.minY), c.maxY);
  return Math.hypot(nx - s.hinge.x, ny - s.hinge.y) < s.radius - EPS;
}

/** Free distance from each side of the rect to the nearest wall (along the side's centre line). */
export function wallDistances(r: Rect, poly: Point[]) {
  const cx = (r.minX + r.maxX) / 2;
  const cy = (r.minY + r.maxY) / 2;
  let left = -Infinity;
  let right = Infinity;
  let top = -Infinity;
  let bottom = Infinity;
  for (const [a, b] of polygonEdges(poly)) {
    if (a.x === b.x && cy >= Math.min(a.y, b.y) && cy <= Math.max(a.y, b.y)) {
      if (a.x <= r.minX + EPS) left = Math.max(left, a.x);
      if (a.x >= r.maxX - EPS) right = Math.min(right, a.x);
    }
    if (a.y === b.y && cx >= Math.min(a.x, b.x) && cx <= Math.max(a.x, b.x)) {
      if (a.y <= r.minY + EPS) top = Math.max(top, a.y);
      if (a.y >= r.maxY - EPS) bottom = Math.min(bottom, a.y);
    }
  }
  return { left, right, top, bottom, cx, cy };
}

export interface ItemConflicts {
  wall: boolean;
  door: boolean;
  overlaps: string[];
}

/** Rule violations of every visible piece, regardless of which rules are enforced. */
export function computeConflicts(
  placements: Placement[],
  catalog: Map<string, FurnitureDef>,
  room: RoomDef,
): Map<string, ItemConflicts> {
  const swings = room.doors.filter((d) => d.opensInward).map((d) => doorSwing(d, room.outline));
  const fixtures = room.fixtures.map(fixtureRect);
  const visible = placements.filter((p) => !p.hidden && catalog.has(p.id));
  const rects = visible.map((p) => ({ p, def: catalog.get(p.id)!, r: footprint(catalog.get(p.id)!, p) }));
  const out = new Map<string, ItemConflicts>();
  for (const { p, def, r } of rects) {
    const wall = !rectInsidePolygon(r, room.outline) || fixtures.some((f) => rectsOverlap(r, f));
    const door = !def.floor && swings.some((s) => rectHitsSwing(r, s));
    const overlaps = def.floor
      ? []
      : rects.filter((o) => o.p.id !== p.id && !o.def.floor && rectsOverlap(r, o.r)).map((o) => o.p.id);
    out.set(p.id, { wall, door, overlaps });
  }
  return out;
}

export interface WallSpan {
  a: Point;
  b: Point;
  /** Unit vector along the wall (a -> b). */
  u: Point;
  /** Outward unit normal. */
  n: Point;
  len: number;
  thickness: number;
  /** How far the wall body extends past a and b to close convex corners. */
  extA: number;
  extB: number;
}

/** Geometry of every wall of the room, in outline order. */
export function wallSpans(room: RoomDef): WallSpan[] {
  const poly = room.outline;
  const N = poly.length;
  const th = (i: number) => room.wallThickness[(i + N) % N] ?? room.wallThickness[0];
  return polygonEdges(poly).map(([a, b], i) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    return {
      a,
      b,
      u: { x: (b.x - a.x) / len, y: (b.y - a.y) / len },
      n: outwardNormal(a, b),
      len,
      thickness: th(i),
      extA: isConvexCorner(poly, i) ? th(i - 1) : 0,
      extB: isConvexCorner(poly, (i + 1) % N) ? th(i + 1) : 0,
    };
  });
}

/** Point at distance s along a wall and `off` outward from its inner surface. */
export function wallPoint(w: WallSpan, s: number, off: number): Point {
  return { x: w.a.x + w.u.x * s + w.n.x * off, y: w.a.y + w.u.y * s + w.n.y * off };
}

/** Position of a point projected onto a wall's axis. */
export function wallParam(w: WallSpan, p: Point): number {
  return (p.x - w.a.x) * w.u.x + (p.y - w.a.y) * w.u.y;
}
