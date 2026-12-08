import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { room } from './data/room';
import { doorSwing, findEdge, footprintSize, polygonBounds, sizedDef, wallParam, wallSpans } from './geometry';
import type { WallSpan } from './geometry';
import { icon, Rotate3d, ViewEye, ViewTop, ZoomIn } from './icons';
import type { IconNode } from 'lucide';
import { buildModel, mat, pleatGeometry } from './models';
import { catalog, Store } from './state';
import type { Placement } from './types';

// Plan (x, y) maps to world (x, z). y is up. Units: cm.

/** Brown parquet floorboards, kept calm: small tone steps between boards, fine grain, soft joints. */
function plankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d')!;
  const rows = 11; // ~18 cm boards on a 200 cm tile
  const rh = 1024 / rows;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = 'hsl(25, 36%, 37%)';
  ctx.fillRect(0, 0, 1024, 1024);
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 900;
    while (x < 1024) {
      const len = 900 + rnd() * 700;
      ctx.fillStyle = `hsl(${24 + rnd() * 3}, ${34 + rnd() * 4}%, ${35.5 + rnd() * 3.5}%)`;
      ctx.fillRect(x, r * rh, len, rh);
      // fine, faint grain along the board
      for (let k = 0; k < 5; k++) {
        ctx.strokeStyle = `rgba(70,38,18,${0.03 + rnd() * 0.04})`;
        ctx.lineWidth = 0.8 + rnd();
        const y0 = r * rh + 4 + rnd() * (rh - 8);
        ctx.beginPath();
        ctx.moveTo(x, y0);
        for (let px = x; px < x + len; px += 80) ctx.lineTo(px, y0 + Math.sin(px * 0.006 + k) * 1.5);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(45,24,10,0.22)';
      ctx.fillRect(x, r * rh, 1.5, rh);
      x += len;
    }
    ctx.fillStyle = 'rgba(45,24,10,0.28)';
    ctx.fillRect(0, r * rh, 1024, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Matrix that maps wall-local coordinates (x = along wall, y = up, z = into the room) to world. Right-handed, so no mirrored faces. */
function wallBasis(w: WallSpan): THREE.Matrix4 {
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(w.u.x, 0, w.u.y),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(-w.n.x, 0, -w.n.y),
  );
  m.setPosition(w.a.x, 0, w.a.y);
  return m;
}

/** Pleated curtain panel in local coordinates: x = width, y = up from 0, z = folds. */
function curtainGeometry(width: number, height: number): THREE.BufferGeometry {
  const segs = Math.max(4, Math.round(width / 3));
  const g = new THREE.PlaneGeometry(width, height, segs, 1);
  const pos = g.attributes.position;
  const folds = Math.max(2, Math.round(width / 9));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin(((x + width / 2) / width) * folds * Math.PI * 2) * 2.6);
  }
  g.translate(0, height / 2, 0);
  g.computeVertexNormals();
  return g;
}

export function createView3D(container: HTMLElement, viewBar: HTMLElement, store: Store) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ece7df');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;

  const b = polygonBounds(room.outline);
  const H = room.height;
  const maxT = Math.max(...room.wallThickness);
  const center = new THREE.Vector3((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);

  // --- lights
  scene.add(new THREE.HemisphereLight('#fff8ee', '#9c8068', 0.75));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
  sun.position.set(center.x - 700, 560, center.z + 180);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -600;
  sc.right = sc.top = 600;
  sc.near = 10;
  sc.far = 2400;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.8;
  scene.add(sun, sun.target);

  // --- floor
  const shape = new THREE.Shape(room.outline.map((p) => new THREE.Vector2(p.x, -p.y)));
  const tex = plankTexture();
  tex.repeat.set(1 / 200, 1 / 200);
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(b.maxX - b.minX + 2 * maxT + 40, 4, b.maxY - b.minY + 2 * maxT + 40), mat('#d9d2c7', 1));
  // keep the plate well below the floor so the two surfaces never fight for the same depth
  plate.position.set(center.x, -4, center.z);
  plate.receiveShadow = true;
  scene.add(plate);

  // --- materials
  const wallMat = mat('#e6ddcf', 0.95);
  const archMat = new THREE.MeshStandardMaterial({ color: '#e6ddcf', roughness: 0.95, side: THREE.DoubleSide });
  const trimMat = mat('#f8f7f3', 0.55);
  const frameMat = mat('#fbfaf7', 0.45);
  const sillMat = mat('#e9e4da', 0.35);
  const glassMat = new THREE.MeshStandardMaterial({ color: '#bcd6ea', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1 });
  const curtainMat = new THREE.MeshStandardMaterial({ color: store.settings.curtainColor, roughness: 1, side: THREE.DoubleSide });
  const sheerMat = new THREE.MeshStandardMaterial({
    color: store.settings.sheerColor,
    roughness: 1,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const trackMat = mat('#fbfaf7', 0.4);
  const rodMat = new THREE.MeshStandardMaterial({ color: '#2b2a28', roughness: 0.35, metalness: 0.8 });

  // --- walls
  const spans = wallSpans(room);
  const wallGroups: THREE.Group[] = [];
  /** Corner blocks past each wall's ends; only shown while the neighbouring wall is shown. */
  const wallEnds: { a: THREE.Group; b: THREE.Group }[] = [];
  const corniceGroups: THREE.Group[] = [];
  const curtainGroups: THREE.Group[] = [];
  const rodGroups: THREE.Group[] = [];
  const sheerClosedGroups: THREE.Group[] = [];
  const sheerOpenGroups: THREE.Group[] = [];
  const railGroups: THREE.Group[] = [];

  spans.forEach((w, i) => {
    const T = w.thickness;
    const full = new THREE.Group();
    scene.add(full);
    wallGroups.push(full);
    const basis = wallBasis(w);

    /** Box along the wall: s = position along the edge, off = distance outward from the inner surface. */
    const along = (s0: number, s1: number, y0: number, y1: number, off0: number, off1: number, m: THREE.Material, shadow = true, g: THREE.Object3D = full) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(s1 - s0, y1 - y0, off1 - off0), m);
      mesh.position.set((s0 + s1) / 2, (y0 + y1) / 2, -(off0 + off1) / 2);
      mesh.applyMatrix4(basis);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };

    type Opening = { s0: number; s1: number; door: boolean };
    const openings: Opening[] = [];

    for (const win of room.windows) {
      if (findEdge(room.outline, win.from, win.to) !== i) continue;
      const [s0, s1] = [wallParam(w, win.from), wallParam(w, win.to)].sort((p, q) => p - q);
      openings.push({ s0, s1, door: false });
      const top = win.sill + win.height;
      const D = Math.min(win.nicheDepth, T - 6);

      // wall below the sill, full thickness
      along(s0, s1, 0, win.sill, 0, T, wallMat);
      // niche: segmental arch, from the inner surface to the window plane
      const c = (s1 - s0) / 2;
      const rise = Math.max(1, win.archRise);
      const R = (c * c + rise * rise) / (2 * rise);
      const cy = top + rise - R;
      const mid = (s0 + s1) / 2;
      const th1 = Math.atan2(top - cy, c);
      const archShape = new THREE.Shape();
      archShape.moveTo(s0, H);
      archShape.lineTo(s1, H);
      archShape.lineTo(s1, top);
      const steps = 18;
      for (let k = 1; k < steps; k++) {
        const th = th1 + ((Math.PI - 2 * th1) * k) / steps;
        archShape.lineTo(mid + R * Math.cos(th), cy + R * Math.sin(th));
      }
      archShape.lineTo(s0, top);
      archShape.closePath();
      const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: D, bevelEnabled: false, curveSegments: 1 });
      archGeo.translate(0, 0, -D);
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.applyMatrix4(basis);
      arch.castShadow = arch.receiveShadow = true;
      full.add(arch);
      // wall behind the niche, above the window
      along(s0, s1, top, H, D, T, wallMat);

      // window: white wooden frame with mullion and transom (Oberlicht)
      const f0 = D;
      const f1 = D + 7;
      const fw = 6;
      const transom = top - 48;
      along(s0, s0 + fw, win.sill, top, f0, f1, frameMat);
      along(s1 - fw, s1, win.sill, top, f0, f1, frameMat);
      along(s0, s1, top - fw, top, f0, f1, frameMat);
      along(s0, s1, win.sill, win.sill + fw + 2, f0 - 1, f1, frameMat);
      along(mid - 3.5, mid + 3.5, win.sill, transom, f0 - 0.5, f1, frameMat);
      along(s0, s1, transom - 3.5, transom + 3.5, f0 - 0.5, f1, frameMat);
      for (const [g0, g1] of [
        [s0 + fw, mid - 3.5],
        [mid + 3.5, s1 - fw],
      ])
        along(g0 + 4, g1 - 4, transom + 3.5, top - fw, f0 + 2.5, f0 + 3, frameMat); // sash edges
      along(s0 + fw, s1 - fw, win.sill + fw, top - fw, f0 + 3.3, f0 + 3.8, glassMat, false);
      // stone sill inside the niche, flush with the wall
      along(s0 - 1, s1 + 1, win.sill - 4, win.sill, -1.5, D, sillMat);

      // curtains: a light day curtain drawn across the window, an opaque pair open beside it.
      // Built for both mounts (rod above the window / ceiling track), the setting picks one.
      const cur = win.curtain;
      if (cur) {
        const cg = new THREE.Group();
        full.add(cg);
        curtainGroups.push(cg);
        const r0 = s0 - cur.panelWidth - 6;
        const r1 = s1 + cur.panelWidth + 6;
        const panels: [number, number][] = [
          [s0 - cur.panelWidth + cur.overlap, s0 + cur.overlap],
          [s1 - cur.overlap, s1 - cur.overlap + cur.panelWidth],
        ];
        const hang = (g: THREE.Group, p0: number, p1: number, h: number, z: number, m: THREE.Material, sheer: boolean) => {
          const mesh = new THREE.Mesh(sheer ? pleatGeometry(p1 - p0, h, 1.8, 7) : curtainGeometry(p1 - p0, h), m);
          mesh.position.set((p0 + p1) / 2, 1.5, z);
          mesh.applyMatrix4(basis);
          mesh.castShadow = !sheer;
          mesh.receiveShadow = true;
          g.add(mesh);
        };
        const layers = (g: THREE.Group, h: number, zSheer: number, zOpaque: number) => {
          // day curtain: one sheet across the window, or two gathered panels beside it (behind the opaque ones)
          const closed = new THREE.Group();
          const open = new THREE.Group();
          g.add(closed, open);
          sheerClosedGroups.push(closed);
          sheerOpenGroups.push(open);
          hang(closed, s0 - 6, s1 + 6, h, zSheer, sheerMat, true);
          for (const [p0, p1] of panels) hang(open, p0 + (p0 < s0 ? 3 : -3), p1 + (p0 < s0 ? 3 : -3), h, zSheer, sheerMat, true);
          for (const [p0, p1] of panels) hang(g, p0, p1, h, zOpaque, curtainMat, false);
        };

        // rod: double rod on wall brackets above the window
        const rodG = new THREE.Group();
        cg.add(rodG);
        rodGroups.push(rodG);
        const zS = cur.offset;
        const zO = cur.offset + 7;
        layers(rodG, cur.rodHeight - 6, zS, zO);
        for (const z of [zS, zO]) {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(z === zO ? 1.3 : 0.9, z === zO ? 1.3 : 0.9, r1 - r0, 10), rodMat);
          rod.rotation.z = Math.PI / 2;
          rod.position.set((r0 + r1) / 2, cur.rodHeight, z);
          rod.applyMatrix4(basis);
          rodG.add(rod);
        }
        for (const s of [r0, r1]) {
          const knob = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8), rodMat);
          knob.position.set(s, cur.rodHeight, zO);
          knob.applyMatrix4(basis);
          rodG.add(knob);
          along(s + (s === r0 ? 4 : -6), s + (s === r0 ? 6 : -4), cur.rodHeight - 2, cur.rodHeight + 2, -zO, 0, rodMat, false, rodG);
        }

        // ceiling track: two slim rails in front of the cornice, fabric from floor to ceiling
        const railG = new THREE.Group();
        cg.add(railG);
        railGroups.push(railG);
        const zRS = 14;
        const zRO = 21;
        layers(railG, H - 5.5, zRS, zRO);
        for (const z of [zRS, zRO]) along(r0, r1, H - 2.5, H - 0.2, -(z + 1.5), -(z - 1.5), trackMat, false, railG);
      }
    }

    for (const d of room.doors) {
      if (findEdge(room.outline, d.from, d.to) !== i) continue;
      const [s0, s1] = [wallParam(w, d.from), wallParam(w, d.to)].sort((p, q) => p - q);
      openings.push({ s0, s1, door: true });
      along(s0, s1, d.height, H, 0, T, wallMat);
      // profiled casing (room side) + reveal
      along(s0 - 12, s0, 0, d.height + 12, -2.2, 0, trimMat);
      along(s1, s1 + 12, 0, d.height + 12, -2.2, 0, trimMat);
      along(s0 - 15, s1 + 15, d.height + 12, d.height + 18, -3.2, 0, trimMat);
      along(s0 - 2, s0, 0, d.height, 0, T, trimMat);
      along(s1, s1 + 2, 0, d.height, 0, T, trimMat);
      along(s0, s1, d.height, d.height + 2, 0, T, trimMat);
    }
    openings.sort((p, q) => p.s0 - q.s0);

    // solid wall between openings
    let s = 0;
    for (const o of openings) {
      if (o.s0 > s) along(s, o.s0, 0, H, 0, T, wallMat);
      s = o.s1;
    }
    if (w.len > s) along(s, w.len, 0, H, 0, T, wallMat);
    const endA = new THREE.Group();
    const endB = new THREE.Group();
    full.add(endA, endB);
    if (w.extA > 0) along(-w.extA, 0, 0, H, 0, T, wallMat, true, endA);
    if (w.extB > 0) along(w.len, w.len + w.extB, 0, H, 0, T, wallMat, true, endB);
    wallEnds.push({ a: endA, b: endB });

    // skirting boards (Sockelleiste), interrupted by doors
    s = 0;
    const skirting = (a: number, z: number) => {
      if (z - a < 1) return;
      along(a, z, 0.2, 17.6, -1.8, 0, trimMat, false);
      along(a, z, 15, 18, -2.6, 0, trimMat, false);
    };
    for (const o of openings.filter((o) => o.door)) {
      skirting(s, o.s0 - 12);
      s = o.s1 + 12;
    }
    skirting(s, w.len);

    // stucco cornice (Stuckleiste) under the ceiling
    // tops kept just below the wall top to avoid coplanar faces
    const cornice = new THREE.Group();
    full.add(cornice);
    corniceGroups.push(cornice);
    along(0, w.len, H - 16, H - 0.4, -3, 0, trimMat, false, cornice);
    along(0, w.len, H - 10, H - 0.8, -6.5, 0, trimMat, false, cornice);
    along(0, w.len, H - 5, H - 1.2, -10, 0, trimMat, false, cornice);
  });

  // --- door leaves: Altbau panel doors (Kassettentür)
  const doorLeaves: THREE.Group[] = [];
  for (const d of room.doors) {
    const sw = doorSwing(d, room.outline);
    const dir = { x: (sw.openEnd.x - sw.hinge.x) / sw.radius, y: (sw.openEnd.y - sw.hinge.y) / sw.radius };
    const alongWall = { x: (sw.closedEnd.x - sw.hinge.x) / sw.radius, y: (sw.closedEnd.y - sw.hinge.y) / sw.radius };
    const th = 4;
    const L = sw.radius - 3;
    const leaf = new THREE.Group();
    const white = mat('#fbfaf6', 0.5);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(L, d.height - 1, th), white);
    slab.position.set(L / 2, d.height / 2, 0);
    leaf.add(slab);
    const panel = (y0: number, y1: number) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(L - 26, y1 - y0, th + 2), white);
      p.position.set(L / 2, (y0 + y1) / 2, 0);
      leaf.add(p);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(L - 40, y1 - y0 - 14, th + 3), white);
      inner.position.copy(p.position);
      leaf.add(inner);
    };
    panel(16, 88);
    panel(108, d.height - 16);
    for (const z of [-1, 1]) {
      const knob = new THREE.Mesh(new THREE.BoxGeometry(12, 2, 2.5), mat('#b8a07a', 0.3));
      knob.position.set(L - 9, 105, z * (th / 2 + 2.5));
      leaf.add(knob);
    }
    leaf.traverse((o) => {
      o.castShadow = o.receiveShadow = true;
    });
    leaf.rotation.y = Math.atan2(-dir.y, dir.x);
    leaf.position.set(sw.hinge.x + alongWall.x * (th / 2 + 2), 0, sw.hinge.y + alongWall.y * (th / 2 + 2));
    scene.add(leaf);
    doorLeaves.push(leaf);
  }

  // --- radiators: ribbed Altbau radiators
  for (const f of room.fixtures) {
    const g = new THREE.Group();
    const longX = f.sx >= f.sy;
    const length = longX ? f.sx : f.sy;
    const depth = longX ? f.sy : f.sx;
    const ribMat = mat('#f7f6f2', 0.4);
    for (let s = 2.5; s < length - 1; s += 5) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(longX ? 3.4 : depth, f.height, longX ? depth : 3.4), ribMat);
      rib.position.set(longX ? f.x + s : f.x + f.sx / 2, f.elevation + f.height / 2, longX ? f.y + f.sy / 2 : f.y + s);
      g.add(rib);
    }
    for (const y of [f.elevation + 4, f.elevation + f.height - 4]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(longX ? length : depth * 0.6, 3, longX ? depth * 0.6 : length), ribMat);
      bar.position.set(f.x + f.sx / 2, y, f.y + f.sy / 2);
      g.add(bar);
    }
    g.traverse((o) => (o.castShadow = o.receiveShadow = true));
    // belongs to the wall it stands against, so it hides together with that wall
    const cx = f.x + f.sx / 2;
    const cy = f.y + f.sy / 2;
    let best = 0;
    let bestDist = Infinity;
    spans.forEach((sp, i) => {
      const t = Math.max(0, Math.min(sp.len, (cx - sp.a.x) * sp.u.x + (cy - sp.a.y) * sp.u.y));
      const d = Math.hypot(sp.a.x + sp.u.x * t - cx, sp.a.y + sp.u.y * t - cy);
      if (d < bestDist) [best, bestDist] = [i, d];
    });
    wallGroups[best].add(g);
  }

  // --- furniture
  const models = new Map<string, THREE.Group>();
  const builtWidth = new Map<string, number>();
  const addModel = (p: Placement) => {
    const def = catalog.get(p.id);
    if (!def) return;
    const sized = sizedDef(def, p);
    const g = buildModel(sized);
    g.userData.id = p.id;
    models.set(p.id, g);
    builtWidth.set(p.id, sized.w);
    scene.add(g);
  };
  store.placements.forEach(addModel);

  const selGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.5, 0, -0.5),
    new THREE.Vector3(0.5, 0, -0.5),
    new THREE.Vector3(0.5, 0, 0.5),
    new THREE.Vector3(-0.5, 0, 0.5),
  ]);
  const selection = new THREE.LineLoop(selGeo, new THREE.LineBasicMaterial({ color: '#f5b400', depthTest: false }));
  selection.renderOrder = 10;
  scene.add(selection);

  // --- cameras
  // 'orbit': camera circles the room at a fixed elevation, angle set by the slider or by dragging the view.
  // 'top' and 'eye' are fixed views.
  const camera = new THREE.PerspectiveCamera(40, 1, 8, 6000);
  type Mode = 'orbit' | 'top' | 'eye';
  const VIEW_KEY = 'cozy-paradise:camera';
  const corners = [
    { deg: 45, name: 'Ecke Tür' },
    { deg: 135, name: 'Ecke Fenster unten' },
    { deg: 225, name: 'Ecke Fenster oben' },
    { deg: 315, name: 'Ecke Vorsprung' },
  ];
  const ELEVATION = Math.atan2(1.15, Math.SQRT2);
  let mode: Mode = 'orbit';
  let azimuth = 45;
  const ZOOM_MIN = 1;
  const ZOOM_MAX = 3;
  let zoom = 1;
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}');
    if (['orbit', 'top', 'eye'].includes(saved.mode)) mode = saved.mode;
    if (Number.isFinite(saved.azimuth)) azimuth = saved.azimuth;
    if (Number.isFinite(saved.zoom)) zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, saved.zoom));
  } catch {
    /* ignore */
  }
  const norm = (deg: number) => ((deg % 360) + 360) % 360;
  const angleDiff = (a: number, c: number) => Math.abs(((a - c + 540) % 360) - 180);

  function viewName(): string {
    if (mode === 'top') return 'Von oben';
    if (mode === 'eye') return 'Augenhöhe Tür';
    const c = corners.find((k) => angleDiff(azimuth, k.deg) < 0.5);
    return c ? c.name : `${Math.round(azimuth)}°`;
  }

  // floating bar: orbit slider | top | eye
  const sliderWrap = document.createElement('label');
  sliderWrap.className = 'orbit';
  sliderWrap.dataset.tip = 'Kamera drehen (auch durch Ziehen im Bild)';
  sliderWrap.append(icon(Rotate3d, 20));
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '360';
  slider.step = '1';
  slider.setAttribute('aria-label', 'Kamera drehen');
  sliderWrap.append(slider);
  const ticks = document.createElement('span');
  ticks.className = 'orbit-ticks';
  for (const c of corners) {
    const t = document.createElement('i');
    t.style.left = `${(c.deg / 360) * 100}%`;
    t.title = c.name;
    ticks.append(t);
  }
  sliderWrap.append(ticks);
  const divider = () => {
    const d = document.createElement('span');
    d.className = 'divider';
    return d;
  };
  // zoom: narrows the lens towards the middle of the picture, in every camera mode
  const zoomWrap = document.createElement('label');
  zoomWrap.className = 'orbit zoom active';
  zoomWrap.dataset.tip = 'Zoom (auch mit dem Mausrad)';
  zoomWrap.append(icon(ZoomIn, 20));
  const zoomSlider = document.createElement('input');
  zoomSlider.type = 'range';
  zoomSlider.min = String(ZOOM_MIN * 100);
  zoomSlider.max = String(ZOOM_MAX * 100);
  zoomSlider.step = '1';
  zoomSlider.setAttribute('aria-label', 'Zoom');
  zoomWrap.append(zoomSlider);
  zoomSlider.addEventListener('input', () => setZoom(Number(zoomSlider.value) / 100));
  function setZoom(z: number) {
    zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    applyView();
  }
  const fixedBtn = (m: Mode, label: string, node: IconNode) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn';
    btn.dataset.tip = label;
    btn.dataset.mode = m;
    btn.setAttribute('aria-label', label);
    btn.append(icon(node, 22));
    btn.addEventListener('click', () => setMode(m));
    return btn;
  };
  viewBar.append(sliderWrap, divider(), zoomWrap, divider(), fixedBtn('top', 'Von oben', ViewTop), fixedBtn('eye', 'Augenhöhe Tür', ViewEye));

  slider.addEventListener('input', () => {
    let a = Number(slider.value);
    // gentle magnet to the four corner views
    for (const c of corners) if (angleDiff(a, c.deg) <= 3) a = c.deg;
    setOrbit(a);
  });

  function setOrbit(deg: number) {
    mode = 'orbit';
    azimuth = norm(deg);
    applyView();
  }
  function setMode(m: Mode) {
    mode = m;
    applyView();
  }

  function applyView() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    camera.aspect = w / h;
    camera.fov = mode === 'eye' ? 66 : 40;
    camera.up.set(0, 1, 0);
    const vf = THREE.MathUtils.degToRad(camera.fov);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    if (mode === 'eye') {
      camera.position.set(527, 165, 385);
      camera.lookAt(150, 120, 140);
    } else if (mode === 'top') {
      camera.up.set(0, 0, -1);
      const hw = (b.maxX - b.minX) / 2 + maxT + 10;
      const hd = (b.maxY - b.minY) / 2 + maxT + 10;
      // wall tops are closer to the camera than the floor
      const dist = Math.max(hd / Math.tan(vf / 2), hw / Math.tan(hf / 2)) + H;
      camera.position.set(center.x, dist, center.z + 0.01);
      camera.lookAt(center.x, 0, center.z);
    } else {
      const target = center.clone().setY(70);
      const R = Math.hypot((b.maxX - b.minX) / 2 + maxT * 0.5, (b.maxY - b.minY) / 2 + maxT * 0.5, H / 2) * 0.9;
      const dist = R / Math.sin(Math.min(vf, hf) / 2);
      const a = THREE.MathUtils.degToRad(azimuth);
      const dir = new THREE.Vector3(Math.cos(a) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.sin(a) * Math.cos(ELEVATION));
      camera.position.copy(target).addScaledVector(dir, dist);
      camera.lookAt(target);
    }
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    // hide walls standing between camera and room (incl. their skirting, windows and curtains)
    const N = spans.length;
    const facing = spans.map((sp) => mode === 'top' || (camera.position.x - sp.a.x) * sp.n.x + (camera.position.z - sp.a.y) * sp.n.y <= 1);
    // a short wall piece (the 14 cm step) would stand alone when a neighbour is hidden
    const shown = facing.map((v, i) => v && (spans[i].len >= 30 || (facing[(i + N - 1) % N] && facing[(i + 1) % N])));
    spans.forEach((_, i) => {
      wallGroups[i].visible = shown[i];
      wallEnds[i].a.visible = shown[(i + N - 1) % N];
      wallEnds[i].b.visible = shown[(i + 1) % N];
    });
    // UI state
    slider.value = String(Math.round(azimuth));
    slider.style.setProperty('--pct', `${(azimuth / 360) * 100}%`);
    zoomSlider.value = String(Math.round(zoom * 100));
    zoomSlider.style.setProperty('--pct', `${((zoom - ZOOM_MIN) / (ZOOM_MAX - ZOOM_MIN)) * 100}%`);
    sliderWrap.classList.toggle('active', mode === 'orbit');
    viewBar.querySelectorAll<HTMLElement>('[data-mode]').forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === mode));
    const label = document.getElementById('view-name');
    if (label) label.textContent = viewName();
    localStorage.setItem(VIEW_KEY, JSON.stringify({ mode, azimuth, zoom }));
    render();
  }

  // --- picking + drag to orbit
  const raycaster = new THREE.Raycaster();
  let down: { x: number; y: number; az: number; id: number; dragging: boolean } | null = null;
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, az: azimuth, id: e.pointerId, dragging: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x;
    if (!down.dragging && Math.abs(dx) > 5) {
      down.dragging = true;
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('orbiting');
    }
    if (down.dragging) setOrbit(down.az - dx * 0.35);
  });
  const endDrag = () => {
    canvas.classList.remove('orbiting');
    down = null;
  };
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      setZoom(zoom * Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );
  canvas.addEventListener('pointerup', (e) => {
    const wasDrag = down?.dragging;
    endDrag();
    if (wasDrag) return;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects([...models.values()].filter((m) => m.visible), true);
    let id: string | null = null;
    if (hits.length) {
      let o: THREE.Object3D | null = hits[0].object;
      while (o && !o.userData.id) o = o.parent;
      id = o?.userData.id ?? null;
    }
    store.select(id);
  });

  // --- update / render
  function render() {
    renderer.render(scene, camera);
  }

  function update() {
    for (const p of store.placements) {
      // resizable pieces are rebuilt when their width changes
      const def = catalog.get(p.id);
      if (def?.resize && sizedDef(def, p).w !== builtWidth.get(p.id)) {
        const old = models.get(p.id);
        if (old) {
          scene.remove(old);
          old.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        }
        addModel(p);
      }
      const g = models.get(p.id);
      if (!g) continue;
      g.visible = !p.hidden;
      g.position.set(p.x, 0, p.y);
      g.rotation.y = (-p.rot * Math.PI) / 2;
    }
    curtainGroups.forEach((g) => (g.visible = store.settings.showCurtains));
    rodGroups.forEach((g) => (g.visible = store.settings.curtainMount === 'rod'));
    railGroups.forEach((g) => (g.visible = store.settings.curtainMount === 'rail'));
    sheerClosedGroups.forEach((g) => (g.visible = store.settings.sheerClosed));
    sheerOpenGroups.forEach((g) => (g.visible = !store.settings.sheerClosed));
    curtainMat.color.set(store.settings.curtainColor);
    sheerMat.color.set(store.settings.sheerColor);
    corniceGroups.forEach((g) => (g.visible = store.settings.showCornice));
    doorLeaves.forEach((g) => (g.visible = store.settings.showDoor));
    const sel = store.selected ? store.get(store.selected) : null;
    if (sel && !sel.hidden) {
      const [sx, sy] = footprintSize(sizedDef(catalog.get(sel.id)!, sel), sel.rot);
      selection.visible = true;
      selection.position.set(sel.x, 1.5, sel.y);
      selection.scale.set(sx + 4, 1, sy + 4);
    } else {
      selection.visible = false;
    }
    render();
  }

  const ro = new ResizeObserver(() => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    applyView();
  });
  ro.observe(container);

  store.subscribe(update);
  update();
  applyView();

  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  return {
    /** Plan coordinates (cm) of the floor point under a screen position, or null. */
    clientToPlan(x: number, y: number) {
      const rect = canvas.getBoundingClientRect();
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
      const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.ray.intersectPlane(floorPlane, new THREE.Vector3());
      return hit ? { x: hit.x, y: hit.z } : null;
    },
  };
}
