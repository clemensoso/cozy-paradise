import * as THREE from 'three';
import { buildModel } from './models';
import type { FurnitureDef } from './types';

// Small product shots of the furniture models for the catalogue cards.
// All pieces are rendered once with one offscreen renderer, then the context is released.

const W = 320;
const H = 240;

export function renderThumbnails(defs: FurnitureDef[]): Map<string, string> {
  const out = new Map<string, string>();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9ad9c', 1.5));
  const sun = new THREE.DirectionalLight('#fff4e6', 2.2);
  sun.position.set(200, 400, 300);
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#e8eefc', 0.6);
  fill.position.set(-300, 150, -100);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(26, W / H, 1, 5000);
  const box = new THREE.Box3();
  const sphere = new THREE.Sphere();

  for (const f of defs) {
    const model = buildModel(f);
    scene.add(model);
    box.setFromObject(model);
    box.getBoundingSphere(sphere);
    // rugs from higher up so the pattern reads, everything else as a three-quarter view
    const dir = f.kind === 'rug' ? new THREE.Vector3(0.55, 1.5, 1) : new THREE.Vector3(0.75, 0.55, 1);
    dir.normalize();
    const fitH = sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = fitH * (f.kind === 'rug' ? 0.82 : 0.9);
    camera.position.copy(sphere.center).addScaledVector(dir, dist);
    camera.lookAt(sphere.center);
    renderer.render(scene, camera);
    out.set(f.id, renderer.domElement.toDataURL('image/png'));
    scene.remove(model);
  }

  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
