import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createRenderer, createStage } from './render/scene.js';
import { createLoop } from './core/loop.js';
import { createPhysics } from './core/physics.js';
import { createInput } from './core/input.js';
import { createEvents } from './core/events.js';
import { createPlayer } from './game/player.js';
import { getMaterials } from './render/materials.js';

const canvas = document.getElementById('game');

async function boot() {
  await RAPIER.init();
  const renderer = createRenderer(canvas);
  const stage = createStage(renderer);
  stage.setAtmosphere();
  const input = createInput(canvas);
  const physics = createPhysics();
  const events = createEvents();
  const M = getMaterials();
  const ctx = { stage, physics, input, events };

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), M.asphalt);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  stage.scene.add(ground);
  physics.addBox(0, -0.5, 0, 30, 0.5, 30);

  // Test arena crates
  for (let i = 0; i < 8; i++) {
    const x = Math.cos(i) * 8, z = Math.sin(i * 1.7) * 8;
    const crate = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 2), M.rust);
    crate.position.set(x, 0.7, z);
    crate.castShadow = crate.receiveShadow = true;
    stage.scene.add(crate);
    physics.addBox(x, 0.7, z, 1, 0.7, 1);
  }
  const lamp = new THREE.PointLight(0xffae42, 60, 22, 1.6);
  lamp.position.set(0, 6, 0);
  lamp.castShadow = true;
  stage.scene.add(lamp);

  const player = createPlayer(ctx, 0, 3);
  stage.follow(player.pos, null, 0, true);

  const loop = createLoop({
    update(dt) {
      input.updateAim(stage.camera);
      player.update(dt, input);
      physics.step();
      player.sync();
    },
    render(alpha, dt) {
      player.render(alpha);
      stage.follow(player.model.root.position, input.aim, dt);
      renderer.render(stage.scene, stage.camera);
    },
  });
  loop.start();
}

boot();
