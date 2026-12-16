import RAPIER from '@dimforge/rapier3d-compat';
import { createRenderer, createStage, createResolutionScaler } from './render/scene.js';
import { createLoop } from './core/loop.js';
import { createInput } from './core/input.js';
import { createPhysics } from './core/physics.js';
import { createRaid } from './game/raid.js';
import { generateMap } from './world/mapgen.js';
import { createLightPool } from './render/lights.js';
import { updateCutaway } from './world/buildings.js';
import { loadSave, resetSave, stash } from './game/stash.js';
import { showTitle, showHideout, showPause, showResult, showLoading, clearMenus } from './ui/menus.js';
import { createAudio } from './audio/audio.js';
import outskirts from './world/maps/outskirts.js';
import downtown from './world/maps/downtown.js';

// Game state machine: title -> hideout -> raid (-> pause) -> result -> hideout.

const MAPS = [outskirts, downtown];
const canvas = document.getElementById('game');
const hudRoot = document.getElementById('hud');

async function boot() {
  showLoading('Powering upâ€¦');
  await RAPIER.init();
  const renderer = createRenderer(canvas);
  const stage = createStage(renderer);
  const input = createInput(canvas);
  if (import.meta.env.DEV) window.__renderer = renderer; // debug handle
  const scaler = createResolutionScaler(renderer);

  // Browsers only allow audio after a user gesture
  const audio = createAudio();
  if (import.meta.env.DEV) window.__audio = audio; // debug handle
  const unlockAudio = () => audio.unlock();
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') audio.toggleMute();
  });
  document.getElementById('ui').addEventListener('click', (e) => {
    if (e.target.closest('button')) audio.play('click');
  });

  let save = loadSave();
  let selectedMap = MAPS[0].id;
  let state = 'title';
  let raid = null;
  let backdrop = null;

  // ---------- Menu backdrop: the city at night, camera drifting over it ----------
  function startBackdrop() {
    if (backdrop) return;
    const def = MAPS.find((m) => m.id === selectedMap) ?? MAPS[0];
    const physics = createPhysics();
    stage.setAtmosphere(def.atmosphere);
    const map = generateMap(def, physics, stage.scene);
    const lights = createLightPool(stage.scene, 6);
    lights.setSources(map.lightSources);
    const focus = { x: 0, y: 0, z: 0 };
    let t = 0;
    backdrop = {
      update(dt) {
        t += dt * 0.025;
        focus.x = Math.sin(t) * map.half * 0.6;
        focus.z = Math.cos(t * 0.7) * map.half * 0.6;
        stage.follow(focus, null, dt);
        updateCutaway(map.buildings, focus.x, focus.z, dt);
        lights.update(focus.x, focus.z, dt);
      },
      dispose() {
        lights.dispose();
        map.dispose();
        physics.dispose();
      },
    };
    stage.follow(focus, null, 0, true);
  }
  function stopBackdrop() {
    backdrop?.dispose();
    backdrop = null;
  }

  // ---------- Screens ----------
  function toTitle() {
    state = 'title';
    startBackdrop();
    showTitle({
      onPlay: toHideout,
      onReset: () => {
        save = resetSave();
        toHideout();
      },
    });
  }

  function toHideout() {
    state = 'hideout';
    audio.setAmbience(0.35);
    startBackdrop();
    const refresh = () =>
      showHideout({
        save,
        maps: MAPS,
        selectedMap,
        refresh,
        onSelectMap: (id) => {
          if (id === selectedMap) return;
          selectedMap = id;
          stopBackdrop();
          startBackdrop();
          refresh();
        },
        onDeploy: deploy,
        onBack: toTitle,
      });
    refresh();
  }

  function deploy() {
    showLoading('Dropping inâ€¦');
    // Let the loading text paint before the heavy map build
    setTimeout(() => {
      stopBackdrop();
      const mapDef = MAPS.find((m) => m.id === selectedMap);
      const loadout = stash.loadout(save);
      raid = createRaid({ stage, input, mapDef, loadout, hudRoot, onEnd: endRaid, audio });
      audio.setAmbience(0.6);
      if (import.meta.env.DEV) window.__raid = raid;
      state = 'raid';
      clearMenus();
    }, 30);
  }

  function endRaid(result) {
    stash.settle(save, result);
    state = 'result';
    showResult({
      result,
      onContinue: () => {
        raid.dispose();
        raid = null;
        window.__raid = null;
        toHideout();
      },
    });
  }

  function pause() {
    state = 'paused';
    input.keys.clear();
    input.mouse.down = false;
    showPause({
      onResume: resume,
      onAbandon: () => {
        state = 'raid';
        clearMenus();
        raid.abandon();
      },
    });
  }
  function resume() {
    state = 'raid';
    clearMenus();
    input.clearPresses();
  }

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape') return;
    if (state === 'raid') pause();
    else if (state === 'paused') resume();
  });
  window.addEventListener('blur', () => {
    if (state === 'raid') pause();
  });

  const loop = createLoop({
    update(dt) {
      if (state === 'raid' && raid) raid.update(dt);
    },
    render(alpha, dt) {
      if (raid && (state === 'raid' || state === 'paused' || state === 'result')) {
        raid.render(state === 'raid' ? alpha : 1, state === 'raid' ? dt : 0);
      } else if (backdrop) {
        backdrop.update(dt);
        audio.update(dt, null);
      }
      renderer.render(stage.scene, stage.camera);
      scaler.sample(dt);
    },
  });
  loop.start();

  // Dev shortcut: ?dev=<mapId> drops straight into a raid with full kit and
  // leaves the save untouched.
  const dev = new URLSearchParams(location.search).get('dev');
  if (dev !== null) {
    const mapDef = MAPS.find((m) => m.id === dev) ?? MAPS[0];
    raid = createRaid({
      stage, input, mapDef, hudRoot, audio,
      loadout: { weapons: ['pistol', 'shotgun', 'carbine'], ammo: { shells: 48, cells: 180 }, items: ['medkit', 'medkit'], armour: 50 },
      onEnd: (result) => {
        state = 'result';
        showResult({ result, onContinue: () => location.reload() });
      },
    });
    if (import.meta.env.DEV) window.__raid = raid;
    state = 'raid';
    clearMenus();
  } else toTitle();
}

boot();
