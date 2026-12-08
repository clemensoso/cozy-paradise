import type { FurnitureDef } from './types';

// Procedural rug textures, drawn once per rug on a canvas (2 px per cm).
// The canvas spans the rug's width (x) and depth (y) in its unrotated orientation;
// the 2D plan uses it as an image, the 3D model as the texture of the top face.

const PX = 2;
const cache = new Map<string, HTMLCanvasElement>();

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

function persian(ctx: CanvasRenderingContext2D, W: number, H: number, f: FurnitureDef) {
  const rnd = rng(42);
  const red = f.color;
  const navy = '#22304f';
  const cream = '#e8dcc0';
  const gold = '#c48b3b';
  const fringe = 7 * PX;
  // fringe on the short ends
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(150,130,100,0.6)';
  ctx.lineWidth = 1;
  for (let x = 2; x < W; x += 4) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rnd() - 0.5) * 3, fringe);
    ctx.moveTo(x, H);
    ctx.lineTo(x + (rnd() - 0.5) * 3, H - fringe);
    ctx.stroke();
  }
  const x0 = 0;
  const y0 = fringe;
  const w = W;
  const h = H - 2 * fringe;
  // outer border
  ctx.fillStyle = navy;
  ctx.fillRect(x0, y0, w, h);
  const b = 16 * PX;
  ctx.fillStyle = cream;
  ctx.fillRect(x0 + 3 * PX, y0 + 3 * PX, w - 6 * PX, h - 6 * PX);
  ctx.fillStyle = navy;
  ctx.fillRect(x0 + 5 * PX, y0 + 5 * PX, w - 10 * PX, h - 10 * PX);
  // border motifs
  ctx.fillStyle = gold;
  for (let x = x0 + b; x < x0 + w - b; x += 9 * PX) {
    diamond(ctx, x, y0 + b / 2 + 2 * PX, 3 * PX);
    diamond(ctx, x, y0 + h - b / 2 - 2 * PX, 3 * PX);
  }
  for (let y = y0 + b; y < y0 + h - b; y += 9 * PX) {
    diamond(ctx, x0 + b / 2 + 2 * PX, y, 3 * PX);
    diamond(ctx, x0 + w - b / 2 - 2 * PX, y, 3 * PX);
  }
  // field
  const fx = x0 + b + 4 * PX;
  const fy = y0 + b + 4 * PX;
  const fw = w - 2 * (b + 4 * PX);
  const fh = h - 2 * (b + 4 * PX);
  ctx.fillStyle = cream;
  ctx.fillRect(fx - 2 * PX, fy - 2 * PX, fw + 4 * PX, fh + 4 * PX);
  ctx.fillStyle = red;
  ctx.fillRect(fx, fy, fw, fh);
  // small repeating motifs
  ctx.fillStyle = 'rgba(34,48,79,0.55)';
  for (let y = fy + 8 * PX; y < fy + fh - 4 * PX; y += 12 * PX)
    for (let x = fx + 8 * PX + ((y / (12 * PX)) % 2) * 6 * PX; x < fx + fw - 4 * PX; x += 12 * PX) diamond(ctx, x, y, 2.2 * PX);
  // medallion
  const cx = fx + fw / 2;
  const cy = fy + fh / 2;
  const mw = fw * 0.36;
  const mh = fh * 0.3;
  ctx.fillStyle = navy;
  lozenge(ctx, cx, cy, mw, mh);
  ctx.fillStyle = cream;
  lozenge(ctx, cx, cy, mw * 0.72, mh * 0.72);
  ctx.fillStyle = red;
  lozenge(ctx, cx, cy, mw * 0.5, mh * 0.5);
  ctx.fillStyle = gold;
  lozenge(ctx, cx, cy, mw * 0.18, mh * 0.18);
  // corner pieces
  ctx.fillStyle = navy;
  for (const [qx, qy] of [
    [fx, fy],
    [fx + fw, fy],
    [fx, fy + fh],
    [fx + fw, fy + fh],
  ]) {
    ctx.beginPath();
    ctx.moveTo(qx, qy);
    ctx.lineTo(qx + (qx === fx ? 1 : -1) * fw * 0.22, qy);
    ctx.lineTo(qx, qy + (qy === fy ? 1 : -1) * fh * 0.16);
    ctx.fill();
  }
  wear(ctx, W, H, rnd, 0.05);
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.fill();
}

function lozenge(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w * 0.55, y - h * 0.45);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w * 0.55, y + h * 0.45);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w * 0.55, y + h * 0.45);
  ctx.lineTo(x - w, y);
  ctx.lineTo(x - w * 0.55, y - h * 0.45);
  ctx.closePath();
  ctx.fill();
}

/** Flat-woven jute (IKEA LOHALS style): natural ribs with a darker edge band. */
function jute(ctx: CanvasRenderingContext2D, W: number, H: number, f: FurnitureDef) {
  const rnd = rng(7);
  ctx.fillStyle = f.color;
  ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) {
    const l = rnd();
    ctx.fillStyle = l > 0.5 ? `rgba(255,240,210,${0.08 + rnd() * 0.12})` : `rgba(90,60,25,${0.08 + rnd() * 0.12})`;
    ctx.fillRect(0, y, W, 1.2);
  }
  for (let x = 0; x < W; x += 6) {
    ctx.fillStyle = `rgba(90,60,25,${0.05 + rnd() * 0.06})`;
    ctx.fillRect(x, 0, 1.5, H);
  }
  ctx.strokeStyle = 'rgba(95,65,30,0.45)';
  ctx.lineWidth = 2.5 * PX;
  ctx.strokeRect(1.25 * PX, 1.25 * PX, W - 2.5 * PX, H - 2.5 * PX);
}

/** Cream rug with charcoal stripes across the width. */
function stripes(ctx: CanvasRenderingContext2D, W: number, H: number, f: FurnitureDef) {
  const rnd = rng(3);
  ctx.fillStyle = f.color;
  ctx.fillRect(0, 0, W, H);
  const band = 10 * PX;
  ctx.fillStyle = '#3a3836';
  for (let y = band; y < H - band / 2; y += band * 2) ctx.fillRect(0, y, W, band);
  ctx.fillStyle = 'rgba(58,56,54,0.6)';
  for (let y = band * 0.5; y < H; y += band * 2) ctx.fillRect(0, y - 1, W, 2);
  wear(ctx, W, H, rnd, 0.04);
  // short fringe
  ctx.strokeStyle = 'rgba(200,190,170,0.9)';
  ctx.lineWidth = 1;
  for (let x = 2; x < W; x += 4) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 3 * PX);
    ctx.moveTo(x, H);
    ctx.lineTo(x, H - 3 * PX);
    ctx.stroke();
  }
}

function wear(ctx: CanvasRenderingContext2D, W: number, H: number, rnd: () => number, amount: number) {
  for (let i = 0; i < (W * H) / 60; i++) {
    ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${amount})` : `rgba(0,0,0,${amount})`;
    ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
  }
}

/** Canvas with the rug's top pattern, or null for plain rugs. */
export function rugCanvas(f: FurnitureDef): HTMLCanvasElement | null {
  if (f.kind !== 'rug' || !f.variant) return null;
  let c = cache.get(f.id);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = Math.round(f.w * PX);
  c.height = Math.round(f.d * PX);
  const ctx = c.getContext('2d')!;
  if (f.variant === 'persian') persian(ctx, c.width, c.height, f);
  else if (f.variant === 'jute') jute(ctx, c.width, c.height, f);
  else if (f.variant === 'stripes') stripes(ctx, c.width, c.height, f);
  else return null;
  cache.set(f.id, c);
  return c;
}
