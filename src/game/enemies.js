import * as THREE from 'three';
import { MASK } from '../core/physics.js';
import { buildScuttler, buildSentinel, buildWarden } from '../render/models/robots.js';
import { getMaterials } from '../render/materials.js';

// Robot enemies: finite-state AI (idle/patrol -> alert -> chase/attack -> search),
// vision cones with line-of-sight raycasts, hearing gunfire, and three distinct
// attack behaviours. Wardens fire slow cannon shells handled here too.

const RAY_Y = 0.8;
const EYE_Y = 1.4;

export const ENEMY_TYPES = {
  scuttler: {
    name: 'Scuttler',
    build: buildScuttler,
    hp: 34,
    radius: 0.4,
    half: 0.1,
    walk: 2.6,
    run: 7.6,
    turn: 10,
    view: 15,
    fov: 2.4,
    salvage: [1, 2],
  },
  sentinel: {
    name: 'Sentinel',
    build: buildSentinel,
    hp: 95,
    radius: 0.42,
    half: 0.6,
    walk: 1.8,
    run: 3.8,
    turn: 6,
    view: 21,
    fov: 2.0,
    salvage: [2, 3],
  },
  warden: {
    name: 'Warden',
    build: buildWarden,
    hp: 480,
    radius: 1.0,
    half: 0.35,
    walk: 1.4,
    run: 2.3,
    turn: 1.3,
    view: 25,
    fov: 2.2,
    salvage: [5, 7],
  },
};

export function createEnemyManager(ctx, nav) {
  const { physics, stage, fx, events, map } = ctx;
  const enemies = [];
  const shells = [];
  const M = getMaterials();
  const shellGeo = new THREE.SphereGeometry(0.18, 8, 6);
  let nextId = 0;

  function spawn(type, x, z, patrol) {
    const def = ENEMY_TYPES[type];
    const model = def.build();
    stage.scene.add(model.root);
    const e = {
      kind: 'enemy',
      id: nextId++,
      type,
      def,
      model,
      hp: def.hp,
      alive: true,
      pos: new THREE.Vector3(x, 0, z),
      prev: new THREE.Vector3(x, 0, z),
      facing: Math.random() * Math.PI * 2,
      state: 'idle',
      stateT: Math.random() * 3,
      path: null,
      pathIdx: 0,
      repathT: 0,
      goal: null,
      lastKnown: null,
      seesPlayer: false,
      clearShot: false,
      lostT: 0,
      perceiveT: Math.random() * 0.25,
      cooldown: 1 + Math.random(),
      burst: 0,
      burstT: 0,
      strafe: Math.random() < 0.5 ? 1 : -1,
      strafeT: 0,
      speed: 0,
      animT: Math.random() * 10,
      patrol,
      patrolIdx: 0,
      deadT: 0,
      smokeT: 0,
    };
    e.ch = physics.addCharacter(x, z, def.radius, def.half, MASK.enemy, e);
    e.damage = (amount, point, dir) => damage(e, amount, point, dir);
    enemies.push(e);
    return e;
  }

  // ---------- Spawning ----------
  function spawnAll(playerSpawn, counts) {
    const rng = map.rng;
    const outdoor = map.patrolPoints.filter((p) => p.inside === undefined);
    const all = map.patrolPoints;
    const taken = [];
    const farEnough = (p, min) => Math.hypot(p.x - playerSpawn.x, p.z - playerSpawn.z) > min && taken.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > 5);
    for (const [type, n] of Object.entries(counts)) {
      const pool = type === 'warden' ? outdoor : all;
      for (let i = 0; i < n; i++) {
        let p = null;
        for (let k = 0; k < 40 && !p; k++) {
          const c = rng.pick(pool);
          const jx = c.x + rng.range(-2, 2), jz = c.z + rng.range(-2, 2);
          const cand = { x: jx, z: jz, inside: c.inside };
          if (farEnough(cand, type === 'warden' ? 45 : 32) && nav.isWalkable(jx, jz, ENEMY_TYPES[type].radius)) p = cand;
        }
        if (!p) continue;
        taken.push(p);
        // Patrol route: a few nearby outdoor points (indoor guards mostly hold position)
        const near = outdoor
          .filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 32)
          .sort(() => rng.next() - 0.5)
          .slice(0, p.inside !== undefined ? 1 : 3);
        const e = spawn(type, p.x, p.z, [{ x: p.x, z: p.z }, ...near]);
        e.state = p.inside !== undefined && type === 'sentinel' ? 'guard' : 'patrol';
      }
    }
  }

  // ---------- Damage / death ----------
  function damage(e, amount, point, dir) {
    if (!e.alive) return;
    let dmg = amount;
    if (e.type === 'warden') {
      const fx_ = Math.sin(e.facing), fz = Math.cos(e.facing);
      const d = dir.x * fx_ + dir.z * fz; // >0: bullet travelling the way it faces = hit in the back
      dmg *= d > 0.35 ? 1.9 : d < -0.35 ? 0.35 : 0.7;
      if (d > 0.35) events.emit('weakSpot');
    }
    e.hp -= dmg;
    events.emit('enemyHit', e, dmg);
    // Getting shot reveals the shooter
    const p = ctx.player;
    alert(e, p.pos.x, p.pos.z);
    alertNeighbours(e, 12);
    if (e.hp <= 0) die(e);
  }

  function die(e) {
    e.alive = false;
    e.state = 'dead';
    e.deadT = 0;
    physics.removeCharacter(e.ch);
    events.emit('enemyKilled', e);
    if (e.type === 'scuttler') {
      fx.explosion(e.pos.x, 0.5, e.pos.z, 0.6);
      events.emit('explosion', e.pos.x, e.pos.z, 0.6);
      // Shot-down scuttlers still pop, but only singe at close range
      blast(e.pos.x, e.pos.z, 2.2, 12);
      e.model.root.visible = false;
    } else if (e.type === 'warden') {
      fx.explosion(e.pos.x, 1.2, e.pos.z, 1.4);
      events.emit('explosion', e.pos.x, e.pos.z, 1.4);
      stage.addShake(0.6);
    } else {
      fx.impact(e.pos.x, 1.2, e.pos.z, 0, 0, true);
    }
  }

  function blast(x, z, radius, maxDmg) {
    const p = ctx.player;
    const d = Math.hypot(p.pos.x - x, p.pos.z - z);
    if (d < radius && physics.lineOfSight(x, 0.6, z, p.pos.x, 0.6, p.pos.z)) {
      p.damage(maxDmg * (1 - (d / radius) * 0.6));
    }
  }

  function alert(e, x, z) {
    e.lastKnown = { x, z };
    if (e.state === 'idle' || e.state === 'patrol' || e.state === 'guard' || e.state === 'search') {
      if (e.state !== 'search') events.emit('enemyAlert', e);
      setState(e, 'chase');
    }
  }

  function alertNeighbours(src, radius) {
    for (const o of enemies) {
      if (o === src || !o.alive || o.seesPlayer) continue;
      if (Math.hypot(o.pos.x - src.pos.x, o.pos.z - src.pos.z) < radius && src.lastKnown) alert(o, src.lastKnown.x, src.lastKnown.z);
    }
  }

  function setState(e, s) {
    e.state = s;
    e.stateT = 0;
    e.path = null;
  }

  // ---------- Perception ----------
  function perceive(e) {
    const p = ctx.player;
    e.seesPlayer = false;
    e.clearShot = false;
    if (!p.alive) return;
    const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
    const dist = Math.hypot(dx, dz);
    const engaged = e.state === 'chase' || e.state === 'attack' || e.state === 'arming' || e.state === 'charging';
    const range = e.def.view * (engaged ? 1.4 : 1) * (p.sprinting ? 1.15 : 1);
    if (dist < range) {
      let ang = Math.atan2(dx, dz) - e.facing;
      ang = Math.atan2(Math.sin(ang), Math.cos(ang));
      const inCone = engaged || Math.abs(ang) < e.def.fov / 2 || dist < 3.5;
      if (inCone && physics.lineOfSight(e.pos.x, EYE_Y, e.pos.z, p.pos.x, EYE_Y, p.pos.z)) {
        e.seesPlayer = true;
        e.lastKnown = { x: p.pos.x, z: p.pos.z };
        e.lostT = 0;
        e.clearShot = physics.lineOfSight(e.pos.x, RAY_Y, e.pos.z, p.pos.x, RAY_Y, p.pos.z);
        if (!engaged) {
          events.emit('enemyAlert', e);
          setState(e, 'chase');
          e.cooldown = Math.max(e.cooldown, 0.6);
          alertNeighbours(e, 14);
        }
      }
    }
    // Hearing: gunfire carries
    if (!e.seesPlayer && p.noise > 0 && dist < p.noise && !engaged) {
      e.lastKnown = { x: p.pos.x + (Math.random() - 0.5) * 6, z: p.pos.z + (Math.random() - 0.5) * 6 };
      setState(e, 'search');
    }
  }

  // ---------- Movement ----------
  const desire = { x: 0, z: 0 };

  function steerTo(e, tx, tz, speed, dt) {
    e.repathT -= dt;
    const moved = !e.goal || Math.hypot(e.goal.x - tx, e.goal.z - tz) > 2;
    if (!e.path || e.repathT <= 0 || moved) {
      e.path = nav.findPath(e.pos.x, e.pos.z, tx, tz, e.def.radius) || [{ x: tx, z: tz }];
      e.pathIdx = 0;
      e.goal = { x: tx, z: tz };
      // Chasing needs fresh paths; routine movement toward a fixed point doesn't
      const hot = e.state === 'chase' || e.state === 'attack';
      e.repathT = hot ? 0.6 + Math.random() * 0.4 : 4 + Math.random() * 2;
    }
    let wp = e.path[e.pathIdx];
    while (wp && Math.hypot(wp.x - e.pos.x, wp.z - e.pos.z) < 0.6) {
      e.pathIdx++;
      wp = e.path[e.pathIdx];
    }
    if (!wp) {
      desire.x = 0;
      desire.z = 0;
      return true; // arrived
    }
    const dx = wp.x - e.pos.x, dz = wp.z - e.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    desire.x = (dx / l) * speed;
    desire.z = (dz / l) * speed;
    return false;
  }

  function turnTowards(e, target, dt) {
    let d = target - e.facing;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const step = e.def.turn * dt;
    e.facing += Math.abs(d) < step ? d : Math.sign(d) * step;
    return Math.abs(d);
  }

  function angleTo(e, x, z) {
    return Math.atan2(x - e.pos.x, z - e.pos.z);
  }

  // ---------- Attacks ----------
  function enemyShot(e, spread, dmg) {
    const p = ctx.player;
    const base = angleTo(e, p.pos.x, p.pos.z) + (Math.random() - 0.5) * 2 * spread;
    const dx = Math.sin(base), dz = Math.cos(base);
    e.model.muzzle.updateWorldMatrix(true, false);
    const m = new THREE.Vector3().setFromMatrixPosition(e.model.muzzle.matrixWorld);
    const hit = physics.raycast(e.pos.x, RAY_Y, e.pos.z, dx, 0, dz, 40, MASK.rayFromEnemy, e.ch.collider);
    const end = hit ? hit.point : { x: e.pos.x + dx * 40, z: e.pos.z + dz * 40 };
    fx.tracer(m.x, m.y, m.z, end.x, RAY_Y + 0.4, end.z, true, 0.05);
    fx.muzzle(m.x, m.y, m.z, dx, dz, false);
    if (hit) {
      if (hit.owner === p) {
        p.damage(dmg);
        fx.blood(end.x, 1.0, end.z);
      } else fx.impact(end.x, RAY_Y, end.z, hit.normal.x, hit.normal.z, false);
    }
    events.emit('enemyShot', e);
  }

  function fireShell(e) {
    const p = ctx.player;
    e.model.muzzle.updateWorldMatrix(true, false);
    const m = new THREE.Vector3().setFromMatrixPosition(e.model.muzzle.matrixWorld);
    // Lead the target a little
    const pv = { x: (p.pos.x - p.prev.x) * 60, z: (p.pos.z - p.prev.z) * 60 };
    const dist = Math.hypot(p.pos.x - m.x, p.pos.z - m.z);
    const t = dist / 17;
    const tx = p.pos.x + pv.x * t * 0.5, tz = p.pos.z + pv.z * t * 0.5;
    const dx = tx - e.pos.x, dz = tz - e.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    const mesh = new THREE.Mesh(shellGeo, M.fire);
    mesh.position.copy(m);
    stage.scene.add(mesh);
    shells.push({ x: m.x, y: m.y, z: m.z, vx: (dx / l) * 17, vz: (dz / l) * 17, life: 2.5, mesh, owner: e });
    fx.muzzle(m.x, m.y, m.z, dx / l, dz / l, true);
    fx.flash(m.x, m.y, m.z, 40, 12, 0.12);
    stage.addShake(0.15);
    events.emit('cannon', e);
  }

  function explodeShell(s) {
    stage.scene.remove(s.mesh);
    fx.explosion(s.x, 0.6, s.z, 1);
    events.emit('explosion', s.x, s.z, 1);
    blast(s.x, s.z, 3.6, 48);
    stage.addShake(0.35);
  }

  // ---------- Per-type behaviour ----------
  function think(e, dt) {
    const p = ctx.player;
    const d = e.def;
    const distP = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
    desire.x = 0;
    desire.z = 0;
    let faceTarget = null;
    e.stateT += dt;

    switch (e.state) {
      case 'guard':
        faceTarget = e.facing + Math.sin(e.stateT * 0.5) * 0.01;
        break;
      case 'idle':
        if (e.stateT > 2 + Math.random() * 3) setState(e, 'patrol');
        break;
      case 'patrol': {
        const target = e.patrol[e.patrolIdx % e.patrol.length];
        if (steerTo(e, target.x, target.z, d.walk, dt)) {
          e.patrolIdx++;
          setState(e, 'idle');
        }
        break;
      }
      case 'search': {
        if (!e.lastKnown) {
          setState(e, 'patrol');
          break;
        }
        const arrived = steerTo(e, e.lastKnown.x, e.lastKnown.z, d.run * 0.7, dt);
        if (arrived || e.stateT > 12) {
          if (e.stateT > 4 || arrived) {
            e.lastKnown = null;
            setState(e, 'idle');
          }
        }
        break;
      }
      case 'chase': {
        if (!e.lastKnown) {
          setState(e, 'search');
          break;
        }
        if (!e.seesPlayer) {
          e.lostT += dt;
          if (e.lostT > 6) {
            setState(e, 'search');
            break;
          }
        }
        if (e.type === 'scuttler') {
          if (e.seesPlayer && distP < 1.9) {
            setState(e, 'arming');
            events.emit('scuttlerArm', e);
            break;
          }
          steerTo(e, e.lastKnown.x, e.lastKnown.z, d.run, dt);
          // Skittering zigzag
          const zz = Math.sin(ctx.time * 9 + e.id) * 2.2;
          desire.x += Math.cos(e.facing) * zz;
          desire.z -= Math.sin(e.facing) * zz;
        } else if (e.seesPlayer && distP < (e.type === 'warden' ? 22 : 17)) {
          setState(e, 'attack');
        } else {
          steerTo(e, e.lastKnown.x, e.lastKnown.z, d.run, dt);
        }
        break;
      }
      case 'arming': {
        // Scuttler: brief warning, then detonate
        faceTarget = angleTo(e, p.pos.x, p.pos.z);
        if (e.stateT > 0.45) {
          blast(e.pos.x, e.pos.z, 3.4, 40);
          fx.explosion(e.pos.x, 0.5, e.pos.z, 0.8);
          events.emit('explosion', e.pos.x, e.pos.z, 0.8);
          stage.addShake(0.4);
          e.hp = 0;
          e.alive = false;
          e.state = 'dead';
          physics.removeCharacter(e.ch);
          e.model.root.visible = false;
          events.emit('enemyKilled', e, true);
        }
        break;
      }
      case 'attack': {
        if (!e.seesPlayer) {
          e.lostT += dt;
          if (e.lostT > 1.2) {
            setState(e, 'chase');
            break;
          }
        }
        faceTarget = angleTo(e, p.pos.x, p.pos.z);
        if (e.type === 'sentinel') {
          // Keep a fighting distance and strafe
          e.strafeT -= dt;
          if (e.strafeT <= 0) {
            e.strafe *= -1;
            e.strafeT = 1.2 + Math.random() * 1.6;
          }
          const tx = (p.pos.x - e.pos.x) / (distP || 1), tz = (p.pos.z - e.pos.z) / (distP || 1);
          let fwd = 0;
          if (distP > 13) fwd = 1;
          else if (distP < 7) fwd = -1;
          desire.x = (tx * fwd + -tz * e.strafe * 0.8) * d.walk * 1.2;
          desire.z = (tz * fwd + tx * e.strafe * 0.8) * d.walk * 1.2;
          if (!e.clearShot && e.seesPlayer) {
            // Low cover in the way: flank by pushing sideways harder
            desire.x += -tz * e.strafe * d.walk;
            desire.z += tx * e.strafe * d.walk;
          }
          e.cooldown -= dt;
          if (e.burst > 0) {
            e.burstT -= dt;
            if (e.burstT <= 0) {
              enemyShot(e, 0.07 + (p.speed > 1 ? 0.04 : 0), 8);
              e.burst--;
              e.burstT = 0.13;
            }
          } else if (e.cooldown <= 0 && e.seesPlayer && e.clearShot) {
            const off = Math.abs(Math.atan2(Math.sin(faceTarget - e.facing), Math.cos(faceTarget - e.facing)));
            if (off < 0.3) {
              e.burst = 3;
              e.burstT = 0;
              e.cooldown = 1.5 + Math.random() * 0.8;
            }
          }
          if (distP > 22) setState(e, 'chase');
        } else if (e.type === 'warden') {
          if (distP > 11) steerTo(e, p.pos.x, p.pos.z, d.walk, dt);
          e.cooldown -= dt;
          const off = Math.abs(Math.atan2(Math.sin(faceTarget - e.facing), Math.cos(faceTarget - e.facing)));
          if (e.cooldown <= 0 && off < 0.2 && e.seesPlayer && e.clearShot) {
            setState(e, 'charging');
            events.emit('wardenCharge', e);
          }
          if (distP > 28) setState(e, 'chase');
        }
        break;
      }
      case 'charging': {
        faceTarget = angleTo(e, p.pos.x, p.pos.z);
        e.model.eyeMat.emissiveIntensity = 2 + e.stateT * 8;
        if (e.stateT > 0.9) {
          fireShell(e);
          e.cooldown = 3 + Math.random();
          setState(e, 'attack');
        }
        break;
      }
    }

    if (!e.alive) return; // detonated this tick: its physics body is gone

    // Separation from other robots
    for (const o of enemies) {
      if (o === e || !o.alive) continue;
      const sx = e.pos.x - o.pos.x, sz = e.pos.z - o.pos.z;
      const min = (e.def.radius + o.def.radius) * 1.3;
      const dd = Math.hypot(sx, sz);
      if (dd > 0.001 && dd < min) {
        desire.x += (sx / dd) * (min - dd) * 4;
        desire.z += (sz / dd) * (min - dd) * 4;
      }
    }

    const sp = Math.hypot(desire.x, desire.z);
    if (faceTarget === null && sp > 0.2) faceTarget = Math.atan2(desire.x, desire.z);
    if (faceTarget !== null) turnTowards(e, faceTarget, dt);

    // Heavy units must face where they're driving
    let mx = desire.x, mz = desire.z;
    if (e.type === 'warden' && sp > 0.1) {
      const fwd = Math.sin(e.facing) * desire.x + Math.cos(e.facing) * desire.z;
      mx = Math.sin(e.facing) * Math.max(0, fwd);
      mz = Math.cos(e.facing) * Math.max(0, fwd);
    }
    physics.moveCharacter(e.ch, mx * dt, mz * dt, MASK.moveEnemy);
    e.speed = Math.hypot(mx, mz);
  }

  return {
    list: enemies,
    spawn,
    spawnAll,
    update(dt) {
      const pp = ctx.player.pos;
      for (const e of enemies) {
        if (!e.alive) continue;
        e.prev.copy(e.pos);
        // Robots far from the player on routine duty don't need to think
        const far = Math.abs(e.pos.x - pp.x) + Math.abs(e.pos.z - pp.z) > 90;
        if (far && (e.state === 'idle' || e.state === 'patrol' || e.state === 'guard')) {
          e.speed = 0;
          continue;
        }
        e.perceiveT -= dt;
        if (e.perceiveT <= 0) {
          e.perceiveT = 0.2;
          perceive(e);
        }
        think(e, dt);
        if (e.state !== 'charging' && e.model.eyeMat) {
          const target = e.state === 'arming' ? 2 + (Math.sin(ctx.time * 40) > 0 ? 6 : 0) : e.seesPlayer ? 3.5 : 2.2;
          e.model.eyeMat.emissiveIntensity += (target - e.model.eyeMat.emissiveIntensity) * 0.3;
        }
      }
      // Cannon shells
      for (let i = shells.length - 1; i >= 0; i--) {
        const s = shells[i];
        const step = Math.hypot(s.vx, s.vz) * dt;
        const dx = s.vx / (step / dt), dz = s.vz / (step / dt);
        const hit = physics.raycast(s.x, RAY_Y, s.z, dx, 0, dz, step, MASK.rayFromEnemy, s.owner.alive ? s.owner.ch.collider : undefined);
        s.life -= dt;
        if (hit || s.life <= 0) {
          if (hit) {
            s.x = hit.point.x;
            s.z = hit.point.z;
          }
          explodeShell(s);
          shells.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.z += s.vz * dt;
        s.y += (RAY_Y + 0.3 - s.y) * Math.min(1, dt * 3);
        s.mesh.position.set(s.x, s.y, s.z);
        if (Math.random() < 0.6) fx.damageSmoke(s.x, s.y, s.z, false);
      }
    },
    sync() {
      for (const e of enemies) {
        if (!e.alive) continue;
        const t = e.ch.body.translation();
        e.pos.set(t.x, 0, t.z);
      }
    },
    render(alpha, dt) {
      for (const e of enemies) {
        const r = e.model.root;
        if (!r.visible) continue;
        r.position.lerpVectors(e.prev, e.pos, alpha);
        e.model.body.rotation.y = e.facing;
        if (e.alive) {
          e.animT += dt;
          e.model.animate(e.animT, e.speed, e.state, dt);
          // Damaged robots smoke
          if (e.hp < e.def.hp * 0.5) {
            e.smokeT -= dt;
            if (e.smokeT <= 0) {
              e.smokeT = e.hp < e.def.hp * 0.25 ? 0.08 : 0.18;
              fx.damageSmoke(e.pos.x, e.type === 'warden' ? 2.2 : 1.6, e.pos.z, e.type === 'warden');
            }
          }
        } else {
          e.deadT += dt;
          const b = e.model.body;
          if (e.type === 'sentinel') {
            b.rotation.x = THREE.MathUtils.lerp(b.rotation.x, -Math.PI / 2, Math.min(1, dt * 6));
            b.position.y = THREE.MathUtils.lerp(b.position.y, 0.3, Math.min(1, dt * 6));
          } else if (e.type === 'warden') {
            b.rotation.z = THREE.MathUtils.lerp(b.rotation.z, 0.12, dt * 2);
            if (e.model.eyeMat) e.model.eyeMat.emissiveIntensity = 0;
            if (e.model.coreMat) e.model.coreMat.emissiveIntensity = 0.3;
          }
          if (e.model.eyeMat && e.type !== 'warden') e.model.eyeMat.emissiveIntensity = 0;
          // Wrecks keep smouldering for a while
          if (e.deadT < 20) {
            e.smokeT -= dt;
            if (e.smokeT <= 0) {
              e.smokeT = 0.25;
              fx.damageSmoke(e.pos.x, 0.8, e.pos.z, e.type === 'warden');
            }
          }
        }
      }
    },
    alive() {
      return enemies.filter((e) => e.alive);
    },
    dispose() {
      for (const e of enemies) {
        if (e.alive) physics.removeCharacter(e.ch);
        stage.scene.remove(e.model.root);
      }
      for (const s of shells) stage.scene.remove(s.mesh);
      shellGeo.dispose();
    },
  };
}
