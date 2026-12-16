import * as THREE from 'three';
import { getMaterials } from '../materials.js';

// Three robot types built from primitives. Each builder returns
// { root, body, animate(t, speed, state, dt), muzzle: Object3D, eyeMat, coreMat? }.

function mesh(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  return m;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);

// Each robot gets its own eye material so it can glow brighter when alerted or arming
function eye(M) {
  return M.eyeRed.clone();
}

export function buildScuttler() {
  const M = getMaterials();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const eyeMat = eye(M);

  // Squat hexagonal chassis with a payload drum
  body.add(mesh(C(0.42, 0.48, 0.26, 6), M.robotPlate, 0, 0.5, 0));
  body.add(mesh(C(0.3, 0.34, 0.24, 8), M.hazard, 0, 0.72, -0.05));
  body.add(mesh(B(0.3, 0.1, 0.16), M.robotDark, 0, 0.5, 0.4));
  body.add(mesh(B(0.08, 0.06, 0.05), eyeMat, -0.08, 0.52, 0.49));
  body.add(mesh(B(0.08, 0.06, 0.05), eyeMat, 0.08, 0.52, 0.49));
  body.add(mesh(C(0.02, 0.02, 0.4, 4), M.metalDark, 0.18, 0.92, -0.1, 0.3));

  const legs = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const hip = new THREE.Group();
    hip.position.set(Math.sin(a) * 0.38, 0.5, Math.cos(a) * 0.38);
    hip.rotation.y = a;
    const upper = mesh(B(0.06, 0.06, 0.42), M.robotDark, 0, 0.1, 0.2, -0.5);
    const lower = mesh(B(0.05, 0.5, 0.05), M.metalDark, 0, -0.1, 0.4, 0.2);
    hip.add(upper, lower);
    body.add(hip);
    legs.push({ hip, phase: i % 2 ? 0 : Math.PI });
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.6, 0.5);
  body.add(muzzle);

  return {
    root, body, muzzle, eyeMat,
    animate(t, speed, state) {
      const k = Math.min(1, speed / 4);
      for (const l of legs) {
        l.hip.rotation.x = Math.sin(t * 22 + l.phase) * 0.35 * k;
        l.hip.position.y = 0.5 + Math.max(0, Math.sin(t * 22 + l.phase)) * 0.06 * k;
      }
      body.position.y = Math.sin(t * 44) * 0.02 * k;
      if (state === 'arming') body.position.y = Math.sin(t * 60) * 0.04;
    },
  };
}

export function buildSentinel() {
  const M = getMaterials();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const eyeMat = eye(M);

  // Reverse-jointed legs
  const legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.22, 1.05, 0);
    const thigh = mesh(B(0.14, 0.5, 0.16), M.robotDark, 0, -0.22, 0.08, 0.35);
    const shin = mesh(B(0.12, 0.55, 0.12), M.metalDark, 0, -0.65, -0.02, -0.25);
    const foot = mesh(B(0.2, 0.08, 0.34), M.robotDark, 0, -0.98, 0.05);
    hip.add(thigh, shin, foot);
    body.add(hip);
    legs.push(hip);
  }
  // Torso: armoured chest, exposed pipes, rusted plates
  const torso = new THREE.Group();
  torso.position.y = 1.05;
  body.add(torso);
  torso.add(mesh(B(0.62, 0.55, 0.42), M.robotPlate, 0, 0.35, 0));
  torso.add(mesh(B(0.5, 0.3, 0.36), M.robotRust, 0, 0.05, -0.02));
  torso.add(mesh(B(0.4, 0.3, 0.2), M.robotDark, 0, 0.35, -0.3)); // power pack
  torso.add(mesh(C(0.04, 0.04, 0.5, 6), M.rust, 0.15, 0.4, -0.42, 0, 0, Math.PI / 2));
  // Head: angular sensor block with a slit visor
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0.04);
  torso.add(head);
  head.add(mesh(B(0.32, 0.2, 0.3), M.robotDark, 0, 0.06, 0));
  head.add(mesh(B(0.26, 0.05, 0.04), eyeMat, 0, 0.08, 0.16));
  head.add(mesh(C(0.01, 0.01, 0.3, 4), M.metalDark, -0.12, 0.3, -0.08));
  // Arms: left braces, right is a rifle
  const armL = mesh(B(0.12, 0.45, 0.12), M.robotDark, -0.4, 0.3, 0.12, -1.1);
  const gunArm = new THREE.Group();
  gunArm.position.set(0.4, 0.45, 0.05);
  torso.add(armL, gunArm);
  gunArm.add(mesh(B(0.14, 0.14, 0.4), M.robotDark, 0, 0, 0.15));
  gunArm.add(mesh(B(0.12, 0.16, 0.5), M.metalDark, 0, -0.04, 0.5));
  gunArm.add(mesh(C(0.03, 0.03, 0.35, 6), M.metal, 0, 0, 0.9, Math.PI / 2));
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 1.08);
  gunArm.add(muzzle);

  return {
    root, body, muzzle, eyeMat,
    animate(t, speed, state) {
      const k = Math.min(1, speed / 3);
      legs[0].rotation.x = Math.sin(t * 8) * 0.5 * k;
      legs[1].rotation.x = -Math.sin(t * 8) * 0.5 * k;
      torso.position.y = 1.05 + Math.abs(Math.sin(t * 8)) * 0.05 * k;
      head.rotation.y = state === 'idle' || state === 'search' ? Math.sin(t * 0.9) * 0.7 : 0;
      gunArm.rotation.x = state === 'attack' ? 0 : 0.5;
    },
  };
}

export function buildWarden() {
  const M = getMaterials();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const eyeMat = eye(M);
  const coreMat = M.coreGlow.clone();

  // Tracked base
  const treads = [];
  for (const side of [-1, 1]) {
    const tread = new THREE.Group();
    tread.position.set(side * 0.85, 0.45, 0);
    tread.add(mesh(B(0.5, 0.8, 2.6), M.rubber, 0, 0, 0));
    for (let i = -1; i <= 1; i++) tread.add(mesh(C(0.32, 0.32, 0.54, 10), M.metalDark, 0, 0, i * 0.85, 0, 0, Math.PI / 2));
    tread.add(mesh(B(0.56, 0.12, 2.4), M.robotPlate, 0, 0.45, 0)); // mudguard
    body.add(tread);
    treads.push(tread);
  }
  body.add(mesh(B(1.3, 0.6, 2.2), M.robotDark, 0, 0.75, 0));
  // Turret
  const turret = new THREE.Group();
  turret.position.y = 1.1;
  body.add(turret);
  turret.add(mesh(B(1.5, 0.7, 1.5), M.robotPlate, 0, 0.35, 0));
  turret.add(mesh(B(1.6, 0.25, 0.4), M.hazard, 0, 0.55, 0.62)); // front armour lip
  turret.add(mesh(B(1.1, 0.4, 0.5), M.robotRust, 0, 0.85, -0.2));
  // Exposed reactor core on the back: the weak spot
  turret.add(mesh(B(0.7, 0.5, 0.25), M.robotDark, 0, 0.45, -0.85));
  const core = mesh(C(0.2, 0.2, 0.18, 12), coreMat, 0, 0.45, -0.98, Math.PI / 2);
  turret.add(core);
  // Sensor cluster
  turret.add(mesh(B(0.5, 0.18, 0.2), M.robotDark, 0.4, 0.95, 0.5));
  turret.add(mesh(B(0.36, 0.06, 0.04), eyeMat, 0.4, 0.97, 0.61));
  // Cannon
  const barrel = new THREE.Group();
  barrel.position.set(-0.25, 0.5, 0.75);
  turret.add(barrel);
  barrel.add(mesh(C(0.13, 0.16, 1.5, 10), M.metalDark, 0, 0, 0.65, Math.PI / 2));
  barrel.add(mesh(C(0.18, 0.18, 0.25, 10), M.rust, 0, 0, 1.35, Math.PI / 2));
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 1.55);
  barrel.add(muzzle);

  return {
    root, body, muzzle, eyeMat, coreMat, turret, barrel,
    animate(t, speed, state, dt) {
      const k = Math.min(1, speed / 2);
      body.position.y = Math.sin(t * 18) * 0.015 * k;
      barrel.position.z = 0.75;
      if (state === 'charging') barrel.position.z = 0.75 - Math.sin(t * 40) * 0.02;
      coreMat.emissiveIntensity = 2.2 + Math.sin(t * 4) * 0.8;
    },
  };
}
