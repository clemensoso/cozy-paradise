import type { FurnitureDef, Placement } from '../types';

/*
 * Furniture catalogue.
 *   w = width along the front, d = depth (front to back), h = height, all in cm.
 *   The "front" is the side you use (sofa seat, wardrobe front, foot end of the bed).
 *   At rot = 0 the front points down in the plan.
 *
 * Kinds: bed, sofa, armchair, table, desk, chair, wardrobe, open-wardrobe, shelf,
 *        sideboard, sideboard-shelf, nightstand, trestle-table, shell-chair,
 *        glass-table, rug, curtain, plant, lamp, box
 */
export const furniture: FurnitureDef[] = [
  // Eiermann trestle frame, black; white top 180 x 90
  { id: 'tisch', name: 'Tisch (Eiermann)', kind: 'trestle-table', w: 180, d: 90, h: 74, color: '#f4f3ef', accent: '#1d1d1d', desc: 'Eiermann-Gestell, weiße Platte', lamp: 'desk' },
  // Chrome frame, black wooden shells
  { id: 'stuhl', name: 'Stuhl', kind: 'shell-chair', w: 46, d: 50, h: 78, color: '#151515', desc: 'Chromgestell, schwarze Holzschale' },
  // IKEA PAX, open without doors
  { id: 'pax-1', name: 'PAX 1 (offen)', kind: 'open-wardrobe', w: 100, d: 50, h: 230, color: '#f5f4f0', variant: 'hanging', desc: 'IKEA PAX ohne Türen, Kleiderstange' },
  { id: 'pax-2', name: 'PAX 2 (offen)', kind: 'open-wardrobe', w: 100, d: 50, h: 230, color: '#f5f4f0', variant: 'shelves', desc: 'IKEA PAX ohne Türen, Fachböden' },
  // Bruner teak wardrobe; height estimated
  { id: 'teak-schrank', name: 'Teak-Schrank (Bruner)', kind: 'wardrobe', w: 100, d: 50, h: 180, color: '#93593a', variant: 'teak', desc: 'Bruner, Teak, mit Türen' },
  // IKEA KIVIK 3-seater, white (228 x 95 x 83)
  { id: 'sofa', name: 'Sofa (Kivik 3er)', kind: 'sofa', w: 228, d: 95, h: 83, color: '#ecebe6', variant: 'kivik', desc: 'IKEA KIVIK 3er, weiß' },
  // IKEA BESTÅ 180 wide, wall-mounted, with 4 white shelves on wall rails (160 wide) above; moves as one piece
  { id: 'besta', name: 'Bestå + Wandregal', kind: 'sideboard-shelf', w: 180, d: 42, h: 260, color: '#f6f5f2', desc: 'IKEA BESTÅ mit vier Wandregalen', lamp: 'globe' },
  // IKEA MALM 140 x 200 (outer size 156 x 209), oak veneer
  { id: 'bett', name: 'Bett (Malm 140×200)', kind: 'bed', w: 156, d: 209, h: 100, color: '#c9a47b', accent: '#f3f1ec', variant: 'malm', desc: 'IKEA MALM, Eiche, 140 × 200' },
  // Bent glass coffee table with a second level; size estimated
  { id: 'couchtisch', name: 'Glas-Couchtisch', kind: 'glass-table', w: 110, d: 60, h: 40, color: '#d6ece5', desc: 'Gebogenes Glas, zwei Ebenen' },
  // Round white container with two sliding fronts (Componibili style, Ø 42 cm)
  { id: 'nachttisch-rund', name: 'Nachttisch rund', kind: 'round-cabinet', w: 42, d: 42, h: 40, color: '#f3f2ee', desc: 'Rund, weiß, zwei Schiebetüren', lamp: 'mushroom' },
  // Square brown nightstand with drawers; size estimated
  { id: 'nachttisch-braun', name: 'Nachttisch braun', kind: 'nightstand', w: 40, d: 35, h: 55, color: '#6e4a32', desc: 'Eckig, drei Schubladen' },
  // Togo-style ottoman, white; size estimated
  { id: 'hocker', name: 'Hocker (Togo)', kind: 'pouf', w: 87, d: 100, h: 36, color: '#efeeea', desc: 'Fußablage im Togo-Stil, weiß' },
  // Curtain on a ceiling track in front of both PAX (2 × 100 cm), floor to ceiling (room height 350)
  { id: 'vorhang-schrank', name: 'Vorhang Kleiderschrank', kind: 'curtain', w: 200, d: 10, h: 350, color: '#e4dccf', desc: 'Deckenschiene, bis unter die Decke', resize: { min: 60, max: 560, step: 5 } },
  // Rugs: lie on the floor, ignored by furniture collisions. Slightly different heights so they stack cleanly.
  { id: 'teppich-perser', name: 'Teppich Perser', kind: 'rug', w: 140, d: 200, h: 1.2, color: '#8b2e2a', variant: 'persian', floor: true, desc: 'Perser, rot mit Medaillon' },
  { id: 'teppich-lohals', name: 'Teppich Lohals', kind: 'rug', w: 160, d: 230, h: 1.0, color: '#c4a274', variant: 'jute', floor: true, desc: 'IKEA LOHALS, Jute' },
  { id: 'teppich-streifen', name: 'Teppich gestreift', kind: 'rug', w: 80, d: 150, h: 0.8, color: '#ece6da', variant: 'stripes', floor: true, desc: 'Creme mit dunklen Streifen' },
];

/** Starting layout. x/y = centre of the footprint, rot = quarter turns clockwise. */
export const defaultLayout: Placement[] = [
  { id: 'bett', x: 243, y: 104.5, rot: 0 },
  { id: 'nachttisch-rund', x: 142, y: 21, rot: 0 },
  { id: 'nachttisch-braun', x: 346, y: 17.5, rot: 0 },
  { id: 'pax-1', x: 418, y: 25, rot: 0 },
  { id: 'pax-2', x: 518, y: 25, rot: 0 },
  { id: 'vorhang-schrank', x: 468, y: 55, rot: 0 },
  { id: 'teak-schrank', x: 557, y: 120, rot: 1 },
  { id: 'tisch', x: 65, y: 203, rot: 3 },
  { id: 'stuhl', x: 135, y: 203, rot: 1 },
  { id: 'besta', x: 105, y: 399, rot: 2 },
  { id: 'sofa', x: 344, y: 372.5, rot: 2 },
  { id: 'couchtisch', x: 344, y: 280, rot: 2 },
  { id: 'hocker', x: 450, y: 265, rot: 0 },
  { id: 'teppich-lohals', x: 345, y: 300, rot: 1 },
  { id: 'teppich-perser', x: 118, y: 300, rot: 1 },
  { id: 'teppich-streifen', x: 370, y: 135, rot: 0 },
];
