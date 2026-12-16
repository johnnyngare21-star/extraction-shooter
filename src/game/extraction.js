import * as THREE from 'three';
import { getMaterials } from '../render/materials.js';

// Extraction: one active exfil point per raid, chosen far from the drop.
// Stand inside the zone for the countdown to extract; leaving resets it.
// Starting the countdown fires a flare that draws nearby robots.

const RADIUS = 4;
const COUNTDOWN = 8;

export function createExtraction(ctx, spawn) {
  const { map, stage, fx, events } = ctx;
  const M = getMaterials();

  // Pick the exfil farthest from the drop point (with a little randomness)
  const options = map.extractions
    .map((e) => ({ ...e, d: Math.hypot(e.x - spawn.x, e.z - spawn.z) + map.rng.range(0, 30) }))
    .sort((a, b) => b.d - a.d);
  const active = options[0];

  // Beacon: hazard pad, mast, rotating amber lamp, ground ring
  const group = new THREE.Group();
  group.position.set(active.x, 0, active.z);
  stage.scene.add(group);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, 0.05, 32), M.hazard);
  pad.position.y = 0.03;
  pad.receiveShadow = true;
  group.add(pad);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS - 0.4, RADIUS - 0.4, 0.06, 32), M.concreteDark);
  inner.position.y = 0.035;
  inner.receiveShadow = true;
  group.add(inner);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, 2.5, 40, 1, true), ringMat);
  ring.position.y = 1.25;
  group.add(ring);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.5, 8), M.metalDark);
  mast.position.set(RADIUS - 0.6, 2.25, 0);
  mast.castShadow = true;
  group.add(mast);
  const lampHead = new THREE.Group();
  lampHead.position.set(RADIUS - 0.6, 4.6, 0);
  group.add(lampHead);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.25), M.beacon);
  lamp.position.x = 0.2;
  lampHead.add(lamp);
  lampHead.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 10), M.metalDark));

  // The beacon is a strong light source in the shared pool
  const lightSrc = { x: active.x + RADIUS - 0.6, y: 4.2, z: active.z, colour: 0xffb050, intensity: 70, range: 16, flicker: false, phase: 0 };
  map.lightSources.push(lightSrc);

  const state = {
    active,
    countdown: null,
    done: false,
    flareFired: false,
    update(dt) {
      if (state.done) return;
      const t = ctx.time;
      lampHead.rotation.y += dt * 3;
      ringMat.opacity = 0.18 + Math.sin(t * 3) * 0.08 + (state.countdown != null ? 0.25 : 0);
      if (Math.random() < 0.3) fx.damageSmoke(active.x + RADIUS - 0.6, 4.8, active.z, false);

      const p = ctx.player;
      if (!p.alive) return;
      const inside = Math.hypot(p.pos.x - active.x, p.pos.z - active.z) < RADIUS;
      if (inside) {
        if (state.countdown == null) {
          state.countdown = COUNTDOWN;
          events.emit('extractStart');
          if (!state.flareFired) {
            // The flare carries: robots within earshot come looking
            state.flareFired = true;
            p.noise = Math.max(p.noise, 30);
            fx.flash(active.x, 3, active.z, 40, 20, 0.6, 0xff9040);
            events.emit('toast', 'Flare up — hold the zone!');
          }
        }
        state.countdown -= dt;
        if (state.countdown <= 0) {
          state.countdown = 0;
          state.done = true;
          events.emit('extracted');
        }
      } else if (state.countdown != null) {
        state.countdown = null;
        events.emit('extractCancel');
      }
    },
    dispose() {
      stage.scene.remove(group);
      ringMat.dispose();
    },
  };
  return state;
}
