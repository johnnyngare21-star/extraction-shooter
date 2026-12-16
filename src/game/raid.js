import { createPhysics } from '../core/physics.js';
import { createEvents } from '../core/events.js';
import { generateMap } from '../world/mapgen.js';
import { updateCutaway } from '../world/buildings.js';
import { createLightPool } from '../render/lights.js';
import { createFx } from '../render/fx.js';
import { createPlayer } from './player.js';
import { createArsenal } from './weapons.js';
import { createNavigation } from './navigation.js';
import { createEnemyManager } from './enemies.js';
import { createLoot, createBackpack } from './loot.js';
import { createHud } from '../ui/hud.js';
import { createExtraction } from './extraction.js';

// One raid: owns the physics world, the generated map and every live entity.
// Created fresh for each deployment and disposed afterwards.

const MEDKIT_TIME = 1.4;
const MEDKIT_HEAL = 55;

export function createRaid({ stage, input, mapDef, loadout, hudRoot, onEnd, audio }) {
  const physics = createPhysics();
  const events = createEvents();
  stage.setAtmosphere(mapDef.atmosphere);
  const map = generateMap(mapDef, physics, stage.scene);
  const lights = createLightPool(stage.scene, 6);
  lights.setSources(map.lightSources);
  const fx = createFx(stage.scene);

  const ctx = { stage, physics, input, events, map, fx, time: 0 };

  const spawn = map.playerSpawns[map.rng.int(0, map.playerSpawns.length - 1)];
  const player = createPlayer(ctx, spawn.x, spawn.z);
  player.ammo = { shells: 0, cells: 0, ...loadout.ammo };
  player.armour = loadout.armour ?? 0;
  ctx.player = player;
  ctx.backpack = createBackpack(loadout.items ?? []);
  const arsenal = createArsenal(ctx, player, loadout.weapons);
  ctx.arsenal = arsenal;

  // Loot first: its containers become navigation obstacles
  const loot = createLoot(ctx);
  ctx.loot = loot;
  const nav = createNavigation(map);
  const enemies = createEnemyManager(ctx, nav);
  enemies.spawnAll(spawn, mapDef.enemies);
  ctx.enemies = enemies;
  ctx.nav = nav;

  const hud = createHud(hudRoot);
  events.on('toast', (t) => hud.toast(t));

  const stats = { kills: 0, searched: 0, shots: 0 };
  events.on('enemyKilled', (_e, selfDestructed) => {
    if (!selfDestructed) stats.kills++;
  });
  events.on('searched', () => stats.searched++);
  events.on('shot', () => stats.shots++);

  const extraction = createExtraction(ctx, spawn);
  ctx.extraction = extraction;
  const unbindAudio = audio ? audio.bindRaid(events, ctx) : () => {};

  let medkitT = 0;
  let showInventory = false;
  let ended = false;
  let endT = null; // delay after death so the player sees it happen

  function finish(extracted, reason) {
    if (ended) return;
    ended = true;
    onEnd?.({
      extracted,
      reason,
      items: [...ctx.backpack.items],
      value: ctx.backpack.value(),
      ammo: { ...player.ammo },
      armour: player.armour,
      kills: stats.kills,
      searched: stats.searched,
      time: ctx.time,
    });
  }

  events.on('extracted', () => {
    hud.toast('Extraction complete');
    player.invulnerable = true;
    endT = 1.2;
    raid.pendingResult = [true, 'extracted'];
  });
  events.on('playerDied', () => {
    endT = 2.5;
    raid.pendingResult = [false, 'killed'];
  });
  setTimeout(() => {
    const d = Math.round(Math.hypot(extraction.active.x - spawn.x, extraction.active.z - spawn.z));
    hud.toast(`Exfil flare at ${extraction.active.name}, ${d} m`);
  }, 600);

  // Step once so the query pipeline knows about every static collider
  physics.step();
  stage.follow(player.pos, null, 0, true);
  input.clearPresses();

  const raid = {
    ctx,
    events,
    map,
    player,
    stats,
    timeLimit: mapDef.timeLimit ?? 900,
    get raidTime() {
      return raid.timeLimit - ctx.time;
    },
    pendingResult: null,
    abandon() {
      finish(false, 'abandon');
    },
    update(dt) {
      if (ended) return;
      ctx.time += dt;
      if (endT !== null) {
        endT -= dt;
        if (endT <= 0) return finish(...raid.pendingResult);
      } else if (raid.raidTime <= 0) {
        player.alive = false;
        return finish(false, 'time');
      }
      input.updateAim(stage.camera);
      showInventory = input.isDown('Tab');
      if (input.consume('F3')) hud.toggleFps();

      // Medkit: short channel, can't shoot while patching up
      if (medkitT > 0) {
        medkitT -= dt;
        if (medkitT <= 0) {
          player.heal(MEDKIT_HEAL);
          events.emit('healed');
        }
      } else if (input.consume('KeyQ') && player.alive) {
        if (player.hp >= player.maxHp) hud.toast('Already in good shape');
        else if (ctx.backpack.take('medkit')) {
          medkitT = MEDKIT_TIME;
          events.emit('medkit');
        } else hud.toast('No medkits');
      }
      ctx.blockFire = medkitT > 0;

      player.update(dt, input);
      arsenal.update(dt, input);
      loot.update(dt, input);
      if (endT === null) extraction.update(dt);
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
      stage.follow(p, player.alive ? input.aim : null, dt);
      lights.update(p.x, p.z, dt);
      fx.update(dt);
      if (audio) {
        audio.setListener(p.x, p.z);
        audio.update(dt, player);
      }
      hud.update(
        { player, arsenal, backpack: ctx.backpack, loot, extraction: ctx.extraction, raidTime: raid.raidTime, medkitT, showInventory },
        dt,
        stage.camera,
      );
    },
    dispose() {
      unbindAudio();
      events.clear();
      hud.destroy();
      extraction.dispose();
      loot.dispose();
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
