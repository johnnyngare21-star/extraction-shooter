import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createRenderer, createStage } from './render/scene.js';
import { createLoop } from './core/loop.js';

const canvas = document.getElementById('game');

async function boot() {
  await RAPIER.init();
  const renderer = createRenderer(canvas);
  const stage = createStage(renderer);
  stage.setAtmosphere();

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: 0x2a2520, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  stage.scene.add(ground);

  const lamp = new THREE.PointLight(0xffae42, 40, 18, 1.6);
  lamp.position.set(0, 5, 0);
  stage.scene.add(lamp);

  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x6a3a20 }));
  box.position.y = 0.5;
  box.castShadow = true;
  stage.scene.add(box);

  const loop = createLoop({
    update(dt) {
      box.rotation.y += dt;
    },
    render(_alpha, dt) {
      stage.follow(box.position, null, dt);
      renderer.render(stage.scene, stage.camera);
    },
  });
  loop.start();
}

boot();
