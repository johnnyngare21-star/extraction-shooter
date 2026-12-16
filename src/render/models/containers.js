import * as THREE from 'three';
import { getMaterials } from '../materials.js';

// Searchable containers. Each returns { group, open(t) } where open animates the lid/door
// and `light` is the small amber indicator shown until searched.

function m(geo, mat, x, y, z) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

export function buildContainer(kind) {
  const M = getMaterials();
  const group = new THREE.Group();
  let lid;
  let indicator;
  const lightMat = M.lootGlow.clone();

  if (kind === 'crate') {
    group.add(m(new THREE.BoxGeometry(1.1, 0.6, 0.7), M.wood, 0, 0.3, 0));
    group.add(m(new THREE.BoxGeometry(1.14, 0.08, 0.74), M.metalDark, 0, 0.12, 0));
    group.add(m(new THREE.BoxGeometry(0.12, 0.62, 0.72), M.metalDark, -0.4, 0.3, 0));
    group.add(m(new THREE.BoxGeometry(0.12, 0.62, 0.72), M.metalDark, 0.4, 0.3, 0));
    lid = new THREE.Group();
    lid.position.set(0, 0.6, -0.35);
    lid.add(m(new THREE.BoxGeometry(1.1, 0.06, 0.7), M.wood, 0, 0.03, 0.35));
    group.add(lid);
    indicator = m(new THREE.BoxGeometry(0.16, 0.05, 0.02), lightMat, 0, 0.45, 0.36);
  } else if (kind === 'locker') {
    group.add(m(new THREE.BoxGeometry(0.9, 1.9, 0.55), M.metal, 0, 0.95, 0));
    group.add(m(new THREE.BoxGeometry(0.02, 1.8, 0.5), M.metalDark, 0, 0.95, 0.03));
    lid = new THREE.Group(); // door, hinged on the left
    lid.position.set(-0.44, 0.95, 0.28);
    lid.add(m(new THREE.BoxGeometry(0.86, 1.8, 0.04), M.rust, 0.43, 0, 0.02));
    for (let i = 0; i < 4; i++) lid.add(m(new THREE.BoxGeometry(0.5, 0.03, 0.02), M.metalDark, 0.43, 0.7 - i * 0.06, 0.05));
    group.add(lid);
    indicator = m(new THREE.BoxGeometry(0.06, 0.12, 0.02), lightMat, 0.3, 1.3, 0.32);
  } else {
    // Safe: squat, heavy, with a dial
    group.add(m(new THREE.BoxGeometry(0.9, 0.9, 0.8), M.metalDark, 0, 0.45, 0));
    group.add(m(new THREE.BoxGeometry(0.94, 0.1, 0.84), M.hazard, 0, 0.05, 0));
    lid = new THREE.Group();
    lid.position.set(-0.42, 0.47, 0.41);
    lid.add(m(new THREE.BoxGeometry(0.8, 0.76, 0.06), M.metal, 0.42, 0, 0.03));
    const dial = m(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), M.rust, 0.42, 0.1, 0.08);
    dial.rotation.x = Math.PI / 2;
    lid.add(dial);
    group.add(lid);
    indicator = m(new THREE.BoxGeometry(0.1, 0.04, 0.02), lightMat, 0.25, 0.8, 0.42);
  }
  group.add(indicator);

  return {
    group,
    indicator,
    lightMat,
    open(t) {
      // t: 0..1
      if (kind === 'crate') lid.rotation.x = -t * 1.9;
      else lid.rotation.y = -t * 1.8;
      lightMat.emissiveIntensity = (1 - t) * 1.6;
    },
  };
}

// Ground pickup: a small bundle wrapped in tarp with a faint glow
export function buildPickup(rare = false) {
  const M = getMaterials();
  const g = new THREE.Group();
  g.add(m(new THREE.BoxGeometry(0.38, 0.22, 0.3), rare ? M.metal : M.tarp, 0, 0.11, 0));
  g.add(m(new THREE.BoxGeometry(0.4, 0.04, 0.06), M.rubber, 0, 0.2, 0));
  const glow = m(new THREE.BoxGeometry(0.08, 0.05, 0.08), rare ? M.coreGlow : M.lootGlow, 0, 0.26, 0);
  g.add(glow);
  return g;
}
