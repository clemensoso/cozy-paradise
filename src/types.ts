// All measurements are in centimetres.
// Plan coordinates: x grows to the right, y grows downwards (as in the floor plan sketch).
// Origin (0,0) is the inner top-left corner of the room.

export interface Point {
  x: number;
  y: number;
}

export interface WindowDef {
  id: string;
  /** Start and end of the opening on a wall (inner wall surface). */
  from: Point;
  to: Point;
  /** Height of the window sill above the floor. */
  sill: number;
  /** Height of the opening. */
  height: number;
}

export interface DoorDef {
  id: string;
  from: Point;
  to: Point;
  /** Which end carries the hinge. */
  hinge: 'from' | 'to';
  /** true = the leaf swings into the room. */
  opensInward: boolean;
  height: number;
}

/** Fixed, non-movable objects such as radiators. Axis-aligned box in plan coordinates. */
export interface FixtureDef {
  id: string;
  name: string;
  kind: 'radiator';
  /** Top-left corner in the plan. */
  x: number;
  y: number;
  /** Extent along x and y. */
  sx: number;
  sy: number;
  /** Height of the object and its distance from the floor. */
  height: number;
  elevation: number;
}

export interface RoomDef {
  name: string;
  height: number;
  wallThickness: number;
  /** Inner outline of the room, listed clockwise (as seen in the plan). Axis-aligned walls only. */
  outline: Point[];
  windows: WindowDef[];
  doors: DoorDef[];
  fixtures: FixtureDef[];
}

export type FurnitureKind =
  | 'bed'
  | 'sofa'
  | 'armchair'
  | 'table'
  | 'desk'
  | 'chair'
  | 'wardrobe'
  | 'shelf'
  | 'sideboard'
  | 'nightstand'
  | 'rug'
  | 'plant'
  | 'lamp'
  | 'box';

export interface FurnitureDef {
  id: string;
  name: string;
  kind: FurnitureKind;
  /** Width: measured along the front of the piece. */
  w: number;
  /** Depth: measured from front to back. */
  d: number;
  /** Height. */
  h: number;
  color: string;
  /** Secondary colour (blanket, cushions, books ...). */
  accent?: string;
  /** Lies flat on the floor (rugs): ignored by furniture and door collisions. */
  floor?: boolean;
}

/** Position of one piece. x/y = centre of the footprint. rot = quarter turns clockwise (0..3). */
export interface Placement {
  id: string;
  x: number;
  y: number;
  rot: number;
  hidden?: boolean;
}

export interface LayoutFile {
  app: 'cozy-paradise';
  version: 1;
  savedAt: string;
  items: Placement[];
}

export interface Settings {
  snap: boolean;
  gridSize: number;
  collideWalls: boolean;
  collideFurniture: boolean;
  respectDoorSwing: boolean;
  showDimensions: boolean;
}

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
