import { ITEMS, TABLES, PACK_CAPACITY } from './items.js';
import { weighted } from '../core/rng.js';
import { buildContainer, buildPickup } from '../render/models/containers.js';

// Containers to search (hold E), ground pickups, robot salvage and the backpack.

const SEARCH_TIME = { crate: 1.2, locker: 1.8, safe: 3.0 };
const ROLLS = { crate: [1, 2], locker: [2, 3], safe: [3, 4] };

export function createBackpack(initial = []) {
  const items = [...initial]; // array of item ids (ammo never stored here)
  return {
    items,
    weight() {
      return items.reduce((s, id) => s + ITEMS[id].weight, 0);
    },
    value() {
      return items.reduce((s, id) => s + ITEMS[id].value, 0);
    },
    capacity: PACK_CAPACITY,
    fits(id) {
      return this.weight() + ITEMS[id].weight <= PACK_CAPACITY;
    },
    add(id) {
      items.push(id);
    },
    take(id) {
      const i = items.indexOf(id);
      if (i >= 0) items.splice(i, 1);
      return i >= 0;
    },
    count(id) {
      return items.filter((x) => x === id).length;
    },
  };
}

export function createLoot(ctx) {
  const { physics, stage, map, events } = ctx;
  const rng = map.rng;
  const containers = [];
  const pickups = [];
  const mult = map.def.lootMultiplier ?? 1;

  function roll(table, n) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(weighted(rng, TABLES[table]).id);
    return out;
  }

  // Place containers on the map's loot spots
  for (const s of map.lootSpots) {
    const r = rng.next();
    const kind = s.tier >= 3 ? (r < 0.45 ? 'safe' : 'locker') : s.tier === 2 ? (r < 0.5 ? 'locker' : r < 0.6 ? 'safe' : 'crate') : r < 0.8 ? 'crate' : 'locker';
    const model = buildContainer(kind);
    model.group.position.set(s.x, 0, s.z);
    model.group.rotation.y = s.rot;
    stage.scene.add(model.group);
    const hx = kind === 'locker' ? 0.45 : kind === 'safe' ? 0.45 : 0.55;
    const hz = kind === 'locker' ? 0.28 : 0.38;
    const col = physics.addBox(s.x, 0.5, s.z, hx, 0.5, hz, s.rot);
    const ex = Math.max(hx, hz);
    map.obstacles.push({ minX: s.x - ex, maxX: s.x + ex, minZ: s.z - ex, maxZ: s.z + ex });
    const [a, b] = ROLLS[kind];
    const n = Math.max(1, Math.round(rng.int(a, b) * mult));
    containers.push({
      kind,
      x: s.x,
      z: s.z,
      model,
      col,
      searched: false,
      openT: 0,
      items: roll(Math.min(3, s.tier + (kind === 'safe' ? 1 : 0)), n),
      label: { crate: 'Search crate', locker: 'Search locker', safe: 'Crack safe' }[kind],
      time: SEARCH_TIME[kind],
    });
  }

  // A little loose scrap on the streets
  for (let i = 0; i < Math.round(map.patrolPoints.length * 0.25); i++) {
    const p = rng.pick(map.patrolPoints);
    if (p.inside !== undefined) continue;
    spawnPickup(p.x + rng.range(-3, 3), p.z + rng.range(-3, 3), weighted(rng, TABLES[1]).id);
  }

  function spawnPickup(x, z, id) {
    const item = ITEMS[id];
    const mesh = buildPickup(!!item.rare);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = Math.random() * Math.PI;
    stage.scene.add(mesh);
    pickups.push({ x, z, id, mesh, label: `Pick up ${item.name}` });
  }

  // Salvage from scrapped robots
  events.on('enemyKilled', (e, selfDestructed) => {
    const [a, b] = e.def.salvage;
    const n = selfDestructed ? 0 : rng.int(a, b) - 1;
    for (let i = 0; i < n; i++) {
      const ang = rng.next() * Math.PI * 2;
      const r = 0.6 + rng.next() * (e.type === 'warden' ? 1.8 : 0.8);
      spawnPickup(e.pos.x + Math.cos(ang) * r, e.pos.z + Math.sin(ang) * r, weighted(rng, TABLES[e.type]).id);
    }
  });

  // Give an item to the player: ammo goes to the pool, armour plates auto-fit,
  // everything else into the pack if there's room.
  function give(id) {
    const p = ctx.player;
    const item = ITEMS[id];
    if (item.ammo) {
      p.ammo[item.ammo] = (p.ammo[item.ammo] ?? 0) + item.amount;
      events.emit('toast', `+${item.amount} ${item.name}`);
      return true;
    }
    if (item.use === 'armour' && p.armour < 50) {
      p.armour = Math.min(100, p.armour + 50);
      events.emit('toast', 'Armour plate fitted');
      return true;
    }
    if (!ctx.backpack.fits(id)) {
      events.emit('toast', `Pack full — no room for ${item.name}`);
      return false;
    }
    ctx.backpack.add(id);
    events.emit('toast', `+ ${item.name}${item.rare ? '  ★' : ''}`);
    events.emit('loot', id);
    return true;
  }

  // ---------- Interaction ----------
  let focus = null;
  let progress = 0;
  let holdStart = null;

  function findFocus() {
    const p = ctx.player.pos;
    let best = null, bd = 2.0;
    for (const c of containers) {
      if (c.searched) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bd) { bd = d; best = c; }
    }
    for (const k of pickups) {
      const d = Math.hypot(k.x - p.x, k.z - p.z);
      if (d < Math.min(bd, 1.6)) { bd = d; best = k; }
    }
    return best;
  }

  const loot = {
    containers,
    pickups,
    give,
    spawnPickup,
    get focus() {
      return focus;
    },
    get progress() {
      return focus && focus.time ? progress / focus.time : 0;
    },
    update(dt, input) {
      const p = ctx.player;
      for (const c of containers) {
        if (c.searched && c.openT < 1) {
          c.openT = Math.min(1, c.openT + dt * 3);
          c.model.open(c.openT);
        }
      }
      for (const k of pickups) k.mesh.rotation.y += dt * 0.8;
      if (!p.alive) {
        focus = null;
        return;
      }
      const f = findFocus();
      if (f !== focus) {
        focus = f;
        progress = 0;
        holdStart = null;
      }
      if (!focus) return;
      const holding = input.isDown('KeyE');
      if (focus.time) {
        // Container: hold to search; moving away cancels
        if (holding) {
          if (!holdStart) {
            holdStart = { x: p.pos.x, z: p.pos.z };
            events.emit('searchStart', focus);
          }
          if (Math.hypot(p.pos.x - holdStart.x, p.pos.z - holdStart.z) > 0.8) {
            progress = 0;
            holdStart = null;
            return;
          }
          progress += dt;
          p.noise = Math.max(p.noise, 4);
          if (progress >= focus.time) {
            focus.searched = true;
            events.emit('searched', focus);
            const left = [];
            for (const id of focus.items) if (!give(id)) left.push(id);
            if (!focus.items.length) events.emit('toast', 'Nothing useful');
            // What doesn't fit spills onto the floor in front of the container
            left.forEach((id, i) => {
              const a = focus.model.group.rotation.y;
              spawnPickup(focus.x + Math.sin(a) * 0.9 + (i - left.length / 2) * 0.4, focus.z + Math.cos(a) * 0.9, id);
            });
            focus = null;
            progress = 0;
            holdStart = null;
          }
        } else {
          progress = 0;
          holdStart = null;
        }
      } else if (input.consume('KeyE')) {
        // Ground pickup: instant
        if (give(focus.id)) {
          stage.scene.remove(focus.mesh);
          pickups.splice(pickups.indexOf(focus), 1);
          events.emit('pickup', focus.id);
          focus = null;
        }
      }
    },
    dispose() {
      for (const c of containers) stage.scene.remove(c.model.group);
      for (const k of pickups) stage.scene.remove(k.mesh);
    },
  };
  return loot;
}

export { ITEMS };
