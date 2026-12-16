import * as THREE from 'three';
import { getMaterials } from '../materials.js';

// Scavenger in a gas mask, plate carrier and patched coat. Built from primitives.
// Returns { root, parts } where parts holds pivots for simple procedural animation.

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

export function buildPlayer() {
  const M = getMaterials();
  const root = new THREE.Group();
  const body = new THREE.Group(); // rotates to face aim
  root.add(body);

  // Legs on hip pivots so they can swing
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(-0.17, 0.85, 0);
  legR.position.set(0.17, 0.85, 0);
  for (const leg of [legL, legR]) {
    leg.add(box(0.2, 0.45, 0.22, M.clothDark, 0, -0.22, 0));
    leg.add(box(0.19, 0.4, 0.2, M.clothDark, 0, -0.6, 0));
    leg.add(box(0.22, 0.14, 0.32, M.rubber, 0, -0.8, 0.05)); // boot
    leg.add(box(0.21, 0.12, 0.08, M.metalDark, 0, -0.45, 0.12)); // knee pad
    body.add(leg);
  }

  // Torso: coat, plate carrier, pouches
  const torso = new THREE.Group();
  torso.position.y = 0.85;
  body.add(torso);
  torso.add(box(0.56, 0.62, 0.32, M.cloth, 0, 0.32, 0));
  torso.add(box(0.6, 0.22, 0.34, M.cloth, 0, 0.02, 0)); // coat skirt
  torso.add(box(0.5, 0.42, 0.38, M.metalDark, 0, 0.38, 0.01)); // plate carrier
  torso.add(box(0.12, 0.12, 0.08, M.clothDark, -0.15, 0.26, 0.22));
  torso.add(box(0.12, 0.12, 0.08, M.clothDark, 0, 0.26, 0.22));
  torso.add(box(0.12, 0.12, 0.08, M.clothDark, 0.15, 0.26, 0.22));
  // Backpack with bedroll
  torso.add(box(0.44, 0.5, 0.24, M.tarp, 0, 0.36, -0.29));
  const roll = cyl(0.1, 0.1, 0.5, M.clothDark, 0, 0.66, -0.3);
  roll.rotation.z = Math.PI / 2;
  torso.add(roll);
  // Small amber lamp on the shoulder strap: the only light the player carries
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.05), M.sodium);
  lamp.position.set(0.18, 0.55, 0.21);
  torso.add(lamp);

  // Head: hood, helmet, gas mask with filter
  const head = new THREE.Group();
  head.position.set(0, 0.68, 0.02);
  torso.add(head);
  head.add(box(0.28, 0.3, 0.28, M.skin, 0, 0.15, 0));
  head.add(box(0.34, 0.2, 0.34, M.clothDark, 0, 0.04, -0.02)); // hood collar
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.metal);
  helmet.position.y = 0.24;
  helmet.scale.set(1.05, 0.9, 1.1);
  helmet.castShadow = true;
  head.add(helmet);
  head.add(box(0.24, 0.14, 0.08, M.rubber, 0, 0.12, 0.15)); // mask
  const filter = cyl(0.06, 0.07, 0.1, M.metalDark, 0, 0.08, 0.22, 8);
  filter.rotation.x = Math.PI / 2;
  head.add(filter);
  // Goggle lenses pick up a faint warm reflection
  head.add(box(0.07, 0.05, 0.02, M.glass, -0.06, 0.2, 0.15));
  head.add(box(0.07, 0.05, 0.02, M.glass, 0.06, 0.2, 0.15));

  // Arms reach forward to hold the weapon
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  armL.position.set(-0.32, 0.56, 0);
  armR.position.set(0.32, 0.56, 0);
  torso.add(armL, armR);
  for (const [arm, side] of [[armL, -1], [armR, 1]]) {
    const upper = box(0.15, 0.15, 0.36, M.cloth, 0, -0.06, 0.16);
    const fore = box(0.13, 0.13, 0.32, M.cloth, -side * 0.08, -0.1, 0.46);
    const glove = box(0.12, 0.12, 0.12, M.rubber, -side * 0.12, -0.1, 0.64);
    arm.add(upper, fore, glove);
  }

  // Weapon mount roughly between the hands
  const gunMount = new THREE.Group();
  gunMount.position.set(0.05, 0.46, 0.55);
  torso.add(gunMount);

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });

  return { root, parts: { body, legL, legR, torso, head, armL, armR, gunMount } };
}

// Simple walk cycle and recoil
export function animatePlayer(parts, t, speed, recoil) {
  const swing = Math.sin(t * 10) * Math.min(1, speed / 5) * 0.6;
  parts.legL.rotation.x = swing;
  parts.legR.rotation.x = -swing;
  parts.torso.position.y = 0.85 + Math.abs(Math.sin(t * 10)) * 0.04 * Math.min(1, speed / 5);
  parts.torso.rotation.x = -recoil * 0.15;
  parts.gunMount.position.z = 0.55 - recoil * 0.12;
}
