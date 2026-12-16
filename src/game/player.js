import * as THREE from 'three';
import { MASK } from '../core/physics.js';
import { buildPlayer, animatePlayer } from '../render/models/player.js';

const RADIUS = 0.38;
const HALF = 0.5;
const WALK = 5.2;
const SPRINT = 8.2;
const STAMINA_MAX = 100;

export function createPlayer(ctx, x, z) {
  const { physics, stage } = ctx;
  const model = buildPlayer();
  stage.scene.add(model.root);
  // Shoulder lamp: a small warm pool so the player always reads against the dark
  const lamp = new THREE.PointLight(0xffb060, 9, 8, 1.4);
  lamp.position.set(0, 2.4, 0.4);
  model.root.add(lamp);

  const player = {
    kind: 'player',
    model,
    hp: 100,
    maxHp: 100,
    armour: 0,
    stamina: STAMINA_MAX,
    alive: true,
    pos: new THREE.Vector3(x, 0, z),
    prev: new THREE.Vector3(x, 0, z),
    facing: 0,
    speed: 0,
    recoil: 0,
    animT: 0,
    hurtFlash: 0,
    noise: 0, // how loud the player is right now (gunfire), read by enemy AI
    sprinting: false,
    inBuilding: null,
  };
  player.ch = physics.addCharacter(x, z, RADIUS, HALF, MASK.player, player);

  player.update = (dt, input) => {
    if (!player.alive) return;
    player.prev.copy(player.pos);
    const ax = input.moveAxis();
    const moving = ax.x !== 0 || ax.z !== 0;
    const wantSprint = moving && input.isDown('ShiftLeft') && player.stamina > 5;
    player.sprinting = wantSprint;
    if (wantSprint) player.stamina = Math.max(0, player.stamina - 22 * dt);
    else player.stamina = Math.min(STAMINA_MAX, player.stamina + 14 * dt);
    const spd = (wantSprint ? SPRINT : WALK) * (ctx.weaponSlowdown ?? 1);
    const m = physics.moveCharacter(player.ch, ax.x * spd * dt, ax.z * spd * dt, MASK.movePlayer);
    player.speed = Math.hypot(m.x, m.z) / dt;

    // Face the aim point
    const aim = input.aim;
    const t = player.ch.body.translation();
    player.facing = Math.atan2(aim.x - t.x, aim.z - t.z);

    player.recoil = Math.max(0, player.recoil - dt * 6);
    player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.5);
    player.noise = Math.max(0, player.noise - dt * 30);
  };

  // Called after physics step to read back the resolved position
  player.sync = () => {
    const t = player.ch.body.translation();
    player.pos.set(t.x, 0, t.z);
  };

  player.render = (alpha, time) => {
    const r = model.root;
    r.position.lerpVectors(player.prev, player.pos, alpha);
    model.parts.body.rotation.y = player.facing;
    player.animT += player.speed > 0.3 ? 0.016 * (player.speed / 5) : 0;
    animatePlayer(model.parts, player.animT, player.speed, player.recoil);
    if (!player.alive) {
      model.parts.body.rotation.x = THREE.MathUtils.lerp(model.parts.body.rotation.x, -Math.PI / 2, 0.08);
      model.parts.body.position.y = THREE.MathUtils.lerp(model.parts.body.position.y, 0.25, 0.08);
    }
  };

  player.damage = (amount) => {
    if (!player.alive || player.invulnerable) return 0;
    let dmg = amount;
    if (player.armour > 0) {
      const absorbed = Math.min(player.armour, dmg * 0.6);
      player.armour -= absorbed;
      dmg -= absorbed;
    }
    player.hp -= dmg;
    player.hurtFlash = Math.min(1, player.hurtFlash + 0.35 + amount / 60);
    ctx.events.emit('playerHurt', dmg);
    ctx.stage.addShake(Math.min(0.5, amount / 50));
    if (player.hp <= 0) {
      player.hp = 0;
      player.alive = false;
      ctx.events.emit('playerDied');
    }
    return dmg;
  };

  player.heal = (n) => {
    player.hp = Math.min(player.maxHp, player.hp + n);
  };

  player.dispose = () => {
    physics.removeCharacter(player.ch);
    stage.scene.remove(model.root);
  };

  return player;
}
