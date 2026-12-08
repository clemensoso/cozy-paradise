import type { CurtainDef, RoomDef } from '../types';

/*
 * Floor plan (all values in cm, inner wall surfaces). Altbau.
 *
 *        568
 *   +-------------------+
 *   |                   | 65
 *   |                   +--+   <- small step of 14 cm (582 - 568)
 *   |                      |
 * W |                      | 355
 * W |                      |
 *   |                      |
 *   +---------------[ T ]--+
 *            582       90  10
 *
 * Left wall (top to bottom): 56 | window 115 | 64 | window 115 | 70  = 420
 * Door: 90 cm wide, 10 cm from the right corner, hinge on the right, opens inward.
 */

const curtain: CurtainDef = {
  panelWidth: 34,
  overlap: 4,
  rodHeight: 305,
  offset: 7,
  color: '#f2ede4',
};

export const room: RoomDef = {
  name: 'Zimmer',
  height: 350,
  // edges: top, step (vertical), step (horizontal), right, bottom, left (exterior wall with windows)
  wallThickness: [15, 15, 15, 15, 15, 45],
  outline: [
    { x: 0, y: 0 },
    { x: 568, y: 0 },
    { x: 568, y: 65 },
    { x: 582, y: 65 },
    { x: 582, y: 420 },
    { x: 0, y: 420 },
  ],
  windows: [
    // sill, height, niche depth and arch rise are estimates until measured
    { id: 'fenster-1', from: { x: 0, y: 56 }, to: { x: 0, y: 171 }, sill: 85, height: 180, nicheDepth: 30, archRise: 18, curtain },
    { id: 'fenster-2', from: { x: 0, y: 235 }, to: { x: 0, y: 350 }, sill: 85, height: 180, nicheDepth: 30, archRise: 18, curtain },
  ],
  doors: [
    {
      id: 'tuer',
      from: { x: 482, y: 420 },
      to: { x: 572, y: 420 },
      hinge: 'to',
      opensInward: true,
      height: 215,
    },
  ],
  fixtures: [
    // Radiators under the windows. Dimensions are estimates (100 x 10 x 60 cm, 10 cm above floor).
    { id: 'heizung-1', name: 'Heizung', kind: 'radiator', x: 4, y: 63.5, sx: 10, sy: 100, height: 60, elevation: 10 },
    { id: 'heizung-2', name: 'Heizung', kind: 'radiator', x: 4, y: 242.5, sx: 10, sy: 100, height: 60, elevation: 10 },
  ],
};
