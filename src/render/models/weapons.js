import * as THREE from 'three';
import { getMaterials } from '../materials.js';

// Weapon models built from primitives. Forward is +Z. Each returns
// { group, muzzle: Vector3 (local) }.

function add(group, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  group.add(m);
  return m;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (r, h, s = 8) => new THREE.CylinderGeometry(r, r, h, s);
const HALF_PI = Math.PI / 2;

export function buildWeaponModel(id) {
  const M = getMaterials();
  const g = new THREE.Group();
  let muzzle;
  switch (id) {
    case 'pistol': {
      // Scrap Pistol: blocky frame, taped grip, mismatched barrel
      add(g, B(0.08, 0.1, 0.3), M.metalDark, 0, 0.02, 0.08);
      add(g, C(0.025, 0.22), M.rust, 0, 0.04, 0.3, HALF_PI);
      add(g, B(0.07, 0.16, 0.08), M.rubber, 0, -0.08, -0.02, -0.3);
      add(g, B(0.075, 0.04, 0.09), M.tarp, 0, -0.06, -0.01, -0.3);
      add(g, B(0.03, 0.03, 0.04), M.sodium, 0, 0.09, 0.0);
      muzzle = new THREE.Vector3(0, 0.04, 0.42);
      break;
    }
    case 'shotgun': {
      // Breacher: twin heavy barrels, pump, wooden stock
      add(g, C(0.035, 0.7), M.metalDark, -0.035, 0.03, 0.42, HALF_PI);
      add(g, C(0.035, 0.7), M.metalDark, 0.035, 0.03, 0.42, HALF_PI);
      add(g, B(0.12, 0.12, 0.3), M.rust, 0, 0.0, 0.05);
      add(g, B(0.11, 0.08, 0.22), M.wood, 0, -0.05, 0.4);
      add(g, B(0.08, 0.14, 0.34), M.wood, 0, -0.05, -0.25, 0.1);
      add(g, B(0.13, 0.03, 0.06), M.hazard, 0, 0.08, 0.7);
      muzzle = new THREE.Vector3(0, 0.03, 0.8);
      break;
    }
    case 'carbine': {
      // Rail Carbine: long receiver, coil rings, magazine, scope
      add(g, B(0.09, 0.12, 0.55), M.metalDark, 0, 0.02, 0.15);
      add(g, C(0.022, 0.45), M.metal, 0, 0.03, 0.62, HALF_PI);
      for (let i = 0; i < 4; i++) add(g, C(0.045, 0.03, 10), M.rust, 0, 0.03, 0.46 + i * 0.09, HALF_PI);
      add(g, B(0.06, 0.2, 0.08), M.metalDark, 0, -0.12, 0.15, 0.25);
      add(g, B(0.07, 0.12, 0.24), M.rubber, 0, -0.02, -0.22);
      add(g, C(0.03, 0.18), M.metalDark, 0, 0.13, 0.12, HALF_PI);
      add(g, B(0.02, 0.02, 0.02), M.coreGlow, 0, 0.13, 0.22);
      muzzle = new THREE.Vector3(0, 0.03, 0.86);
      break;
    }
  }
  return { group: g, muzzle };
}
