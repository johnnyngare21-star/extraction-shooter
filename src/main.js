import RAPIER from '@dimforge/rapier3d-compat';
import { createRenderer, createStage } from './render/scene.js';
import { createLoop } from './core/loop.js';
import { createInput } from './core/input.js';
import { createRaid } from './game/raid.js';
import outskirts from './world/maps/outskirts.js';

const canvas = document.getElementById('game');

async function boot() {
  await RAPIER.init();
  const renderer = createRenderer(canvas);
  const stage = createStage(renderer);
  const input = createInput(canvas);

  const raid = createRaid({
    stage,
    input,
    mapDef: outskirts,
    hudRoot: document.getElementById('hud'),
    loadout: { weapons: ['pistol', 'shotgun', 'carbine'], ammo: { shells: 24, cells: 90 }, items: ['medkit'] },
  });
  window.__raid = raid; // debug handle

  const loop = createLoop({
    update(dt) {
      raid.update(dt);
    },
    render(alpha, dt) {
      raid.render(alpha, dt);
      renderer.render(stage.scene, stage.camera);
    },
  });
  loop.start();
}

boot();
