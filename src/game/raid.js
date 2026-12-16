import { createPhysics } from '../core/physics.js';
import { createEvents } from '../core/events.js';
import { generateMap } from '../world/mapgen.js';
import { updateCutaway } from '../world/buildings.js';
import { createLightPool } from '../render/lights.js';
import { createPlayer } from './player.js';
import { createFx } from '../render/fx.js';
import { createArsenal } from './weapons.js';
import { createNavigation } from './navigation.js';
import { createEnemyManager } from './enemies.js';

// One raid: owns the physics world, the generated map and every live entity.
// Created fresh for each deployment and disposed afterwards.

export function createRaid({ stage, input, mapDef, loadout = { weapons: ['pistol'], ammo: {} } }) {
  const physics = createPhysics();
  const events = createEvents();
  stage.setAtmosphere(mapDef.atmosphere);
  const map = generateMap(mapDef, physics, stage.scene);
  const lights = createLightPool(stage.scene, 10);
  lights.setSources(map.lightSources);
  const fx = createFx(stage.scene);

  const ctx = { stage, physics, input, events, map, fx, time: 0 };

  const spawn = map.playerSpawns[map.rng.int(0, map.playerSpawns.length - 1)];
  const player = createPlayer(ctx, spawn.x, spawn.z);
  player.ammo = { shells: 0, cells: 0, ...loadout.ammo };
  ctx.player = player;
  const arsenal = createArsenal(ctx, player, loadout.weapons);
  ctx.arsenal = arsenal;

  const nav = createNavigation(map);
  const enemies = createEnemyManager(ctx, nav);
  enemies.spawnAll(spawn, mapDef.enemies);
  ctx.enemies = enemies;
  ctx.nav = nav;

  // Step once so the query pipeline knows about every static collider
  physics.step();
  stage.follow(player.pos, null, 0, true);

  const raid = {
    ctx,
    events,
    map,
    player,
    update(dt) {
      ctx.time += dt;
      input.updateAim(stage.camera);
      player.update(dt, input);
      arsenal.update(dt, input);
      enemies.update(dt);
      physics.step();
      player.sync();
      enemies.sync();
    },
    render(alpha, dt) {
      player.render(alpha, ctx.time);
      enemies.render(alpha, dt);
      const p = player.model.root.position;
      updateCutaway(map.buildings, p.x, p.z, dt);
      stage.follow(p, input.aim, dt);
      lights.update(p.x, p.z, dt);
      fx.update(dt);
    },
    dispose() {
      events.clear();
      arsenal.dispose();
      enemies.dispose();
      fx.dispose();
      player.dispose();
      lights.dispose();
      map.dispose();
      physics.dispose();
    },
  };
  return raid;
}
