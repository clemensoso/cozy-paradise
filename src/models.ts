import * as THREE from 'three';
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

/** amount > 0 lightens, < 0 darkens. */
export function shade(color: string, amount: number): THREE.Color {
  const c = new THREE.Color(color);
  return amount >= 0 ? c.lerp(new THREE.Color('#ffffff'), amount) : c.lerp(new THREE.Color('#000000'), -amount);
}

/** Box with its bottom at y. */
function box(g: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h / 2, z);
  g.add(mesh);
  return mesh;
}

function cyl(g: THREE.Object3D, rTop: number, rBot: number, h: number, x: number, y: number, z: number, m: THREE.Material, seg = 10) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), m);
  mesh.position.set(x, y + h / 2, z);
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

function bed(g: THREE.Group, f: FurnitureDef) {
  const { w, d, h } = f;
  const frameH = 30;
  const wood = mat(f.color, 0.7);
  box(g, w, frameH, d, 0, 0, 0, wood);
  box(g, w - 8, 22, d - 10, 0, frameH, 1, mat('#f4f1ea'));
  box(g, w, h, 8, 0, 0, -d / 2 + 4, mat(shade(f.color, -0.15), 0.7));
  const n = w > 120 ? 2 : 1;
  const pw = (w - 20 - (n - 1) * 6) / n;
  for (let i = 0; i < n; i++)
    box(g, pw, 12, 38, -w / 2 + 10 + pw / 2 + i * (pw + 6), frameH + 22, -d / 2 + 34, mat('#ffffff'));
  const blanket = d * 0.62;
  box(g, w - 4, 5, blanket, 0, frameH + 19, d / 2 - blanket / 2 - 3, mat(f.accent ?? '#9fb4c7'));
}

function sofa(g: THREE.Group, f: FurnitureDef, seats: number) {
  const { w, d, h } = f;
  const seatH = 44;
  const backT = 20;
  const arm = Math.min(16, w * 0.15);
  const base = mat(f.color);
  const cushion = mat(f.accent ?? shade(f.color, 0.15));
  box(g, w, seatH - 14, d, 0, 0, 0, base);
  const cw = (w - 2 * arm) / seats;
  for (let i = 0; i < seats; i++)
    box(g, cw - 2, 14, d - backT - 2, -w / 2 + arm + cw / 2 + i * cw, seatH - 14, backT / 2, cushion);
  box(g, w, h, backT, 0, 0, -d / 2 + backT / 2, base);
  for (const s of [-1, 1]) box(g, arm, seatH + 16, d, s * (w / 2 - arm / 2), 0, 0, base);
  for (const s of [-1, 1]) for (const z of [-1, 1]) box(g, 4, 6, 4, s * (w / 2 - 6), -6, z * (d / 2 - 6), mat('#333'));
}

function table(g: THREE.Group, f: FurnitureDef) {
  const top = 4;
  const m = mat(f.color, 0.6);
  box(g, f.w, top, f.d, 0, f.h - top, 0, m);
  legs(g, f.w, f.d, f.h - top, 6, 5, mat(shade(f.color, -0.2), 0.6));
}

function desk(g: THREE.Group, f: FurnitureDef) {
  const top = 3;
  const m = mat(f.color, 0.6);
  box(g, f.w, top, f.d, 0, f.h - top, 0, m);
  const metal = mat('#2f2f2f', 0.5);
  for (const s of [-1, 1]) {
    box(g, 4, f.h - top, 4, s * (f.w / 2 - 6), 0, f.d / 2 - 6, metal);
    box(g, 4, f.h - top, 4, s * (f.w / 2 - 6), 0, -f.d / 2 + 6, metal);
    box(g, 4, 4, f.d - 12, s * (f.w / 2 - 6), 10, 0, metal);
  }
  box(g, f.w - 12, 8, 2, 0, f.h - top - 8, -f.d / 2 + 6, metal);
}

function chair(g: THREE.Group, f: FurnitureDef) {
  const seatY = 44;
  const m = mat(f.color, 0.6);
  box(g, f.w, 5, f.d - 4, 0, seatY - 5, 2, m);
  legs(g, f.w, f.d, seatY - 5, 3, 3, m);
  box(g, f.w, f.h - seatY, 4, 0, seatY, -f.d / 2 + 2, m);
  for (const s of [-1, 1]) box(g, 3, f.h - seatY, 3, s * (f.w / 2 - 1.5), seatY, -f.d / 2 + 2, m);
}

function frontLines(g: THREE.Group, f: FurnitureDef, y0: number, h: number, cols: number, rows: number, handles: 'vertical' | 'horizontal') {
  const gap = mat(shade(f.color, -0.35));
  const handle = mat('#8a8a8a', 0.4);
  const z = f.d / 2 + 0.3;
  for (let i = 1; i < cols; i++) box(g, 0.8, h - 4, 0.6, -f.w / 2 + (f.w * i) / cols, y0 + 2, z, gap);
  for (let j = 1; j < rows; j++) box(g, f.w - 4, 0.8, 0.6, 0, y0 + (h * j) / rows, z, gap);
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
  box(g, f.w, 8, f.d - 4, 0, 0, -2, mat(shade(f.color, -0.3)));
  box(g, f.w, f.h - 8, f.d, 0, 8, 0, mat(f.color, 0.6));
  frontLines(g, f, 8, f.h - 8, Math.max(1, Math.round(f.w / 50)), 1, 'vertical');
}

function sideboard(g: THREE.Group, f: FurnitureDef, rows: number) {
  const legH = 10;
  legs(g, f.w, f.d, legH, 4, 3, mat('#3a3a3a', 0.5));
  box(g, f.w, f.h - legH, f.d, 0, legH, 0, mat(f.color, 0.6));
  frontLines(g, f, legH, f.h - legH, Math.max(1, Math.round(f.w / 60)), rows, 'horizontal');
}

function shelf(g: THREE.Group, f: FurnitureDef) {
  const m = mat(f.color, 0.6);
  const t = 2;
  box(g, f.w, f.h, 1.5, 0, 0, -f.d / 2 + 0.75, mat(shade(f.color, -0.1)));
  for (const s of [-1, 1]) box(g, t, f.h, f.d, s * (f.w / 2 - t / 2), 0, 0, m);
  const n = Math.max(2, Math.round(f.h / 36));
  const step = (f.h - t) / n;
  const rnd = hash(f.id);
  const bookColors = ['#7c4a3a', '#3f5d7a', '#c49a46', '#5b7a52', '#a35d5d', '#d8cdb8', '#2f3e46'];
  for (let i = 0; i <= n; i++) {
    const y = i * step;
    box(g, f.w - 2 * t, t, f.d - 1.5, 0, y, 0.75, m);
    if (i === n) break;
    let x = -f.w / 2 + t + 1;
    const maxX = f.w / 2 - t - 1;
    while (x < maxX - 3) {
      if (rnd() < 0.18) {
        x += 6 + rnd() * 10;
        continue;
      }
      const bw = 2 + rnd() * 3;
      if (x + bw > maxX) break;
      const bh = Math.min(step - t - 3, 18 + rnd() * 10);
      box(g, bw, bh, f.d * 0.7, x + bw / 2, y + t, f.d * 0.05, mat(bookColors[Math.floor(rnd() * bookColors.length)]));
      x += bw + 0.3;
    }
  }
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
    case 'chair':
      chair(g, f);
      break;
    case 'wardrobe':
      wardrobe(g, f);
      break;
    case 'shelf':
      shelf(g, f);
      break;
    case 'sideboard':
      sideboard(g, f, 3);
      break;
    case 'nightstand':
      sideboard(g, f, 2);
      break;
    case 'rug':
      box(g, f.w, Math.max(0.6, f.h), f.d, 0, 0, 0, mat(f.color, 1));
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
  // sofa feet sit below y = 0; lift everything so the lowest point is on the floor
  const bbox = new THREE.Box3().setFromObject(g);
  if (bbox.min.y < 0) g.children.forEach((c) => (c.position.y -= bbox.min.y));
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = f.kind !== 'rug';
      o.receiveShadow = true;
    }
  });
  return g;
}
