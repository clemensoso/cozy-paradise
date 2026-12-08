import type { FurnitureDef, Placement } from '../types';

/*
 * Furniture catalogue.
 *   w = width along the front, d = depth (front to back), h = height, all in cm.
 *   The "front" is the side you use (sofa seat, wardrobe doors, foot end of the bed).
 *   At rot = 0 the front points down in the plan.
 *
 * Kinds: bed, sofa, armchair, table, desk, chair, wardrobe, shelf, sideboard,
 *        nightstand, rug, plant, lamp, box
 *
 * PLACEHOLDERS: replace with the real pieces.
 */
export const furniture: FurnitureDef[] = [
  { id: 'bett', name: 'Bett', kind: 'bed', w: 140, d: 200, h: 90, color: '#9a7b5b', accent: '#9fb4c7' },
  { id: 'schrank', name: 'Kleiderschrank', kind: 'wardrobe', w: 150, d: 60, h: 210, color: '#e9e4dc' },
  { id: 'schreibtisch', name: 'Schreibtisch', kind: 'desk', w: 140, d: 70, h: 75, color: '#c9a47a' },
  { id: 'stuhl', name: 'Stuhl', kind: 'chair', w: 45, d: 50, h: 90, color: '#3d3d3d' },
  { id: 'sofa', name: 'Sofa', kind: 'sofa', w: 200, d: 90, h: 85, color: '#7d8b7a', accent: '#93a18f' },
  { id: 'couchtisch', name: 'Couchtisch', kind: 'table', w: 100, d: 60, h: 40, color: '#b08a63' },
  { id: 'teppich', name: 'Teppich', kind: 'rug', w: 200, d: 140, h: 1, color: '#d9c7ae', floor: true },
  { id: 'regal', name: 'Regal', kind: 'shelf', w: 80, d: 35, h: 180, color: '#e2d6c4' },
];

/** Starting layout. x/y = centre of the footprint, rot = quarter turns clockwise. */
export const defaultLayout: Placement[] = [
  { id: 'bett', x: 300, y: 100, rot: 0 },
  { id: 'schrank', x: 480, y: 30, rot: 0 },
  { id: 'schreibtisch', x: 55, y: 203, rot: 3 },
  { id: 'stuhl', x: 117, y: 203, rot: 1 },
  { id: 'sofa', x: 537, y: 215, rot: 1 },
  { id: 'couchtisch', x: 425, y: 215, rot: 1 },
  { id: 'teppich', x: 425, y: 215, rot: 1 },
  { id: 'regal', x: 300, y: 402.5, rot: 2 },
];
