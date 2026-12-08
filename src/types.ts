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
  /** Height of the rectangular window. */
  height: number;
  /** Depth of the niche from the inner wall surface to the window frame. */
  nicheDepth: number;
  /** How far the segmental arch of the niche rises above the window top. */
  archRise: number;
  curtain?: CurtainDef;
}

/** Two curtain panels hanging open on either side of a window. */
export interface CurtainDef {
  /** Width of each gathered panel. */
  panelWidth: number;
  /** How far a panel reaches over the window edge. */
  overlap: number;
  /** Height of the curtain rod. */
  rodHeight: number;
  /** Distance of the curtain from the wall. */
  offset: number;
  color: string;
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
  /** Thickness of each wall, in the order of the outline edges (edge i runs from outline[i] to outline[i+1]). */
  wallThickness: number[];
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
  | 'trestle-table'
  | 'shell-chair'
  | 'open-wardrobe'
  | 'glass-table'
  | 'sideboard-shelf'
  | 'round-cabinet'
  | 'pouf'
  | 'curtain'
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
  /** Style variation within a kind (e.g. 'teak' wardrobe, 'malm' bed, 'hanging' open wardrobe). */
  variant?: string;
  /** Lies flat on the floor (rugs): ignored by furniture and door collisions. */
  floor?: boolean;
  /** Short description for the furniture cards. */
  desc?: string;
  /** Width can be changed per placement (slider in the editor). */
  resize?: { min: number; max: number; step: number };
  /** A switched-on lamp that belongs to the piece (sits on or in it). */
  lamp?: 'globe' | 'mushroom' | 'desk';
}

/** Position of one piece. x/y = centre of the footprint. rot = quarter turns clockwise (0..3). */
export interface Placement {
  id: string;
  x: number;
  y: number;
  rot: number;
  hidden?: boolean;
  /** Custom width for resizable pieces (overrides the catalogue width). */
  w?: number;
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
  showCurtains: boolean;
  showDoor: boolean;
  showCornice: boolean;
  /** Window curtains hang from a rod above the window or from a ceiling track. */
  curtainMount: 'rod' | 'rail';
  /** Opaque curtain, open beside the window. */
  curtainColor: string;
  /** Light day curtain (sheer). */
  sheerColor: string;
  /** Day curtain drawn across the window (true) or gathered beside it. */
  sheerClosed: boolean;
}

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
