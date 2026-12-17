import * as THREE from 'three';
import { Batch } from '../render/batch.js';
import { getMaterials } from '../render/materials.js';
import { createRng } from '../core/rng.js';
import { buildBuilding } from './buildings.js';
import * as P from './props.js';

// Builds a whole map from a definition: a grid of city blocks separated by roads.
// Each layout character picks a block generator. Returns everything gameplay
// systems need: buildings, obstacles for navigation, loot spots, light sources,
// extraction points, spawn points and patrol points.

export function generateMap(def, physics, scene) {
  const M = getMaterials();
  const rng = createRng(def.seed);
  const N = def.layout.length;
  const B = def.block;
  const R = def.road;
  const total = N * B + (N + 1) * R;
  const half = total / 2;
  const root = new THREE.Group();
  scene.add(root);

  const batch = new Batch(28);
  const obstacles = [];
  const lightSources = [];
  const buildings = [];
  const lootSpots = [];
  const patrolPoints = [];
  const keepClear = []; // circles where street clutter must not go

  const aabbRot = (x, z, hx, hz, rot) => {
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
    const ex = hx * c + hz * s, ez = hx * s + hz * c;
    return { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez };
  };

  const w = {
    M,
    rng,
    batch,
    root,
    lootSpots,
    solid(x, z, hx, hz, hy, rot = 0) {
      physics.addBox(x, hy, z, hx, hy, hz, rot);
      obstacles.push(aabbRot(x, z, hx, hz, rot));
    },
    solidBox(x, z, hx, hz, hy, cy) {
      physics.addBox(x, cy, z, hx, hy, hz, 0);
      obstacles.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });
    },
    solidCyl(x, z, r, hy) {
      physics.addCylinder(x, hy, z, r, hy);
      obstacles.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
    },
    lamp(x, y, z, flicker) {
      lightSources.push({ x, y, z, colour: 0xffa040, intensity: 55, range: 19, flicker, phase: rng.next() * 100 });
    },
    fire(x, y, z) {
      lightSources.push({ x, y, z, colour: 0xff7a26, intensity: 16, range: 10, fire: true, phase: rng.next() * 100 });
    },
  };

  const cellStart = (i) => -half + R + i * (B + R); // block min coordinate
  const roadCentre = (i) => -half + R / 2 + i * (B + R); // road i centre line
  const isClear = (x, z, r) => !keepClear.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r);

  // ---------- Extraction points, spawns (reserve space first) ----------
  const extractions = def.extractions.map((e) => ({
    name: e.name,
    x: roadCentre(e.gx) + (e.dx ?? 0),
    z: roadCentre(e.gz) + (e.dz ?? 0),
  }));
  const playerSpawns = def.spawns.map((s) => ({ x: roadCentre(s.gx) + (s.dx ?? 0), z: roadCentre(s.gz) + (s.dz ?? 0) }));
  for (const e of extractions) keepClear.push({ x: e.x, z: e.z, r: 6 });
  for (const s of playerSpawns) keepClear.push({ x: s.x, z: s.z, r: 4 });

  // ---------- Ground, sidewalks, road markings ----------
  const groundSize = total + 60;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), M.asphalt);
  M.asphalt.map.repeat.set(groundSize / 8, groundSize / 8);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const x0 = cellStart(i), z0 = cellStart(j);
      batch.box(M.pavement, B + 1.6, 0.12, B + 1.6, x0 + B / 2, 0.06, z0 + B / 2);
      // Curb
      batch.box(M.concreteDark, B + 1.8, 0.16, 0.2, x0 + B / 2, 0.08, z0 - 0.8);
      batch.box(M.concreteDark, B + 1.8, 0.16, 0.2, x0 + B / 2, 0.08, z0 + B + 0.8);
      batch.box(M.concreteDark, 0.2, 0.16, B + 1.8, x0 - 0.8, 0.08, z0 + B / 2);
      batch.box(M.concreteDark, 0.2, 0.16, B + 1.8, x0 + B + 0.8, 0.08, z0 + B / 2);
    }
  }
  // Faded centre-line dashes
  for (let i = 0; i <= N; i++) {
    const rc = roadCentre(i);
    for (let p = -half; p < half; p += 4) {
      if (rng.chance(0.3)) continue;
      batch.box(M.grime, 0.15, 0.02, 1.8, rc, 0.015, p, 0);
      batch.box(M.grime, 1.8, 0.02, 0.15, p, 0.015, rc, 0);
    }
  }
  // Puddles: glossy dark patches that catch the sodium light
  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x3a342c, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.55, depthWrite: false });
  for (let k = 0; k < N * N * 2; k++) {
    const i = rng.int(0, N), along = rng.range(-half, half);
    const r = rng.range(0.5, 1.4);
    if (rng.chance(0.5)) batch.cyl(puddleMat, r, 0.01, roadCentre(i) + rng.range(-2, 2), 0.02, along, 14);
    else batch.cyl(puddleMat, r, 0.01, along, 0.02, roadCentre(i) + rng.range(-2, 2), 14);
  }

  // ---------- Street lamps ----------
  const lampState = () => {
    const r = rng.next();
    return r < def.lampOff ? 'off' : r < def.lampOff + def.lampFlicker ? 'flicker' : 'on';
  };
  for (let i = 0; i <= N; i++) {
    const rc = roadCentre(i);
    for (let j = 0; j < N; j++) {
      const z0 = cellStart(j);
      for (let p = 3; p < B; p += def.lampSpacing) {
        const side = (Math.floor(p / def.lampSpacing) + i + j) % 2 ? 1 : -1;
        if ((i === 0 && side === -1) || (i === N && side === 1)) continue;
        const off = rc + side * (R / 2 + 0.4);
        // Vertical road i (lamp beside it, arm over the road), then the mirrored horizontal road i
        P.lampPost(w, off, z0 + p, side > 0 ? -Math.PI / 2 : Math.PI / 2, lampState());
        P.lampPost(w, z0 + p, off, side > 0 ? Math.PI : 0, lampState());
      }
    }
  }

  // Perimeter roads lose every lamp that would stand on the outer side (past the
  // map edge), leaving them half as bright as the inner streets. Fill those gaps
  // on the inner side, at twice the normal density, with mostly working lamps.
  // A separate RNG keeps the rest of the map's layout unchanged.
  const edgeRng = createRng(def.seed + 7919);
  const edgeStep = def.lampSpacing / 2;
  for (const i of [0, N]) {
    const inner = i === 0 ? 1 : -1;
    const off = roadCentre(i) + inner * (R / 2 + 0.4);
    const rotV = inner > 0 ? -Math.PI / 2 : Math.PI / 2;
    const rotH = inner > 0 ? Math.PI : 0;
    for (let j = 0; j < N; j++) {
      const z0 = cellStart(j);
      for (let p = 3; p < B - 1; p += edgeStep) {
        // Skip the spots the main loop already lit
        const onGrid = Math.abs((p - 3) % def.lampSpacing) < 0.01;
        const side = (Math.floor(p / def.lampSpacing) + i + j) % 2 ? 1 : -1;
        if (onGrid && side === inner) continue;
        P.lampPost(w, off, z0 + p, rotV, edgeRng.chance(0.85) ? 'on' : 'flicker');
        P.lampPost(w, z0 + p, off, rotH, edgeRng.chance(0.85) ? 'on' : 'flicker');
      }
    }
  }

  // ---------- Street clutter ----------
  for (let i = 0; i <= N; i++) {
    const rc = roadCentre(i);
    for (let j = 0; j < N; j++) {
      const z0 = cellStart(j);
      for (const vertical of [true, false]) {
        const items = rng.int(def.clutter[0], def.clutter[1]);
        for (let k = 0; k < items; k++) {
          const along = z0 + rng.range(3, B - 3);
          const across = rc + rng.range(-R / 2 + 1.5, R / 2 - 1.5);
          const x = vertical ? across : along;
          const z = vertical ? along : across;
          if (!isClear(x, z, 3)) continue;
          const rot = (vertical ? 0 : Math.PI / 2) + rng.range(-0.5, 0.5);
          const r = rng.next();
          if (r < 0.4) P.wreckedCar(w, x, z, rot);
          else if (r < 0.62) P.jerseyBarrier(w, x, z, rot + rng.range(-0.3, 0.3));
          else if (r < 0.75) P.rubble(w, x, z, rng.range(0.6, 1.1));
          else if (r < 0.88) P.barrelCluster(w, x, z);
          else P.crater(w, x, z, rng.range(1.2, 2.2));
          keepClear.push({ x, z, r: 2.5 });
        }
        patrolPoints.push(vertical ? { x: rc, z: z0 + B / 2 } : { x: z0 + B / 2, z: rc });
      }
    }
  }
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) patrolPoints.push({ x: roadCentre(i), z: roadCentre(j) });

  // ---------- Blocks ----------
  let bid = 0;
  const addBuilding = (d) => {
    const b = buildBuilding(w, { id: bid++, ...d });
    buildings.push(b);
    patrolPoints.push({ x: (b.inner.minX + b.inner.maxX) / 2, z: (b.inner.minZ + b.inner.maxZ) / 2, inside: b.id });
    return b;
  };
  const doorsFor = (sides) => sides.map((s) => ({ side: s, t: rng.range(0.25, 0.75) }));
  const sideToward = (cx, cz) => (Math.abs(cx) > Math.abs(cz) ? (cx > 0 ? 'w' : 'e') : cz > 0 ? 'n' : 's');

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const ch = def.layout[j][i];
      const x0 = cellStart(i), z0 = cellStart(j);
      const cx = x0 + B / 2, cz = z0 + B / 2;
      const gen = BLOCKS[ch];
      if (gen) gen({ w, rng, M, x0, z0, cx, cz, B, addBuilding, doorsFor, sideToward, def, patrolPoints });
    }
  }

  // ---------- Perimeter ----------
  const edge = half + 1;
  // Invisible hard walls
  physics.addBox(0, 3, -edge - 1, edge + 2, 3, 1);
  physics.addBox(0, 3, edge + 1, edge + 2, 3, 1);
  physics.addBox(-edge - 1, 3, 0, 1, 3, edge + 2);
  physics.addBox(edge + 1, 3, 0, 1, 3, edge + 2);
  // Visible barricade line: barriers, fences, rubble
  for (let p = -half; p < half; p += 3.2) {
    for (const [x, z, rot] of [[p, -edge, Math.PI / 2], [p, edge, Math.PI / 2], [-edge, p, 0], [edge, p, 0]]) {
      const r = rng.next();
      if (r < 0.55) {
        batch.boxLocal(M.concrete, 0.6, 0.35, 2.4, 0, 0.18, 0, x, z, rot);
        batch.boxLocal(M.concrete, 0.3, 0.75, 2.4, 0, 0.7, 0, x, z, rot);
      } else if (r < 0.8) {
        batch.boxLocal(M.metalDark, 0.04, 2.2, 3.2, 0, 1.1, 0, x, z, rot);
        batch.cyl(M.metalDark, 0.05, 2.4, x, 1.2, z, 6);
      } else {
        batch.box(M.concreteDark, 1.6, 0.8, 1.2, x, 0.4, z, rng.range(0, 3), rng.range(-0.3, 0.3));
      }
    }
  }
  // Ruined skyline beyond the edge, swallowed by fog
  for (let k = 0; k < 70; k++) {
    const side = k % 4;
    const p = rng.range(-half - 20, half + 20);
    const d = edge + rng.range(8, 26);
    const x = side === 0 ? p : side === 1 ? p : side === 2 ? -d : d;
    const z = side === 0 ? -d : side === 1 ? d : p;
    // The camera hangs 22 m up and 13 m south of the player, so near the south edge it sits
    // over this row: keep those blocks low (top storey included) so it never ends up inside one.
    const maxH = side === 1 ? 11 : def.skylineHeight;
    P.skylineBlock(w, x, z, rng.range(6, 14), rng.range(6, 14), rng.range(8, maxH));
  }

  batch.build(root);

  return {
    def,
    root,
    size: total,
    half,
    buildings,
    obstacles,
    lightSources,
    lootSpots,
    patrolPoints,
    extractions,
    playerSpawns,
    roadCentre,
    cellStart,
    rng,
    dispose() {
      scene.remove(root);
      root.traverse((o) => {
        if (o.isMesh) o.geometry.dispose();
      });
    },
  };
}

// ---------- Block generators ----------

const BLOCKS = {
  // Warehouse with yard: containers, pallets, fenced edge
  W({ w, rng, x0, z0, cx, cz, B, addBuilding, doorsFor }) {
    const bw = B - 6, bd = Math.round(B * 0.5);
    const north = rng.chance(0.5);
    const bz = north ? z0 + 2 + bd / 2 : z0 + B - 2 - bd / 2;
    addBuilding({
      style: 'warehouse', x: cx, z: bz, w: bw, d: bd, floors: 1, lootTier: 2,
      doors: [{ side: north ? 's' : 'n', t: rng.range(0.3, 0.7), width: 3.4 }, ...doorsFor([rng.pick(['e', 'w'])])],
      sign: true, signSide: north ? 's' : 'n',
    });
    const yz0 = north ? z0 + bd + 4 : z0 + 2;
    const yz1 = north ? z0 + B - 1 : z0 + B - bd - 4;
    const ym = (yz0 + yz1) / 2;
    P.container(w, x0 + 4, ym, rng.range(-0.1, 0.1), rng.chance(0.5));
    if (rng.chance(0.7)) P.container(w, x0 + B - 4, ym, Math.PI / 2 + rng.range(-0.1, 0.1), false);
    P.pallets(w, cx - 2, ym + rng.range(-1, 1), rng.range(0, 1));
    P.barrelCluster(w, cx + 3, ym);
    if (rng.chance(0.5)) P.barrel(w, cx + 0.5, yz0 + 1, true);
    P.lampPost(w, cx, north ? yz1 - 0.5 : yz0 + 0.5, north ? Math.PI : 0, 'on');
    P.fence(w, x0 + 0.5, north ? z0 + B - 0.3 : z0 + 0.3, x0 + B * 0.35, north ? z0 + B - 0.3 : z0 + 0.3);
  },

  // Small shops and houses with an alley between
  S({ w, rng, x0, z0, B, addBuilding, doorsFor }) {
    const n = rng.int(2, 3);
    const span = (B - 2) / n;
    for (let k = 0; k < n; k++) {
      const bw = span - 2.5;
      const bd = rng.range(8, 10);
      const x = x0 + 1 + span * k + span / 2;
      const top = rng.chance(0.5);
      addBuilding({
        style: 'shop', x, z: top ? z0 + 1 + bd / 2 : z0 + B - 1 - bd / 2, w: bw, d: bd,
        floors: rng.int(1, 2), lootTier: 1, doors: doorsFor([top ? 's' : 'n', top ? 'n' : 's']),
        sign: rng.chance(0.7), signSide: top ? 's' : 'n', lootCount: rng.int(1, 2),
      });
      const oz = top ? z0 + B - 3 : z0 + 3;
      if (rng.chance(0.6)) P.dumpster(w, x + rng.range(-2, 2), oz, rng.range(-0.2, 0.2));
      else P.wreckedCar(w, x, oz, Math.PI / 2 + rng.range(-0.3, 0.3));
    }
  },

  // Rail yard: tracks, wagons, container stacks, a signal hut
  Y({ w, rng, x0, z0, cz, B, addBuilding, doorsFor }) {
    const t1 = z0 + B * 0.32, t2 = z0 + B * 0.62;
    P.railTrack(w, x0 - 4, t1, x0 + B + 4, t1);
    P.railTrack(w, x0 - 4, t2, x0 + B + 4, t2);
    P.wagon(w, x0 + rng.range(6, B - 6), t1, Math.PI / 2);
    if (rng.chance(0.6)) P.wagon(w, x0 + rng.range(5, 9), t2, Math.PI / 2);
    P.container(w, x0 + B - 5, z0 + 4, Math.PI / 2, true);
    P.container(w, x0 + 4, z0 + B - 3.5, Math.PI / 2, rng.chance(0.5));
    addBuilding({
      style: 'shack', x: x0 + B - 5, z: z0 + B - 3.5, w: 5, d: 4, floors: 1, lootTier: 1,
      doors: doorsFor([rng.pick(['w', 'n'])]), lootCount: 1,
    });
    P.barrel(w, x0 + B * 0.5, cz + 1.5, true);
    P.lampPost(w, x0 + B * 0.5, z0 + 1, 0, rng.chance(0.3) ? 'flicker' : 'on');
  },

  // Open lot: scavenger camp, wrecks, rubble, a shack
  '.'({ w, rng, x0, z0, cx, cz, B, addBuilding, doorsFor }) {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + rng.next();
      P.tent(w, cx + Math.cos(a) * 4.5, cz + Math.sin(a) * 4.5, -a);
    }
    P.barrel(w, cx, cz, true);
    P.wreckedCar(w, x0 + 4, z0 + 4, rng.range(0, 3));
    P.rubble(w, x0 + B - 4, z0 + B - 4, 1.2);
    P.jerseyBarrier(w, cx - 7, cz + 7, 0.6);
    P.jerseyBarrier(w, cx + 7, cz - 7, 2.2);
    addBuilding({
      style: 'shack', x: x0 + B - 4.5, z: z0 + 4, w: 5, d: 4.5, floors: 1, lootTier: 1,
      doors: doorsFor([rng.pick(['w', 's'])]), lootCount: 1,
    });
    P.generator(w, cx + 3.5, cz + 2, 0.4);
  },

  // Apartment block, enterable ground floor
  B({ w, rng, x0, z0, cx, cz, B, addBuilding, doorsFor }) {
    const bw = B - rng.range(6, 9), bd = B - rng.range(8, 11);
    addBuilding({
      style: 'block', x: cx, z: cz, w: bw, d: bd, floors: rng.int(3, 5), lootTier: 2,
      doors: doorsFor(rng.shuffle(['n', 's', 'e', 'w']).slice(0, 3)),
      sign: rng.chance(0.3),
    });
    P.dumpster(w, x0 + 2.5, z0 + 1.5, 0);
    if (rng.chance(0.6)) P.wreckedCar(w, x0 + B - 2.2, cz, rng.range(-0.2, 0.2));
  },

  // Tall tower with an enterable lobby
  T({ w, rng, x0, z0, cx, cz, B, addBuilding, doorsFor }) {
    const s = B - rng.range(8, 10);
    addBuilding({
      style: 'tower', x: cx, z: cz, w: s, d: s, floors: rng.int(5, 8), lootTier: 3,
      doors: doorsFor(rng.shuffle(['n', 's', 'e', 'w']).slice(0, 2)), lootCount: 3,
    });
    P.jerseyBarrier(w, x0 + 2, z0 + 2, 0.8);
    P.rubble(w, x0 + B - 2, z0 + B - 2, 1);
  },

  // Plaza: toppled monument, crater, barricades
  P({ w, rng, x0, z0, cx, cz, B }) {
    P.monument(w, cx, cz);
    P.crater(w, cx - 6, cz + 5, 2.4);
    P.wreckedCar(w, cx + 6, cz + 6, rng.range(0, 3));
    P.barrel(w, cx + 6, cz - 5, true);
    for (let k = 0; k < 4; k++) P.jerseyBarrier(w, x0 + 3 + k * 2.8, z0 + 3, Math.PI / 2);
    P.tent(w, x0 + 4, z0 + B - 4, 0.3);
    P.lampPost(w, cx - 4, cz - 4, Math.PI / 4, 'flicker');
  },
};
