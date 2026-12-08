import * as THREE from 'three';
import { room } from './data/room';
import { doorSwing, findEdge, footprintSize, isConvexCorner, outwardNormal, polygonBounds, polygonEdges } from './geometry';
import { buildModel, mat } from './models';
import { catalog, Store } from './state';
import type { Point } from './types';

// Plan (x, y) maps to world (x, z). y is up. Units: cm.

interface CameraView {
  name: string;
  /** Direction from the room centre to the camera (orbit views). */
  dir?: THREE.Vector3;
  up?: THREE.Vector3;
  /** Fixed eye position + target (eye-level views). */
  eye?: THREE.Vector3;
  target?: THREE.Vector3;
  fov?: number;
}

interface WallGroup {
  full: THREE.Group;
  cut: THREE.Group;
  a: Point;
  n: Point;
}

function plankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  const rows = 10;
  const rh = 512 / rows;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 300;
    while (x < 512) {
      const len = 220 + rnd() * 200;
      const l = 76 + rnd() * 8;
      ctx.fillStyle = `hsl(32, 38%, ${l}%)`;
      ctx.fillRect(x, r * rh, len, rh);
      ctx.fillStyle = 'rgba(90,60,30,0.25)';
      ctx.fillRect(x, r * rh, 1.5, rh);
      x += len;
    }
    ctx.fillStyle = 'rgba(90,60,30,0.3)';
    ctx.fillRect(0, r * rh, 512, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createView3D(container: HTMLElement, viewBar: HTMLElement, store: Store) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ece7df');

  const b = polygonBounds(room.outline);
  const t = room.wallThickness;
  const H = room.height;
  const center = new THREE.Vector3((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);

  // --- lights
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9a68f', 1.6));
  const sun = new THREE.DirectionalLight('#fff4e2', 2.4);
  sun.position.set(center.x - 650, 520, center.z + 160);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -520;
  sc.right = sc.top = 520;
  sc.near = 10;
  sc.far = 2200;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.8;
  scene.add(sun, sun.target);

  // --- floor
  const shape = new THREE.Shape(room.outline.map((p) => new THREE.Vector2(p.x, -p.y)));
  const floorGeo = new THREE.ShapeGeometry(shape);
  const tex = plankTexture();
  tex.repeat.set(1 / 200, 1 / 200);
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // ground plate outside so the room doesn't float
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(b.maxX - b.minX + 2 * t + 40, 4, b.maxY - b.minY + 2 * t + 40),
    mat('#d9d2c7', 1),
  );
  plate.position.set(center.x, -2.05, center.z);
  plate.receiveShadow = true;
  scene.add(plate);

  // --- walls
  const wallMat = mat('#f3efe8', 0.95);
  const cutMat = mat('#6f6760', 0.9);
  const frameMat = mat('#fafafa', 0.5);
  const glassMat = new THREE.MeshStandardMaterial({ color: '#a9cbe6', transparent: true, opacity: 0.28, roughness: 0.05 });
  const edges = polygonEdges(room.outline);
  const walls: WallGroup[] = [];

  edges.forEach(([A, B], i) => {
    const len = Math.hypot(B.x - A.x, B.y - A.y);
    const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len };
    const n = outwardNormal(A, B);
    const extA = isConvexCorner(room.outline, i) ? t : 0;
    const extB = isConvexCorner(room.outline, (i + 1) % edges.length) ? t : 0;
    const full = new THREE.Group();
    const cut = new THREE.Group();
    scene.add(full, cut);
    walls.push({ full, cut, a: A, n });

    /** Box along the wall: s = position along the edge, off = distance outward from the inner surface. */
    const along = (g: THREE.Group, s0: number, s1: number, y0: number, y1: number, off0: number, off1: number, m: THREE.Material, shadow = true) => {
      const len2 = s1 - s0;
      const th = off1 - off0;
      const sm = (s0 + s1) / 2;
      const om = (off0 + off1) / 2;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(Math.abs(u.x) * len2 + Math.abs(n.x) * th, y1 - y0, Math.abs(u.y) * len2 + Math.abs(n.y) * th),
        m,
      );
      mesh.position.set(A.x + u.x * sm + n.x * om, (y0 + y1) / 2, A.y + u.y * sm + n.y * om);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    const proj = (p: Point) => (p.x - A.x) * u.x + (p.y - A.y) * u.y;

    type Opening = { s0: number; s1: number; bottom: number; top: number; door: boolean };
    const openings: Opening[] = [];
    for (const w of room.windows) {
      if (findEdge(room.outline, w.from, w.to) !== i) continue;
      const [s0, s1] = [proj(w.from), proj(w.to)].sort((p, q) => p - q);
      openings.push({ s0, s1, bottom: w.sill, top: w.sill + w.height, door: false });
      // frame, mullion, glass, sill board
      const fw = 5;
      const top = w.sill + w.height;
      along(full, s0, s0 + fw, w.sill, top, t * 0.25, t * 0.75, frameMat);
      along(full, s1 - fw, s1, w.sill, top, t * 0.25, t * 0.75, frameMat);
      along(full, s0, s1, top - fw, top, t * 0.25, t * 0.75, frameMat);
      along(full, s0, s1, w.sill, w.sill + fw, t * 0.25, t * 0.75, frameMat);
      along(full, (s0 + s1) / 2 - 3, (s0 + s1) / 2 + 3, w.sill, top, t * 0.3, t * 0.7, frameMat);
      along(full, s0 + fw, s1 - fw, w.sill + fw, top - fw, t * 0.48, t * 0.52, glassMat, false);
      along(full, s0 - 6, s1 + 6, w.sill - 3, w.sill, -16, t * 0.5, mat('#ffffff', 0.4));
    }
    for (const d of room.doors) {
      if (findEdge(room.outline, d.from, d.to) !== i) continue;
      const [s0, s1] = [proj(d.from), proj(d.to)].sort((p, q) => p - q);
      openings.push({ s0, s1, bottom: 0, top: d.height, door: true });
      along(full, s0 - 6, s0, 0, d.height + 6, -1.5, t + 1.5, frameMat);
      along(full, s1, s1 + 6, 0, d.height + 6, -1.5, t + 1.5, frameMat);
      along(full, s0, s1, d.height, d.height + 6, -1.5, t + 1.5, frameMat);
    }
    openings.sort((p, q) => p.s0 - q.s0);

    // solid parts between openings + parts above/below each opening
    let s = -extA;
    for (const o of openings) {
      if (o.s0 > s) along(full, s, o.s0, 0, H, 0, t, wallMat);
      if (o.bottom > 0) along(full, o.s0, o.s1, 0, o.bottom, 0, t, wallMat);
      if (o.top < H) along(full, o.s0, o.s1, o.top, H, 0, t, wallMat);
      s = o.s1;
    }
    if (len + extB > s) along(full, s, len + extB, 0, H, 0, t, wallMat);

    // cut-away version (low stub), keeping the doorway open
    s = -extA;
    for (const o of openings.filter((o) => o.door)) {
      if (o.s0 > s) along(cut, s, o.s0, 0, 14, 0, t, cutMat);
      s = o.s1;
    }
    if (len + extB > s) along(cut, s, len + extB, 0, 14, 0, t, cutMat);
  });

  // --- door leaves
  for (const d of room.doors) {
    const sw = doorSwing(d, room.outline);
    const dir = { x: (sw.openEnd.x - sw.hinge.x) / sw.radius, y: (sw.openEnd.y - sw.hinge.y) / sw.radius };
    const along = { x: (sw.closedEnd.x - sw.hinge.x) / sw.radius, y: (sw.closedEnd.y - sw.hinge.y) / sw.radius };
    const th = 4;
    const leaf = new THREE.Group();
    const L = sw.radius - 2;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(Math.abs(dir.x) * L + Math.abs(dir.y) * th, d.height - 2, Math.abs(dir.y) * L + Math.abs(dir.x) * th),
      mat('#fbfbfb', 0.5),
    );
    const cx = sw.hinge.x + dir.x * (L / 2 + 1) + along.x * (th / 2 + 1);
    const cz = sw.hinge.y + dir.y * (L / 2 + 1) + along.y * (th / 2 + 1);
    slab.position.set(cx, d.height / 2, cz);
    slab.castShadow = slab.receiveShadow = true;
    leaf.add(slab);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), mat('#9a9a9a', 0.3));
    knob.position.set(cx + dir.x * (L / 2 - 8) + along.x * 4, 105, cz + dir.y * (L / 2 - 8) + along.y * 4);
    leaf.add(knob);
    scene.add(leaf);
  }

  // --- radiators
  for (const f of room.fixtures) {
    const g = new THREE.Group();
    const longX = f.sx >= f.sy;
    const length = longX ? f.sx : f.sy;
    const depth = longX ? f.sy : f.sx;
    const ribMat = mat('#f7f7f7', 0.4);
    for (let s = 2; s < length - 1; s += 5) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(longX ? 3 : depth, f.height, longX ? depth : 3), ribMat);
      rib.position.set(longX ? f.x + s : f.x + f.sx / 2, f.elevation + f.height / 2, longX ? f.y + f.sy / 2 : f.y + s);
      rib.castShadow = rib.receiveShadow = true;
      g.add(rib);
    }
    scene.add(g);
  }

  // --- furniture
  const models = new Map<string, THREE.Group>();
  for (const p of store.placements) {
    const def = catalog.get(p.id);
    if (!def) continue;
    const g = buildModel(def);
    g.userData.id = p.id;
    models.set(p.id, g);
    scene.add(g);
  }

  const selGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.5, 0, -0.5),
    new THREE.Vector3(0.5, 0, -0.5),
    new THREE.Vector3(0.5, 0, 0.5),
    new THREE.Vector3(-0.5, 0, 0.5),
  ]);
  const selection = new THREE.LineLoop(selGeo, new THREE.LineBasicMaterial({ color: '#e0662f', depthTest: false }));
  selection.renderOrder = 10;
  scene.add(selection);

  // --- cameras
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 10000);
  const views: CameraView[] = [
    { name: 'Ecke Tür', dir: new THREE.Vector3(1, 1.15, 1) },
    { name: 'Ecke Fenster unten', dir: new THREE.Vector3(-1, 1.15, 1) },
    { name: 'Ecke Fenster oben', dir: new THREE.Vector3(-1, 1.15, -1) },
    { name: 'Ecke Vorsprung', dir: new THREE.Vector3(1, 1.15, -1) },
    { name: 'Von oben', dir: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, -1) },
    {
      name: 'Augenhöhe Tür',
      eye: new THREE.Vector3(527, 165, 385),
      target: new THREE.Vector3(150, 95, 140),
      fov: 66,
    },
  ];
  let viewIndex = 0;

  function applyView() {
    const v = views[viewIndex];
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    camera.aspect = w / h;
    camera.fov = v.fov ?? 40;
    camera.up.copy(v.up ?? new THREE.Vector3(0, 1, 0));
    if (v.eye && v.target) {
      camera.position.copy(v.eye);
      camera.lookAt(v.target);
    } else if (v.dir) {
      const target = center.clone().setY(v.up ? 0 : 55);
      const vf = THREE.MathUtils.degToRad(camera.fov);
      const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
      let dist: number;
      if (v.up) {
        const hw = (b.maxX - b.minX) / 2 + t + 10;
        const hd = (b.maxY - b.minY) / 2 + t + 10;
        // wall tops are closer to the camera than the floor
        dist = Math.max(hd / Math.tan(vf / 2), hw / Math.tan(hf / 2)) + H;
      } else {
        const R = Math.hypot((b.maxX - b.minX) / 2 + t, (b.maxY - b.minY) / 2 + t, H / 2) * 0.98;
        dist = R / Math.sin(Math.min(vf, hf) / 2);
      }
      camera.position.copy(target).addScaledVector(v.dir.clone().normalize(), dist);
      camera.lookAt(target);
    }
    camera.updateProjectionMatrix();
    // hide walls standing between camera and room
    for (const wg of walls) {
      const side = (camera.position.x - wg.a.x) * wg.n.x + (camera.position.z - wg.a.y) * wg.n.y;
      const cutAway = !v.up && side > 1;
      wg.full.visible = !cutAway;
      wg.cut.visible = cutAway;
    }
    viewBar.querySelectorAll('button').forEach((btn, i) => btn.classList.toggle('active', i === viewIndex));
    render();
  }

  views.forEach((v, i) => {
    const btn = document.createElement('button');
    btn.textContent = v.name;
    btn.addEventListener('click', () => {
      viewIndex = i;
      applyView();
    });
    viewBar.appendChild(btn);
  });

  // --- picking
  const raycaster = new THREE.Raycaster();
  let downAt: { x: number; y: number } | null = null;
  renderer.domElement.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY }));
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
    const rect = renderer.domElement.getBoundingClientRect();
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
      const g = models.get(p.id);
      if (!g) continue;
      g.visible = !p.hidden;
      g.position.set(p.x, 0, p.y);
      g.rotation.y = (-p.rot * Math.PI) / 2;
    }
    const sel = store.selected ? store.get(store.selected) : null;
    if (sel && !sel.hidden) {
      const [sx, sy] = footprintSize(catalog.get(sel.id)!, sel.rot);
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
}
