import * as THREE from 'three';
import { Batch } from '../render/batch.js';
import * as P from './props.js';

// Axis-aligned buildings with real doorways and interiors. Each building has a
// "lower" group (walls, scaled down for cutaway) and an "upper" group (floors above,
// roof) that is hidden when the player is inside or the building blocks the view.

const T = 0.35; // wall thickness

const STYLES = {
  warehouse: { storey: 4.8, door: 3.4, doorH: 3.6, wall: 'corrugated', trim: 'rust', roof: 'rust' },
  shop: { storey: 3.3, door: 2.2, doorH: 2.5, wall: 'brick', trim: 'concreteDark', roof: 'concreteDark' },
  block: { storey: 3.2, door: 2.2, doorH: 2.5, wall: 'brick', trim: 'concrete', roof: 'concreteDark' },
  tower: { storey: 3.4, door: 2.6, doorH: 2.8, wall: 'concrete', trim: 'concreteDark', roof: 'concreteDark' },
  shack: { storey: 2.7, door: 2.2, doorH: 2.3, wall: 'rust', trim: 'metalDark', roof: 'corrugated' },
};

export function buildBuilding(w, def) {
  const { M, rng } = w;
  const st = STYLES[def.style];
  const H = st.storey;
  const floors = def.floors ?? 1;
  const { x: cx, z: cz } = def;
  const hw = def.w / 2, hd = def.d / 2;
  const wallMat = M[def.wallMat ?? st.wall];
  const trimMat = M[st.trim];

  const group = new THREE.Group();
  const lower = new THREE.Group();
  const upper = new THREE.Group();
  group.add(lower, upper);
  w.root.add(group);

  const lb = new Batch();
  const ub = new Batch();

  // Doors: [{side, t (0..1 along side), width}]
  const doors = def.doors.map((d) => ({ ...d, width: d.width ?? st.door }));
  const doorWorld = [];

  const sides = {
    n: { ax: 'x', fixed: cz - hd, len: def.w, from: cx - hw, out: -1 },
    s: { ax: 'x', fixed: cz + hd, len: def.w, from: cx - hw, out: 1 },
    w: { ax: 'z', fixed: cx - hw, len: def.d, from: cz - hd, out: -1 },
    e: { ax: 'z', fixed: cx + hw, len: def.d, from: cz - hd, out: 1 },
  };

  const wallBox = (batch, mat, side, a, b, y0, y1, offset = 0, thick = T) => {
    const s = sides[side];
    const len = b - a;
    if (len <= 0.01) return;
    const mid = s.from + (a + b) / 2;
    const y = (y0 + y1) / 2, h = y1 - y0;
    const f = s.fixed - s.out * (T / 2) + s.out * offset;
    if (s.ax === 'x') batch.box(mat, len, h, thick, mid, y, f);
    else batch.box(mat, thick, h, len, f, y, mid);
  };

  for (const key of Object.keys(sides)) {
    const s = sides[key];
    const ds = doors
      .filter((d) => d.side === key)
      .map((d) => {
        const c = THREE.MathUtils.clamp(d.t * s.len, d.width / 2 + 0.6, s.len - d.width / 2 - 0.6);
        return { a: c - d.width / 2, b: c + d.width / 2, c };
      })
      .sort((p, q) => p.a - q.a);

    // Solid segments between doors
    let cursor = 0;
    const segs = [];
    for (const d of ds) {
      segs.push([cursor, d.a]);
      cursor = d.b;
      const wx = s.ax === 'x' ? s.from + d.c : s.fixed;
      const wz = s.ax === 'x' ? s.fixed : s.from + d.c;
      doorWorld.push({ x: wx, z: wz, side: key, out: s.out, ax: s.ax, width: d.b - d.a });
      // Lintel above the door, door frame and a hazard-striped kickplate on warehouses
      wallBox(lb, wallMat, key, d.a, d.b, st.doorH, H, 0);
      wallBox(lb, trimMat, key, d.a - 0.12, d.a, 0, st.doorH, 0.05, T + 0.1);
      wallBox(lb, trimMat, key, d.b, d.b + 0.12, 0, st.doorH, 0.05, T + 0.1);
      if (def.style === 'warehouse') wallBox(lb, M.metalDark, key, d.a, d.b, st.doorH - 0.5, st.doorH, 0.08, 0.2);
    }
    segs.push([cursor, s.len]);

    for (const [a, b] of segs) {
      if (b - a < 0.05) continue;
      wallBox(lb, wallMat, key, a, b, 0, H);
      // Collider + nav obstacle
      const mid = s.from + (a + b) / 2;
      const f = s.fixed - s.out * (T / 2);
      if (s.ax === 'x') w.solidBox(mid, f, (b - a) / 2, T / 2, H / 2, H / 2);
      else w.solidBox(f, mid, T / 2, (b - a) / 2, H / 2, H / 2);
      // Ground-floor windows (dark insets) on longer segments
      if (b - a > 2.4) {
        for (let p = a + 1.2; p < b - 1.0; p += 2.6) {
          const boarded = rng.chance(0.35);
          wallBox(lb, boarded ? M.wood : M.windowDark, key, p, p + 1.2, 1.1, 2.3, 0.04, T + 0.06);
          wallBox(lb, trimMat, key, p - 0.08, p + 1.28, 1.0, 1.1, 0.07, T + 0.14); // sill
        }
      }
    }
    // Grime band at the foot of the wall
    wallBox(lb, M.grime, key, 0, s.len, 0, 0.5, 0.02, T + 0.04);

    // Upper floors (visual only, never entered)
    for (let f = 1; f < floors; f++) {
      const y0 = f * H;
      wallBox(ub, wallMat, key, 0, s.len, y0, y0 + H);
      wallBox(ub, trimMat, key, 0, s.len, y0 - 0.1, y0 + 0.12, 0.06, T + 0.12); // floor band
      for (let p = 0.9; p < s.len - 1.4; p += 2.4) {
        const r = rng.next();
        const mat = def.style === 'tower' && r < 0.12 ? M.windowLit : r < 0.25 ? M.wood : r < 0.3 ? null : M.windowDark;
        if (mat) wallBox(ub, mat, key, p, p + 1.3, y0 + 1.0, y0 + 2.5, 0.04, T + 0.06);
      }
    }
  }

  const totalH = floors * H;
  // Roof slab, parapet and rooftop clutter
  const roofMat = M[st.roof];
  ub.box(roofMat, def.w, 0.3, def.d, cx, totalH + 0.15, cz);
  if (floors > 1) {
    // Ceiling cap over the ground floor so upper storeys don't look hollow from street level
    ub.box(M.concreteDark, def.w - 0.1, 0.2, def.d - 0.1, cx, H + 0.1, cz);
  }
  const pH = 0.6;
  ub.box(trimMat, def.w + 0.2, pH, 0.3, cx, totalH + pH / 2 + 0.3, cz - hd);
  ub.box(trimMat, def.w + 0.2, pH, 0.3, cx, totalH + pH / 2 + 0.3, cz + hd);
  ub.box(trimMat, 0.3, pH, def.d, cx - hw, totalH + pH / 2 + 0.3, cz);
  ub.box(trimMat, 0.3, pH, def.d, cx + hw, totalH + pH / 2 + 0.3, cz);
  const units = Math.floor((def.w * def.d) / 60);
  for (let i = 0; i < units; i++) {
    const ux = cx + rng.range(-hw + 1.5, hw - 1.5);
    const uz = cz + rng.range(-hd + 1.5, hd - 1.5);
    if (rng.chance(0.4)) {
      ub.cyl(M.rust, 1.0, 1.8, ux, totalH + 1.4, uz, 12); // water tank
      ub.cyl(M.metalDark, 0.08, 0.8, ux + 0.6, totalH + 0.5, uz + 0.6, 6);
    } else {
      ub.box(M.metal, rng.range(1, 2), 0.9, rng.range(1, 1.6), ux, totalH + 0.75, uz); // vent unit
    }
  }
  if (def.style === 'warehouse') {
    // Skylight frames and roof ribs
    for (let p = -hw + 2; p < hw - 1; p += 3) ub.box(M.metalDark, 0.15, 0.2, def.d, cx + p, totalH + 0.35, cz);
  }

  // Interior floor slab (lower group so it stays when the roof is hidden)
  lb.box(M.concreteDark, def.w - T * 2, 0.06, def.d - T * 2, cx, 0.03, cz);

  // Shop awnings and signboards over doors (painted rust panels, no neon)
  for (const d of doorWorld) {
    if (def.style === 'shop' || def.style === 'block') {
      const ox = d.ax === 'z' ? d.out * 0.9 : 0;
      const oz = d.ax === 'x' ? d.out * 0.9 : 0;
      const along = d.ax === 'x';
      lb.box(M.tarp, along ? d.width + 1 : 1.6, 0.08, along ? 1.6 : d.width + 1, d.x + ox, st.doorH + 0.35, d.z + oz, 0, along ? d.out * 0.25 : 0, along ? 0 : -d.out * 0.25);
    }
  }
  if (def.sign) {
    const s = sides[def.signSide ?? 's'];
    const len = Math.min(s.len - 2, 6);
    const off = (s.len - len) / 2;
    wallBox(lb, M.rust, def.signSide ?? 's', off, off + len, H - 0.9, H - 0.15, 0.15, 0.12);
  }

  const lowerMeshes = lb.build(lower);
  ub.build(upper);

  // Interior: furniture and loot spots placed without blocking doors
  const inner = { minX: cx - hw + T, maxX: cx + hw - T, minZ: cz - hd + T, maxZ: cz + hd - T };
  const occupied = [];
  for (const d of doorWorld) {
    const r = d.width / 2 + 1.6;
    occupied.push({ minX: d.x - r, maxX: d.x + r, minZ: d.z - r, maxZ: d.z + r });
  }
  const lootSpots = [];
  furnish(w, def, inner, occupied, lootSpots);

  const building = {
    id: def.id,
    style: def.style,
    group,
    lower,
    upper,
    lowerMeshes,
    bounds: { minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd },
    inner,
    height: totalH,
    doors: doorWorld,
    lootTier: def.lootTier ?? 1,
    cut: 0,
    cutTarget: 0,
  };
  for (const s of lootSpots) s.building = building;
  w.lootSpots.push(...lootSpots);
  return building;
}

function overlaps(r, list) {
  for (const o of list) {
    if (r.minX < o.maxX && r.maxX > o.minX && r.minZ < o.maxZ && r.maxZ > o.minZ) return true;
  }
  return false;
}

// Try to find a free rectangle of size (sx, sz) inside `inner`, optionally hugging a wall
function findSpot(rng, inner, occupied, sx, sz, wall = false, tries = 30) {
  for (let i = 0; i < tries; i++) {
    let x, z;
    if (wall) {
      const side = rng.int(0, 3);
      if (side < 2) {
        x = rng.range(inner.minX + sx / 2 + 0.1, inner.maxX - sx / 2 - 0.1);
        z = side === 0 ? inner.minZ + sz / 2 + 0.1 : inner.maxZ - sz / 2 - 0.1;
      } else {
        z = rng.range(inner.minZ + sz / 2 + 0.1, inner.maxZ - sz / 2 - 0.1);
        x = side === 2 ? inner.minX + sx / 2 + 0.1 : inner.maxX - sx / 2 - 0.1;
      }
    } else {
      x = rng.range(inner.minX + sx / 2 + 1.2, inner.maxX - sx / 2 - 1.2);
      z = rng.range(inner.minZ + sz / 2 + 1.2, inner.maxZ - sz / 2 - 1.2);
    }
    // Keep a walking margin around furniture
    const r = { minX: x - sx / 2 - 0.6, maxX: x + sx / 2 + 0.6, minZ: z - sz / 2 - 0.6, maxZ: z + sz / 2 + 0.6 };
    if (Number.isNaN(x) || Number.isNaN(z)) continue;
    if (!overlaps(r, occupied)) {
      occupied.push(r);
      return { x, z, wallSide: wall ? nearestWall(inner, x, z) : null };
    }
  }
  return null;
}

function nearestWall(inner, x, z) {
  const d = [z - inner.minZ, inner.maxZ - z, x - inner.minX, inner.maxX - x];
  const i = d.indexOf(Math.min(...d));
  return ['n', 's', 'w', 'e'][i];
}

const faceRot = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };

function furnish(w, def, inner, occupied, lootSpots) {
  const { rng } = w;
  const area = (inner.maxX - inner.minX) * (inner.maxZ - inner.minZ);
  const lootCount = def.lootCount ?? Math.max(1, Math.round(area / 45));

  const put = (fn, sx, sz, wall, rotFromWall = true) => {
    const s = findSpot(rng, inner, occupied, sx, sz, wall);
    if (!s) return null;
    const rot = wall && rotFromWall ? faceRot[s.wallSide] : (rng.int(0, 1) * Math.PI) / 2;
    fn(w, s.x, s.z, rot);
    return s;
  };

  // Loot spots first so they get wall positions
  for (let i = 0; i < lootCount; i++) {
    const s = findSpot(rng, inner, occupied, 1.2, 1.2, true);
    if (s) lootSpots.push({ x: s.x, z: s.z, rot: faceRot[s.wallSide], tier: def.lootTier ?? 1 });
  }

  switch (def.style) {
    case 'warehouse': {
      const rows = Math.floor((inner.maxX - inner.minX) / 5);
      for (let i = 0; i < rows; i++) put((w2, x, z) => P.shelving(w2, x, z, 0, 4), 1.0, 4.2, false);
      for (let i = 0; i < 3; i++) put(P.pallets, 1.3, 1.1, false);
      put(P.generator, 1.7, 1.1, true);
      for (let i = 0; i < 2; i++) put((w2, x, z) => P.crate(w2, x, z, rng.range(0, 1)), 1.2, 1.2, false);
      put((w2, x, z) => P.barrelCluster(w2, x, z), 1.8, 1.8, true);
      break;
    }
    case 'shop':
      put((w2, x, z, r) => P.counter(w2, x, z, r + Math.PI / 2, 2.6), 2.8, 2.8, false, false);
      put((w2, x, z, r) => P.shelving(w2, x, z, r + Math.PI / 2, 2.5), 2.6, 1.0, true);
      put(P.table, 1.5, 1.5, false);
      if (rng.chance(0.5)) put((w2, x, z) => P.rubble(w2, x, z, 0.6), 1.6, 1.6, false);
      break;
    case 'block':
      for (let i = 0; i < 2; i++) put(P.bed, 1.2, 2.1, true);
      put(P.table, 1.5, 1.5, false);
      put((w2, x, z, r) => P.shelving(w2, x, z, r + Math.PI / 2, 2.0), 2.1, 1.0, true);
      if (rng.chance(0.6)) put((w2, x, z) => P.rubble(w2, x, z, 0.7), 1.8, 1.8, false);
      break;
    case 'tower':
      put((w2, x, z, r) => P.counter(w2, x, z, r, 4), 4.2, 4.2, false, false);
      put((w2, x, z) => P.rubble(w2, x, z, 1), 2.4, 2.4, false);
      put((w2, x, z) => P.crate(w2, x, z, 0.3), 1.2, 1.2, false);
      put(P.table, 1.5, 1.5, false);
      break;
    case 'shack':
      put(P.bed, 1.2, 2.1, true);
      if (rng.chance(0.5)) put((w2, x, z) => P.crate(w2, x, z, 0.2, 0.9), 1.0, 1.0, false);
      break;
  }
}

// Smoothly cut away buildings the player is inside or hidden behind
export function updateCutaway(buildings, px, pz, dt) {
  for (const b of buildings) {
    const bb = b.bounds;
    const inside = px > bb.minX && px < bb.maxX && pz > bb.minZ && pz < bb.maxZ;
    // Camera sits south (+z) of the player: anything overlapping the strip between
    // them, and tall enough to hide the player, gets cut.
    const reach = Math.min(16, 4 + b.height * 0.55);
    const blocks = px > bb.minX - 1.2 && px < bb.maxX + 1.2 && bb.minZ > pz && bb.minZ < pz + reach;
    // Tall buildings right beside the camera fill the screen edge: cut those too
    let nearTall = false;
    if (b.height > 9) {
      const cz = pz + 7;
      const dx = Math.max(bb.minX - px, 0, px - bb.maxX);
      const dz = Math.max(bb.minZ - cz, 0, cz - bb.maxZ);
      nearTall = Math.hypot(dx, dz) < 7 + Math.min(10, b.height * 0.25);
    }
    b.cutTarget = inside || blocks || nearTall ? 1 : 0;
    b.cut += (b.cutTarget - b.cut) * Math.min(1, dt * 8);
    const sy = 1 - b.cut * 0.72;
    b.lower.scale.y = sy;
    b.upper.visible = b.cut < 0.05;
  }
}
