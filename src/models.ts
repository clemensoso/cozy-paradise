import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rugCanvas } from './rugs';
import type { FurnitureDef } from './types';

// Low-poly furniture. Every model is centred on its footprint, stands on y = 0,
// width along x, depth along z, front facing +z.

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export function mat(color: THREE.ColorRepresentation, roughness = 0.85): THREE.MeshStandardMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${roughness}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, flatShading: true });
    matCache.set(key, m);
  }
  return m;
}

const chrome = new THREE.MeshStandardMaterial({ color: '#dfe2e6', metalness: 1, roughness: 0.16 });

/** amount > 0 lightens, < 0 darkens. */
export function shade(color: string, amount: number): THREE.Color {
  const c = new THREE.Color(color);
  return amount >= 0 ? c.lerp(new THREE.Color('#ffffff'), amount) : c.lerp(new THREE.Color('#000000'), -amount);
}

type V3 = [number, number, number];

/** Box with its bottom at y. */
function box(g: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h / 2, z);
  g.add(mesh);
  return mesh;
}

function cyl(g: THREE.Object3D, rTop: number, rBot: number, h: number, x: number, y: number, z: number, m: THREE.Material, seg = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), m);
  mesh.position.set(x, y + h / 2, z);
  g.add(mesh);
  return mesh;
}

/** Round tube between two points. */
function tube(g: THREE.Object3D, a: V3, b: V3, r: number, m: THREE.Material, seg = 8) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), seg), m);
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.add(mesh);
  return mesh;
}

function hash(s: string): () => number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function legs(g: THREE.Object3D, w: number, d: number, h: number, inset: number, size: number, m: THREE.Material) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) box(g, size, h, size, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), m);
}

// ---------------------------------------------------------------- beds

function bed(g: THREE.Group, f: FurnitureDef) {
  if (f.variant === 'malm') return malmBed(g, f);
  const { w, d, h } = f;
  const frameH = 30;
  box(g, w, frameH, d, 0, 0, 0, mat(f.color, 0.7));
  box(g, w - 8, 22, d - 10, 0, frameH, 1, mat('#f4f1ea'));
  box(g, w, h, 8, 0, 0, -d / 2 + 4, mat(shade(f.color, -0.15), 0.7));
  pillows(g, w, frameH + 22, -d / 2 + 34);
  const blanket = d * 0.62;
  box(g, w - 4, 5, blanket, 0, frameH + 19, d / 2 - blanket / 2 - 3, mat(f.accent ?? '#9fb4c7'));
}

function pillows(g: THREE.Group, w: number, y: number, z: number) {
  const n = w > 120 ? 2 : 1;
  const pw = Math.min(70, (w - 24 - (n - 1) * 6) / n);
  const total = n * pw + (n - 1) * 6;
  for (let i = 0; i < n; i++) {
    const p = box(g, pw, 12, 40, -total / 2 + pw / 2 + i * (pw + 6), y, z, mat('#ffffff', 0.95));
    p.rotation.x = -0.12;
  }
}

/** IKEA MALM style: low side panels, tall flat headboard, mattress sits inside the frame. */
function malmBed(g: THREE.Group, f: FurnitureDef) {
  const { w, d, h } = f;
  const wood = mat(f.color, 0.5);
  const side = 38;
  const t = 2.5;
  for (const s of [-1, 1]) box(g, t, side, d - 4, s * (w / 2 - t / 2), 0, 2, wood);
  box(g, w, side, t, 0, 0, d / 2 - t / 2, wood);
  box(g, w, h, 4, 0, 0, -d / 2 + 2, wood);
  box(g, w - 2 * t - 2, 20, d - 4 - t - 2, 0, 30, 0.5, mat('#f6f4ee', 0.95));
  const blanket = (d - 10) * 0.66;
  box(g, w - 2 * t - 1, 7, blanket, 0, 47, d / 2 - t - blanket / 2 - 1, mat(f.accent ?? '#f3f1ec', 0.95));
  box(g, w - 2 * t - 1, 9, 14, 0, 47, d / 2 - t - blanket - 5, mat(f.accent ?? '#f3f1ec', 0.95)); // folded edge
  pillows(g, w, 50, -d / 2 + 30);
}

// ---------------------------------------------------------------- seating

function sofa(g: THREE.Group, f: FurnitureDef, seats: number) {
  const { w, d, h } = f;
  const kivik = f.variant === 'kivik';
  const seatH = 45;
  const backT = kivik ? 16 : 20;
  const arm = kivik ? 26 : Math.min(16, w * 0.15);
  const armH = kivik ? 63 : seatH + 16;
  const base = mat(f.color, 0.95);
  const cushion = mat(f.accent ?? shade(f.color, kivik ? -0.03 : 0.15), 0.95);
  legs(g, w, d, 4, 8, 4, mat('#3a3633'));
  box(g, w, seatH - 20, d, 0, 4, 0, base);
  const backCushD = kivik ? 20 : 0;
  const seatD = d - backT - backCushD;
  const cw = (w - 2 * arm) / seats;
  for (let i = 0; i < seats; i++)
    box(g, cw - 1.5, 16, seatD + backCushD * 0.4, -w / 2 + arm + cw / 2 + i * cw, seatH - 16, d / 2 - (seatD + backCushD * 0.4) / 2, cushion);
  box(g, w, kivik ? h - 12 : h, backT, 0, 0, -d / 2 + backT / 2, base);
  for (const s of [-1, 1]) {
    box(g, arm, armH - 3, d, s * (w / 2 - arm / 2), 0, 0, base);
    box(g, arm - 5, 3, d - 5, s * (w / 2 - arm / 2), armH - 3, 0, base);
  }
  if (kivik) {
    for (let i = 0; i < seats; i++) {
      const c = box(g, cw - 2.5, h - seatH + 2, backCushD, -w / 2 + arm + cw / 2 + i * cw, seatH - 2, -d / 2 + backT + backCushD / 2 - 2, cushion);
      c.rotation.x = -0.12;
    }
  }
}

function chair(g: THREE.Group, f: FurnitureDef) {
  const seatY = 44;
  const m = mat(f.color, 0.6);
  box(g, f.w, 5, f.d - 4, 0, seatY - 5, 2, m);
  legs(g, f.w, f.d, seatY - 5, 3, 3, m);
  box(g, f.w, f.h - seatY, 4, 0, seatY, -f.d / 2 + 2, m);
}

/** Chrome tube frame with black plywood seat and back shells. */
function shellChair(g: THREE.Group, f: FurnitureDef) {
  const shell = mat(f.color, 0.35);
  const seatY = 45;
  const yS = seatY - 2.5;
  const r = 0.9;
  const seat = box(g, f.w - 4, 1.4, f.d - 12, 0, seatY - 1.4, 3, shell);
  seat.rotation.x = 0.04;
  const lip = box(g, f.w - 6, 1.4, 4, 0, seatY - 0.6, f.d / 2 - 6, shell);
  lip.rotation.x = 0.5;
  const back = box(g, f.w - 2, 19, 1.4, 0, f.h - 20, -f.d / 2 + 5, shell);
  back.rotation.x = -0.12;
  for (const s of [-1, 1]) {
    const wing = box(g, 7, 17, 1.4, s * (f.w / 2 - 3.5), f.h - 19, -f.d / 2 + 6.4, shell);
    wing.rotation.y = s * 0.35;
    wing.rotation.x = -0.12;
  }
  for (const s of [-1, 1]) {
    tube(g, [s * 16, yS, 12], [s * 20.5, 0, 19], r, chrome);
    tube(g, [s * 16, yS, -10], [s * 20.5, 0, -19], r, chrome);
    tube(g, [s * 16, yS, 12], [s * 16, yS, -10], r, chrome);
    for (const z of [19, -19]) cyl(g, 1.2, 1.2, 1.5, s * 20.5, 0, z, mat('#111'), 8);
  }
  tube(g, [-16, yS, 1], [16, yS, 1], r, chrome);
  tube(g, [0, yS, 1], [0, yS, -f.d / 2 + 7], r, chrome);
  tube(g, [0, yS, -f.d / 2 + 7], [0, f.h - 13, -f.d / 2 + 6.8], r, chrome);
  tube(g, [-9, f.h - 13, -f.d / 2 + 6.8], [9, f.h - 13, -f.d / 2 + 6.8], r, chrome);
}

// ---------------------------------------------------------------- tables

function table(g: THREE.Group, f: FurnitureDef) {
  const top = 4;
  box(g, f.w, top, f.d, 0, f.h - top, 0, mat(f.color, 0.6));
  legs(g, f.w, f.d, f.h - top, 6, 5, mat(shade(f.color, -0.2), 0.6));
}

function desk(g: THREE.Group, f: FurnitureDef) {
  const top = 3;
  box(g, f.w, top, f.d, 0, f.h - top, 0, mat(f.color, 0.6));
  const metal = mat('#2f2f2f', 0.5);
  for (const s of [-1, 1]) {
    box(g, 4, f.h - top, 4, s * (f.w / 2 - 6), 0, f.d / 2 - 6, metal);
    box(g, 4, f.h - top, 4, s * (f.w / 2 - 6), 0, -f.d / 2 + 6, metal);
    box(g, 4, 4, f.d - 12, s * (f.w / 2 - 6), 10, 0, metal);
  }
}

/** Eiermann-style trestle table: two tube trestles, diagonal cross bracing at the back. */
function trestleTable(g: THREE.Group, f: FurnitureDef) {
  const top = 2.5;
  box(g, f.w, top, f.d, 0, f.h - top, 0, mat(f.color, 0.35));
  const steel = new THREE.MeshStandardMaterial({ color: f.accent ?? '#1d1d1d', roughness: 0.45, metalness: 0.4 });
  const r = 1.1;
  const fx = f.w / 2 - 30;
  const fz = f.d / 2 - 8;
  const yT = f.h - top - 1.2;
  for (const sx of [-1, 1]) {
    const x = sx * fx;
    for (const sz of [-1, 1]) tube(g, [x, 0, sz * fz], [x, yT, sz * (fz - 3)], r, steel);
    tube(g, [x, yT, -(fz - 3)], [x, yT, fz - 3], r, steel);
    tube(g, [x, 20, -fz + 0.7], [x, 20, fz - 0.7], r * 0.9, steel);
  }
  const zb = -(fz - 1.5);
  tube(g, [-fx, 14, zb], [fx, yT - 2, zb], r * 0.8, steel);
  tube(g, [-fx, yT - 2, zb], [fx, 14, zb], r * 0.8, steel);
}

/** Bent glass table with an intermediate shelf. */
function glassTable(g: THREE.Group, f: FurnitureDef) {
  const glass = new THREE.MeshStandardMaterial({
    color: f.color,
    transparent: true,
    opacity: 0.25,
    roughness: 0.04,
    metalness: 0.1,
    depthWrite: false,
  });
  const edge = new THREE.LineBasicMaterial({ color: '#5f9c86' });
  const t = 1.2;
  const parts: [number, number, number, number, number, number][] = [
    [f.w - 2 * t, t, f.d, 0, f.h - t, 0],
    [t, f.h - 1, f.d, -(f.w / 2 - t / 2), 0, 0],
    [t, f.h - 1, f.d, f.w / 2 - t / 2, 0, 0],
    [f.w - 2 * t, t, f.d, 0, 15, 0],
  ];
  for (const [w, h, d, x, y, z] of parts) {
    const m = box(g, w, h, d, x, y, z, glass);
    m.userData.noShadow = true;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edge);
    e.position.copy(m.position);
    g.add(e);
  }
  // rounded bends at the top corners
  for (const s of [-1, 1]) {
    const bend = new THREE.Mesh(new THREE.CylinderGeometry(t, t, f.d, 8, 1, false, 0, Math.PI / 2), glass);
    bend.rotation.x = Math.PI / 2;
    bend.rotation.y = s > 0 ? 0 : Math.PI / 2;
    bend.position.set(s * (f.w / 2 - t), f.h - t, 0);
    bend.userData.noShadow = true;
    g.add(bend);
  }
}

// ---------------------------------------------------------------- storage

function frontLines(g: THREE.Group, f: FurnitureDef, y0: number, h: number, cols: number, rows: number, handles: 'vertical' | 'horizontal' | 'none') {
  const gap = mat(shade(f.color, -0.35));
  const handle = mat('#8a8a8a', 0.4);
  const z = f.d / 2 + 0.3;
  for (let i = 1; i < cols; i++) box(g, 0.8, h - 4, 0.6, -f.w / 2 + (f.w * i) / cols, y0 + 2, z, gap);
  for (let j = 1; j < rows; j++) box(g, f.w - 4, 0.8, 0.6, 0, y0 + (h * j) / rows, z, gap);
  if (handles === 'none') return;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const cx = -f.w / 2 + (f.w * (i + 0.5)) / cols;
      const cy = y0 + (h * (j + 0.5)) / rows;
      if (handles === 'vertical') {
        const hx = cols > 1 ? cx + (i % 2 === 0 ? 1 : -1) * (f.w / cols / 2 - 5) : cx + f.w / 2 - 6;
        box(g, 1.5, Math.min(30, h * 0.2), 2, hx, cy - Math.min(15, h * 0.1), z + 0.5, handle);
      } else {
        box(g, Math.min(16, f.w / cols / 3), 1.5, 2, cx, cy, z + 0.5, handle);
      }
    }
}

function wardrobe(g: THREE.Group, f: FurnitureDef) {
  if (f.variant === 'teak') return teakWardrobe(g, f);
  box(g, f.w, 8, f.d - 4, 0, 0, -2, mat(shade(f.color, -0.3)));
  box(g, f.w, f.h - 8, f.d, 0, 8, 0, mat(f.color, 0.6));
  frontLines(g, f, 8, f.h - 8, Math.max(1, Math.round(f.w / 50)), 1, 'vertical');
}

/** Danish mid-century teak wardrobe on tapered legs, two doors with recessed grips. */
function teakWardrobe(g: THREE.Group, f: FurnitureDef) {
  const teak = mat(f.color, 0.45);
  const dark = mat(shade(f.color, -0.45), 0.6);
  const legH = 14;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const l = cyl(g, 2.2, 1.2, legH, sx * (f.w / 2 - 7), 0, sz * (f.d / 2 - 7), mat(shade(f.color, -0.15), 0.45), 8);
      l.rotation.z = sx * 0.08;
      l.rotation.x = -sz * 0.08;
    }
  box(g, f.w, f.h - legH - 2, f.d, 0, legH, 0, teak);
  box(g, f.w + 1.5, 2, f.d + 1.5, 0, f.h - 2, 0, mat(shade(f.color, 0.06), 0.4));
  const z = f.d / 2;
  box(g, 0.7, f.h - legH - 8, 0.6, 0, legH + 3, z + 0.3, dark);
  box(g, f.w - 4, 0.7, 0.6, 0, legH + 4, z + 0.3, dark);
  for (const s of [-1, 1]) box(g, 2.4, 42, 1.4, s * 3.2, f.h * 0.48, z + 0.5, dark);
}

/** IKEA PAX without doors: 'hanging' = rail with clothes, 'shelves' = folded stacks. */
function openWardrobe(g: THREE.Group, f: FurnitureDef) {
  const white = mat(f.color, 0.6);
  const inner = mat(shade(f.color, -0.05), 0.7);
  const t = 1.8;
  const { w, d, h } = f;
  for (const s of [-1, 1]) box(g, t, h, d, s * (w / 2 - t / 2), 0, 0, white);
  box(g, w - 2 * t, t, d, 0, h - t, 0, white);
  box(g, w - 2 * t, 8, d - 4, 0, 0, -2, inner);
  box(g, w - 2 * t, t, d, 0, 8, 0, white);
  box(g, w - 2 * t, h - 10, 0.8, 0, 9, -d / 2 + 0.4, inner);
  const rnd = hash(f.id);
  const cloth = ['#2f3640', '#c8bfae', '#7b8d8e', '#efece5', '#1f1f1f', '#a0522d', '#d9cbb4', '#556b5d', '#8e9aaf', '#6b4f3f'];
  const pick = () => mat(cloth[Math.floor(rnd() * cloth.length)], 0.95);
  const inW = w - 2 * t;

  if (f.variant === 'hanging') {
    box(g, inW, t, d - 2, 0, h - 38, 1, white);
    const railY = h - 46;
    tube(g, [-inW / 2, railY, 0], [inW / 2, railY, 0], 1.2, chrome);
    let x = -inW / 2 + 4;
    while (x < inW / 2 - 4) {
      const len = 65 + rnd() * 45;
      const thick = 1.6 + rnd() * 2.2;
      box(g, thick, len, 40 + rnd() * 6, x, railY - len - 3, 0, pick());
      x += thick + 1.2 + rnd() * 2.5;
    }
    for (let i = 0; i < 2; i++) box(g, 40, 24, 38, -inW / 4 + (i * inW) / 2, 9.8, 2, mat('#d4c6ad', 1));
    // things on the top shelf
    stacks(g, rnd, pick, -inW / 2 + 6, inW / 2 - 6, h - 38 + t, 3);
  } else {
    const rows = 6;
    const step = (h - 10) / rows;
    for (let k = 1; k < rows; k++) {
      const y = 9.8 + k * step;
      box(g, inW, t, d - 2, 0, y, 1, white);
    }
    for (let k = 0; k < rows; k++) {
      const y = 9.8 + k * step + t;
      stacks(g, rnd, pick, -inW / 2 + 4, inW / 2 - 4, y, Math.max(2, Math.floor((step - 8) / 4.6)));
    }
  }
}

function stacks(g: THREE.Group, rnd: () => number, pick: () => THREE.Material, x0: number, x1: number, y: number, maxLayers: number) {
  let x = x0;
  while (x < x1 - 20) {
    const sw = 26 + rnd() * 6;
    if (x + sw > x1) break;
    if (rnd() < 0.2) {
      x += 10;
      continue;
    }
    const n = 2 + Math.floor(rnd() * (maxLayers - 1));
    for (let j = 0; j < n; j++) box(g, sw - rnd() * 3, 4.4, 30, x + sw / 2 + (rnd() - 0.5) * 1.5, y + j * 4.5, 2, pick());
    x += sw + 3;
  }
}

function sideboard(g: THREE.Group, f: FurnitureDef, rows: number) {
  const legH = 10;
  legs(g, f.w, f.d, legH, 4, 3, mat('#3a3a3a', 0.5));
  box(g, f.w, f.h - legH, f.d, 0, legH, 0, mat(f.color, 0.6));
  frontLines(g, f, legH, f.h - legH, Math.max(1, Math.round(f.w / 60)), rows, 'horizontal');
}

/** IKEA BESTÅ (wall-mounted, drawers) with four white shelves on wall rails above. */
function sideboardShelf(g: THREE.Group, f: FurnitureDef) {
  const white = mat(f.color, 0.45);
  const railMat = mat('#e7e6e2', 0.4);
  const bh = 64;
  const by = 18;
  box(g, f.w, bh, f.d, 0, by, 0, white);
  const gap = mat(shade(f.color, -0.25));
  const z = f.d / 2 + 0.3;
  for (let i = 1; i < 3; i++) box(g, 0.6, bh - 1, 0.6, -f.w / 2 + (f.w * i) / 3, by + 0.5, z, gap);
  box(g, f.w - 1, 0.6, 0.6, 0, by + bh / 2, z, gap);

  const shelfW = Math.min(160, f.w);
  const shelfD = 28;
  const back = -f.d / 2;
  const top = by + bh;
  const rails = [-shelfW / 2 + 14, 0, shelfW / 2 - 14];
  for (const x of rails) box(g, 2.6, f.h - top - 8, 1.4, x, top + 8, back + 0.7, railMat);
  const shelfYs = [top + 42, top + 82, top + 122, top + 162].filter((y) => y < f.h - 2);
  const rnd = hash(f.id);
  shelfYs.forEach((y, i) => {
    const zMid = back + 1.4 + shelfD / 2;
    box(g, shelfW, 2, shelfD, 0, y, zMid, white);
    for (const x of rails) box(g, 1.4, 7, shelfD - 8, x, y - 7, back + 1.4 + (shelfD - 8) / 2, railMat);
    // large opal globe on the second shelf, left; decoration only to its right
    const withLamp = f.lamp === 'globe' && i === 1;
    if (withLamp) globeLamp(g, -shelfW / 2 + 36, y + 2, zMid + 1, 16);
    decorShelf(g, rnd, withLamp ? -shelfW / 2 + 62 : -shelfW / 2 + 10, shelfW / 2 - 10, y + 2, zMid);
  });
  decorShelf(g, rnd, -f.w / 2 + 12, f.w / 2 - 12, top, 0);
}

function decorShelf(g: THREE.Group, rnd: () => number, x0: number, x1: number, y: number, z: number) {
  const items = 1 + Math.floor(rnd() * 3);
  const slots = Array.from({ length: items }, (_, i) => x0 + ((x1 - x0) * (i + 0.3 + rnd() * 0.4)) / items);
  for (const x of slots) {
    const kind = Math.floor(rnd() * 5);
    if (kind === 0) {
      // white vase
      cyl(g, 4, 6, 10, x, y, z, mat('#f1efe9', 0.7), 12);
      const s = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 8), mat('#f1efe9', 0.7));
      s.position.set(x, y + 14, z);
      g.add(s);
      cyl(g, 1.8, 2.5, 8, x, y + 19, z, mat('#f1efe9', 0.7), 10);
    } else if (kind === 1) {
      // book stack
      for (let j = 0; j < 3; j++) box(g, 24 - j * 2, 3, 18 - j, x, y + j * 3, z, mat(['#e5ddd0', '#2f2f2f', '#c9b9a0'][j], 0.9));
    } else if (kind === 2) {
      // picture frame leaning on the wall
      const fr = box(g, 28, 36, 1.8, x, y, z - 6, mat('#a0683e', 0.5));
      fr.rotation.x = -0.12;
      const pic = box(g, 22, 30, 0.4, x, y + 3, z - 4.9, mat('#e9e7e2', 0.9));
      pic.rotation.x = -0.12;
    } else if (kind === 3) {
      // black bowl on a foot
      cyl(g, 6, 3, 5, x, y + 2, z, mat('#1d1d1d', 0.5), 12);
      cyl(g, 2.5, 2.5, 2, x, y, z, mat('#1d1d1d', 0.5), 10);
    } else {
      // glasses
      const glass = new THREE.MeshStandardMaterial({ color: '#dfeef2', transparent: true, opacity: 0.45, roughness: 0.05 });
      for (let j = 0; j < 3; j++) {
        const c = cyl(g, 2.8, 2.5, 11, x - 6 + j * 6, y, z, glass, 10);
        c.userData.noShadow = true;
      }
    }
  }
}

function shelf(g: THREE.Group, f: FurnitureDef) {
  const m = mat(f.color, 0.6);
  const t = 2;
  box(g, f.w, f.h, 1.5, 0, 0, -f.d / 2 + 0.75, mat(shade(f.color, -0.1)));
  for (const s of [-1, 1]) box(g, t, f.h, f.d, s * (f.w / 2 - t / 2), 0, 0, m);
  const n = Math.max(2, Math.round(f.h / 36));
  const step = (f.h - t) / n;
  for (let i = 0; i <= n; i++) box(g, f.w - 2 * t, t, f.d - 1.5, 0, i * step, 0.75, m);
}

// ---------------------------------------------------------------- misc

/** Rug with a procedural pattern on top. */
function rug(g: THREE.Group, f: FurnitureDef) {
  const h = Math.max(0.6, f.h);
  const canvas = rugCanvas(f);
  const side = mat(f.color, 1);
  let top: THREE.Material = side;
  if (canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    top = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  }
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(f.w, h, f.d), [side, side, top, side, side, side]);
  mesh.position.y = h / 2;
  g.add(mesh);
}

/** Round stackable container with sliding fronts and finger holes (Componibili style). */
function roundCabinet(g: THREE.Group, f: FurnitureDef) {
  const r = Math.min(f.w, f.d) / 2;
  const body = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.35 });
  const dark = mat('#2a2a2a', 0.6);
  const seg = 40;
  const base = 2;
  cyl(g, r - 2, r - 2, base, 0, 0, 0, dark, seg);
  const tiers = 2;
  const th = (f.h - base - 2) / tiers;
  for (let i = 0; i < tiers; i++) {
    const y = base + i * th;
    cyl(g, r, r, th - 0.6, 0, y, 0, body, seg);
    // groove between tiers
    cyl(g, r - 0.8, r - 0.8, 0.6, 0, y + th - 0.6, 0, mat('#cfcdc7', 0.5), seg);
    // sliding front: slightly proud curved panel with a finger hole
    const front = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.4, r + 0.4, th - 5, seg, 1, true, -0.95, 1.9), body);
    front.position.set(0, y + th / 2 - 0.3, 0);
    g.add(front);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(2.4, 20), dark);
    hole.position.set(r * 0.32, y + th / 2, Math.sqrt((r + 0.5) ** 2 - (r * 0.32) ** 2));
    hole.rotation.y = Math.asin(0.32);
    g.add(hole);
  }
  // lid with a lip
  cyl(g, r, r, 2, 0, f.h - 2, 0, body, seg);
  cyl(g, r - 2.5, r - 2.5, 0.4, 0, f.h, 0, mat('#e6e4df', 0.4), seg);
}

/** Togo-style ottoman, drawn schematically as a soft, well-rounded block. */
function pouf(g: THREE.Group, f: FurnitureDef) {
  const m = new THREE.MeshStandardMaterial({ color: f.color, roughness: 1 });
  const r = Math.min(15, f.h / 2 - 0.5);
  const body = new THREE.Mesh(new RoundedBoxGeometry(f.w, f.h, f.d, 8, r), m);
  body.position.y = f.h / 2;
  g.add(body);
}

// ---------------------------------------------------------------- lamps (switched on)

const glow = new THREE.MeshStandardMaterial({ color: '#fff6e6', emissive: '#ffd59a', emissiveIntensity: 1.6, roughness: 0.6 });
const bulb = new THREE.MeshBasicMaterial({ color: '#fff3dc' });

/** Warm point light; distances are in cm, so the intensity is large. */
function warmLight(g: THREE.Object3D, x: number, y: number, z: number, intensity = 9000) {
  const l = new THREE.PointLight('#ffc27a', intensity, 0, 2);
  l.position.set(x, y, z);
  g.add(l);
  return l;
}

function noShadow(o: THREE.Object3D) {
  o.traverse((c) => (c.userData.noShadow = true));
  return o;
}

/** Opal glass sphere on a small base, standing on a shelf. */
function globeLamp(g: THREE.Object3D, x: number, y: number, z: number, r = 11) {
  cyl(g, r * 0.36, r * 0.45, 2.5, x, y, z, mat('#2d2d2d', 0.4), 20);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), glow);
  ball.position.set(x, y + 2.5 + r, z);
  g.add(noShadow(ball));
  warmLight(g, x, y + 2.5 + r, z + r + 6, 16000);
}

/** Mushroom table lamp (white dome on a slim stem). */
function mushroomLamp(g: THREE.Object3D, x: number, y: number, z: number) {
  const white = new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.5 });
  cyl(g, 6.5, 7, 1.5, x, y, z, white, 28);
  cyl(g, 1.1, 1.1, 24, x, y + 1.5, z, white, 10);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(13, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), white);
  dome.position.set(x, y + 25, z);
  g.add(dome);
  const under = new THREE.Mesh(new THREE.CircleGeometry(12.6, 32), bulb);
  under.rotation.x = Math.PI / 2;
  under.position.set(x, y + 25.05, z);
  g.add(noShadow(under));
  warmLight(g, x, y + 21, z, 9000);
}

/** Articulated black desk lamp, shade pointing down and forward. */
function deskLamp(g: THREE.Object3D, x: number, y: number, z: number) {
  const black = new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.4, metalness: 0.3 });
  cyl(g, 7, 7.5, 2, x, y, z, black, 24);
  const elbow: V3 = [x + 4, y + 34, z - 6];
  const head: V3 = [x - 10, y + 46, z + 16];
  tube(g, [x, y + 2, z], elbow, 0.8, black);
  tube(g, elbow, head, 0.8, black);
  const shadeG = new THREE.Group();
  shadeG.position.set(...head);
  shadeG.rotation.x = 0.5;
  const shadeMesh = new THREE.Mesh(new THREE.CylinderGeometry(3, 8, 11, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.4, side: THREE.DoubleSide }));
  shadeMesh.position.y = -5.5;
  shadeG.add(shadeMesh);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(7.6, 24), bulb);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = -10.5;
  shadeG.add(noShadow(disc));
  g.add(shadeG);
  const lp = new THREE.Vector3(0, -14, 0).applyEuler(shadeG.rotation).add(shadeG.position);
  warmLight(g, lp.x, lp.y, lp.z, 7000);
}

/** Pleated fabric hanging from y = 0 upwards: x = width, z = folds. */
export function pleatGeometry(width: number, height: number, amp = 2.6, foldWidth = 9): THREE.BufferGeometry {
  const segs = Math.max(4, Math.round(width / 3));
  const geo = new THREE.PlaneGeometry(width, height, segs, 1);
  const pos = geo.attributes.position;
  const folds = Math.max(2, Math.round(width / foldWidth));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin(((x + width / 2) / width) * folds * Math.PI * 2) * amp);
  }
  geo.translate(0, height / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Floor-to-ceiling curtain on a ceiling track, closed across its full width. */
function curtain(g: THREE.Group, f: FurnitureDef) {
  const track = mat('#ecebe7', 0.4);
  box(g, f.w + 4, 2.5, 4, 0, f.h - 2.5, 0, track);
  const fabric = new THREE.MeshStandardMaterial({ color: f.color, roughness: 1, side: THREE.DoubleSide });
  const cloth = new THREE.Mesh(pleatGeometry(f.w, f.h - 4.5, Math.min(3.2, f.d / 2 - 0.5), 10), fabric);
  cloth.position.y = 1;
  g.add(cloth);
}

function plant(g: THREE.Group, f: FurnitureDef) {
  const r = Math.min(f.w, f.d) / 2;
  const potH = Math.min(f.h * 0.3, 40);
  cyl(g, r * 0.6, r * 0.45, potH, 0, 0, 0, mat(f.accent ?? '#c46f4e'), 8);
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat(f.color, 0.9));
  const fh = f.h - potH;
  leaves.scale.set(1, fh / (2 * r), 1);
  leaves.position.set(0, potH + fh / 2, 0);
  g.add(leaves);
}

function lamp(g: THREE.Group, f: FurnitureDef) {
  const r = Math.min(f.w, f.d) / 2;
  const metal = mat('#2d2d2d', 0.4);
  cyl(g, r * 0.6, r * 0.7, 3, 0, 0, 0, metal, 16);
  cyl(g, 1.2, 1.2, f.h - 28, 0, 3, 0, metal, 6);
  const shadeMat = new THREE.MeshStandardMaterial({ color: f.color, emissive: '#ffcf8a', emissiveIntensity: 0.4, flatShading: true });
  cyl(g, r * 0.45, r, 28, 0, f.h - 28, 0, shadeMat, 12);
}

export function buildModel(f: FurnitureDef): THREE.Group {
  const g = new THREE.Group();
  switch (f.kind) {
    case 'bed':
      bed(g, f);
      break;
    case 'sofa':
      sofa(g, f, f.w > 170 ? 3 : 2);
      break;
    case 'armchair':
      sofa(g, f, 1);
      break;
    case 'table':
      table(g, f);
      break;
    case 'desk':
      desk(g, f);
      break;
    case 'trestle-table':
      trestleTable(g, f);
      if (f.lamp === 'desk') deskLamp(g, f.w / 2 - 22, f.h, -f.d / 2 + 18);
      break;
    case 'glass-table':
      glassTable(g, f);
      break;
    case 'chair':
      chair(g, f);
      break;
    case 'shell-chair':
      shellChair(g, f);
      break;
    case 'wardrobe':
      wardrobe(g, f);
      break;
    case 'open-wardrobe':
      openWardrobe(g, f);
      break;
    case 'shelf':
      shelf(g, f);
      break;
    case 'sideboard':
      sideboard(g, f, 3);
      break;
    case 'sideboard-shelf':
      sideboardShelf(g, f);
      break;
    case 'nightstand':
      sideboard(g, f, f.h > 50 ? 3 : 2);
      break;
    case 'rug':
      rug(g, f);
      break;
    case 'round-cabinet':
      roundCabinet(g, f);
      if (f.lamp === 'mushroom') mushroomLamp(g, 0, f.h + 0.4, 0);
      break;
    case 'pouf':
      pouf(g, f);
      break;
    case 'curtain':
      curtain(g, f);
      break;
    case 'plant':
      plant(g, f);
      break;
    case 'lamp':
      lamp(g, f);
      break;
    default:
      box(g, f.w, f.h, f.d, 0, 0, 0, mat(f.color));
  }
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = f.kind !== 'rug' && !o.userData.noShadow;
      o.receiveShadow = true;
    }
  });
  return g;
}
