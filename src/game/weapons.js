import * as THREE from 'three';
import { MASK } from '../core/physics.js';
import { buildWeaponModel } from '../render/models/weapons.js';

// Data-driven weapons with shared fire/reload logic. Hitscan via Rapier raycasts.

export const WEAPONS = {
  pistol: {
    id: 'pistol',
    name: 'Scrap Pistol',
    blurb: 'Reliable sidearm hammered together from salvage. Never runs dry.',
    damage: 24,
    pellets: 1,
    interval: 0.26,
    auto: false,
    mag: 12,
    reload: 1.1,
    spread: 0.025,
    range: 32,
    ammo: null, // infinite reserve
    slow: 1,
    shake: 0.06,
    noise: 22,
    price: 0,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Breacher Shotgun',
    blurb: 'Twin-barrel door-kicker. Devastating up close, useless at range.',
    damage: 14,
    pellets: 8,
    interval: 0.8,
    auto: false,
    mag: 6,
    reload: 2.2,
    spread: 0.15,
    range: 15,
    ammo: 'shells',
    slow: 0.92,
    shake: 0.3,
    noise: 34,
    price: 450,
  },
  carbine: {
    id: 'carbine',
    name: 'Rail Carbine',
    blurb: 'Coil-assisted automatic. Accurate, hungry for power cells.',
    damage: 17,
    pellets: 1,
    interval: 0.095,
    auto: true,
    mag: 30,
    reload: 1.9,
    spread: 0.018,
    bloom: 0.006,
    maxBloom: 0.06,
    range: 42,
    ammo: 'cells',
    slow: 0.88,
    shake: 0.08,
    noise: 28,
    price: 900,
  },
};

export const WEAPON_ORDER = ['pistol', 'shotgun', 'carbine'];
const RAY_Y = 0.8;

export function createArsenal(ctx, player, loadout) {
  const { physics, stage, fx, events } = ctx;
  const slots = WEAPON_ORDER.map((id) => {
    if (!loadout.includes(id)) return null;
    const def = WEAPONS[id];
    const model = buildWeaponModel(id);
    model.group.visible = false;
    player.model.parts.gunMount.add(model.group);
    return { def, model, mag: def.mag, cooldown: 0, reloading: 0, bloom: 0 };
  });
  let current = slots.findIndex((s) => s);
  slots[current].model.group.visible = true;

  const muzzleWorld = new THREE.Vector3();
  const dir = new THREE.Vector3();

  const arsenal = {
    slots,
    get current() {
      return slots[current];
    },
    get index() {
      return current;
    },
    select(i) {
      if (!slots[i] || i === current) return;
      slots[current].reloading = 0;
      slots[current].model.group.visible = false;
      current = i;
      slots[current].model.group.visible = true;
      slots[current].cooldown = Math.max(slots[current].cooldown, 0.25);
      events.emit('weaponSwap', slots[current].def);
    },
    cycle(d) {
      for (let k = 1; k <= slots.length; k++) {
        const i = (current + d * k + slots.length * 3) % slots.length;
        if (slots[i]) return arsenal.select(i);
      }
    },
    reserve(slot) {
      if (!slot.def.ammo) return Infinity;
      return player.ammo[slot.def.ammo] ?? 0;
    },
    startReload() {
      const s = slots[current];
      if (s.reloading > 0 || s.mag >= s.def.mag || arsenal.reserve(s) <= 0) return;
      s.reloading = s.def.reload;
      events.emit('reload', s.def);
    },
    update(dt, input) {
      if (!player.alive) return;
      if (input.consume('Digit1')) arsenal.select(0);
      if (input.consume('Digit2')) arsenal.select(1);
      if (input.consume('Digit3')) arsenal.select(2);
      const wh = input.consumeWheel();
      if (wh) arsenal.cycle(wh > 0 ? 1 : -1);
      if (input.consume('KeyR')) arsenal.startReload();

      const s = slots[current];
      ctx.weaponSlowdown = s.def.slow;
      s.cooldown -= dt;
      s.bloom = Math.max(0, s.bloom - dt * 0.12);
      if (s.reloading > 0) {
        s.reloading -= dt;
        if (s.reloading <= 0) {
          s.reloading = 0;
          const need = s.def.mag - s.mag;
          const take = Math.min(need, arsenal.reserve(s));
          s.mag += take;
          if (s.def.ammo) player.ammo[s.def.ammo] -= take;
        }
        input.consumeClick();
        return;
      }
      const clicked = input.consumeClick();
      const wants = s.def.auto ? input.mouse.down : clicked;
      if (!wants || s.cooldown > 0 || ctx.blockFire) return;
      if (s.mag <= 0) {
        if (clicked) events.emit('dryFire');
        arsenal.startReload();
        return;
      }
      arsenal.fire(s);
    },
    fire(s) {
      const def = s.def;
      s.mag -= 1;
      s.cooldown = def.interval;
      player.recoil = Math.min(1, player.recoil + (def.pellets > 1 ? 1 : 0.45));
      player.noise = Math.max(player.noise, def.noise);
      stage.addShake(def.shake);

      // Muzzle in world space (model space -> world)
      s.model.group.updateWorldMatrix(true, false);
      muzzleWorld.copy(s.model.muzzle).applyMatrix4(s.model.group.matrixWorld);
      const px = player.pos.x, pz = player.pos.z;
      const aim = ctx.input.aim;
      let ax = aim.x - px, az = aim.z - pz;
      const al = Math.hypot(ax, az) || 1;
      ax /= al; az /= al;
      fx.muzzle(muzzleWorld.x, muzzleWorld.y, muzzleWorld.z, ax, az, def.pellets > 1);

      const spread = def.spread + s.bloom;
      if (def.bloom) s.bloom = Math.min(def.maxBloom, s.bloom + def.bloom);
      for (let p = 0; p < def.pellets; p++) {
        const a = (Math.random() - 0.5) * 2 * spread;
        const c = Math.cos(a), sn = Math.sin(a);
        dir.set(ax * c - az * sn, 0, ax * sn + az * c);
        // Rays start at the player's centre so point-blank shots still register
        const hit = physics.raycast(px, RAY_Y, pz, dir.x, 0, dir.z, def.range, MASK.rayFromPlayer, player.ch.collider);
        const end = hit ? hit.point : { x: px + dir.x * def.range, y: RAY_Y, z: pz + dir.z * def.range };
        if (p % 2 === 0) fx.tracer(muzzleWorld.x, muzzleWorld.y, muzzleWorld.z, end.x, RAY_Y + 0.15, end.z, false, def.pellets > 1 ? 0.03 : 0.045);
        if (hit) {
          const owner = hit.owner;
          if (owner && owner.kind === 'enemy') {
            // Damage falls off past 60% of range
            const fall = hit.dist > def.range * 0.6 ? 1 - ((hit.dist - def.range * 0.6) / (def.range * 0.4)) * 0.5 : 1;
            owner.damage(def.damage * fall, hit.point, dir);
            fx.impact(end.x, RAY_Y, end.z, -dir.x, -dir.z, true);
          } else {
            const n = hit.normal;
            fx.impact(end.x, RAY_Y, end.z, n.x, n.z, false);
          }
        }
      }
      events.emit('shot', def, px, pz);
    },
    dispose() {
      for (const s of slots) if (s) s.model.group.removeFromParent();
    },
  };
  events.emit('weaponSwap', slots[current].def);
  return arsenal;
}
