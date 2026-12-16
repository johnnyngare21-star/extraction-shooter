// Procedural props. Each takes the world builder `w` (batch, solid(), light helpers,
// rng, materials) and a position/rotation, adds geometry and blocking colliders.

const PI = Math.PI;

export function wreckedCar(w, x, z, rot) {
  const { batch: b, M, rng } = w;
  const body = rng.pick([M.rust, M.metal, M.robotRust]);
  b.boxLocal(body, 1.9, 0.6, 4.2, 0, 0.55, 0, x, z, rot); // lower body
  b.boxLocal(body, 1.7, 0.55, 2.1, 0, 1.12, -0.2, x, z, rot); // cabin
  b.boxLocal(M.glass, 1.72, 0.4, 0.06, 0, 1.12, 0.86, x, z, rot, 0); // windscreen (dark)
  b.boxLocal(M.metalDark, 2.0, 0.2, 0.3, 0, 0.45, 2.1, x, z, rot); // bumper
  b.boxLocal(M.metalDark, 2.0, 0.2, 0.3, 0, 0.45, -2.1, x, z, rot);
  for (const [wx, wz] of [[-0.9, 1.3], [0.9, 1.3], [-0.9, -1.3], [0.9, -1.3]]) {
    if (rng.chance(0.75)) b.cylLocal(M.rubber, 0.36, 0.28, wx, 0.3, wz, x, z, rot, 10, 0, PI / 2);
  }
  if (rng.chance(0.3)) b.boxLocal(M.rust, 1.6, 0.08, 1.4, 0.1, 0.9, 1.4, x, z, rot, rng.range(-0.3, 0.3)); // bonnet askew
  w.solid(x, z, 1.0, 2.15, 0.8, rot);
}

export function jerseyBarrier(w, x, z, rot) {
  const { batch: b, M, rng } = w;
  const mat = rng.chance(0.3) ? M.hazard : M.concrete;
  b.boxLocal(mat, 0.6, 0.35, 2.4, 0, 0.18, 0, x, z, rot);
  b.boxLocal(mat, 0.3, 0.55, 2.4, 0, 0.62, 0, x, z, rot);
  w.solid(x, z, 0.32, 1.2, 0.5, rot);
}

export function crate(w, x, z, rot, size = 1.1) {
  const { batch: b, M, rng } = w;
  const mat = rng.chance(0.5) ? M.wood : M.metal;
  b.box(mat, size, size, size, x, size / 2, z, rot);
  b.box(M.metalDark, size + 0.04, 0.08, size + 0.04, x, size * 0.15, z, rot);
  b.box(M.metalDark, size + 0.04, 0.08, size + 0.04, x, size * 0.85, z, rot);
  w.solid(x, z, size / 2, size / 2, size / 2, rot);
}

export function barrel(w, x, z, burning = false) {
  const { batch: b, M, rng } = w;
  const mat = rng.pick([M.rust, M.robotRust, M.hazard]);
  b.cyl(mat, 0.38, 1.0, x, 0.5, z, 12);
  b.cyl(M.metalDark, 0.4, 0.05, x, 0.25, z, 12);
  b.cyl(M.metalDark, 0.4, 0.05, x, 0.75, z, 12);
  w.solidCyl(x, z, 0.4, 0.5);
  if (burning) {
    b.cyl(M.fire, 0.3, 0.12, x, 1.0, z, 8);
    w.fire(x, 1.4, z);
  }
}

export function barrelCluster(w, x, z) {
  const { rng } = w;
  const n = rng.int(2, 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + rng.next();
    barrel(w, x + Math.cos(a) * 0.55, z + Math.sin(a) * 0.55, false);
  }
}

export function container(w, x, z, rot, stacked = false) {
  const { batch: b, M, rng } = w;
  const mat = rng.pick([M.rust, M.robotRust, M.metal, M.hazard]);
  const h = 2.6;
  const levels = stacked ? 2 : 1;
  for (let l = 0; l < levels; l++) {
    const m = l === 0 ? mat : rng.pick([M.rust, M.metal, M.robotRust]);
    const y = h / 2 + l * h;
    b.boxLocal(m, 2.45, h, 6.1, 0, y, 0, x, z, rot);
    // Corrugation ribs
    for (let i = -2.6; i <= 2.6; i += 0.65) {
      b.boxLocal(M.metalDark, 2.55, h - 0.25, 0.08, 0, y, i, x, z, rot);
    }
  }
  w.solid(x, z, 1.25, 3.05, (h * levels) / 2, rot);
}

export function pallets(w, x, z, rot) {
  const { batch: b, M } = w;
  for (let i = 0; i < 3; i++) {
    b.boxLocal(M.wood, 1.2, 0.14, 1.0, 0, 0.07 + i * 0.15, 0, x, z, rot);
  }
  b.boxLocal(M.tarp, 1.1, 0.6, 0.9, 0, 0.75, 0, x, z, rot);
  w.solid(x, z, 0.6, 0.5, 0.55, rot);
}

export function dumpster(w, x, z, rot) {
  const { batch: b, M } = w;
  b.boxLocal(M.rust, 2.0, 1.2, 1.2, 0, 0.6, 0, x, z, rot);
  b.boxLocal(M.metalDark, 2.1, 0.1, 1.3, 0, 1.25, -0.05, x, z, rot, 0);
  w.solid(x, z, 1.0, 0.6, 0.6, rot);
}

export function rubble(w, x, z, scale = 1) {
  const { batch: b, M, rng } = w;
  const n = rng.int(5, 10);
  for (let i = 0; i < n; i++) {
    const s = rng.range(0.3, 1.0) * scale;
    b.box(
      rng.pick([M.concrete, M.concreteDark, M.brick]),
      s, s * rng.range(0.4, 0.9), s * rng.range(0.6, 1.3),
      x + rng.range(-1.2, 1.2) * scale, s * 0.25, z + rng.range(-1.2, 1.2) * scale,
      rng.range(0, PI), rng.range(-0.4, 0.4), rng.range(-0.4, 0.4),
    );
  }
  // Rebar
  for (let i = 0; i < 3; i++) {
    b.box(M.rust, 0.05, 0.05, rng.range(0.8, 1.8) * scale, x + rng.range(-1, 1), 0.3, z + rng.range(-1, 1), rng.range(0, PI), rng.range(-0.6, 0.6));
  }
  if (scale > 0.9) w.solid(x, z, 0.9 * scale, 0.9 * scale, 0.5 * scale, 0);
}

export function lampPost(w, x, z, rot, state = 'on') {
  const { batch: b, M } = w;
  b.cyl(M.metalDark, 0.09, 6.2, x, 3.1, z, 8);
  b.cyl(M.metalDark, 0.18, 0.4, x, 0.2, z, 8);
  const c = Math.cos(rot), s = Math.sin(rot);
  // Arm reaching over the road
  b.box(M.metalDark, 0.08, 0.08, 1.6, x + s * 0.8, 6.1, z + c * 0.8, rot);
  const hx = x + s * 1.5, hz = z + c * 1.5;
  b.box(M.metalDark, 0.4, 0.14, 0.7, hx, 6.0, hz, rot);
  b.box(state === 'off' ? M.sodiumOff : M.sodium, 0.3, 0.06, 0.55, hx, 5.9, hz, rot);
  w.solidCyl(x, z, 0.15, 3);
  if (state !== 'off') w.lamp(hx, 5.6, hz, state === 'flicker');
}

export function fence(w, x1, z1, x2, z2) {
  const { batch: b, M } = w;
  const dx = x2 - x1, dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const rot = Math.atan2(dx, dz);
  const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
  // Posts
  const n = Math.max(1, Math.round(len / 2.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    b.cyl(M.metalDark, 0.05, 2.2, x1 + dx * t, 1.1, z1 + dz * t, 6);
  }
  // Mesh panel (dark thin box reads as chain-link at this distance) + top rail
  b.boxLocal(M.metalDark, 0.03, 1.9, len, 0, 1.05, 0, mx, mz, rot);
  b.boxLocal(M.rust, 0.06, 0.06, len, 0, 2.15, 0, mx, mz, rot);
  w.solid(mx, mz, 0.1, len / 2, 1.1, rot);
}

export function tent(w, x, z, rot) {
  const { batch: b, M } = w;
  b.boxLocal(M.tarp, 2.2, 0.05, 1.6, 0, 1.0, -0.55, x, z, rot, 0);
  // Two sloped panels
  const c = Math.cos(rot), s = Math.sin(rot);
  b.box(M.tarp, 2.4, 0.04, 1.4, x - s * 0.5, 0.65, z - c * 0.5, rot, -0.75);
  b.box(M.tarp, 2.4, 0.04, 1.4, x + s * 0.5, 0.65, z + c * 0.5, rot, 0.75);
  w.solid(x, z, 1.2, 1.0, 0.6, rot);
}

export function railTrack(w, x1, z1, x2, z2) {
  const { batch: b, M } = w;
  const dx = x2 - x1, dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const rot = Math.atan2(dx, dz);
  const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
  b.boxLocal(M.grime, 3.0, 0.08, len, 0, 0.04, 0, mx, mz, rot); // ballast
  b.boxLocal(M.rust, 0.1, 0.12, len, -0.72, 0.14, 0, mx, mz, rot);
  b.boxLocal(M.rust, 0.1, 0.12, len, 0.72, 0.14, 0, mx, mz, rot);
  for (let t = -len / 2 + 0.4; t < len / 2; t += 0.9) {
    b.boxLocal(M.wood, 2.2, 0.08, 0.3, 0, 0.09, t, mx, mz, rot);
  }
}

export function wagon(w, x, z, rot) {
  const { batch: b, M, rng } = w;
  const mat = rng.pick([M.rust, M.robotRust]);
  b.boxLocal(mat, 2.8, 2.6, 9.0, 0, 2.0, 0, x, z, rot);
  b.boxLocal(M.metalDark, 2.6, 0.5, 9.4, 0, 0.55, 0, x, z, rot);
  for (const wz of [-3.2, -2.2, 2.2, 3.2]) {
    b.cylLocal(M.rubber, 0.42, 0.2, -1.0, 0.42, wz, x, z, rot, 10, 0, PI / 2);
    b.cylLocal(M.rubber, 0.42, 0.2, 1.0, 0.42, wz, x, z, rot, 10, 0, PI / 2);
  }
  // Door
  b.boxLocal(M.metal, 0.08, 2.0, 2.0, 1.42, 1.9, 0, x, z, rot);
  w.solid(x, z, 1.45, 4.6, 1.6, rot);
}

export function shelving(w, x, z, rot, len = 3) {
  const { batch: b, M } = w;
  for (const lz of [-len / 2, len / 2]) {
    b.boxLocal(M.metalDark, 0.08, 2.2, 0.08, -0.4, 1.1, lz, x, z, rot);
    b.boxLocal(M.metalDark, 0.08, 2.2, 0.08, 0.4, 1.1, lz, x, z, rot);
  }
  for (const y of [0.3, 1.0, 1.7, 2.2]) {
    b.boxLocal(M.metal, 0.9, 0.05, len, 0, y, 0, x, z, rot);
  }
  // Junk on shelves
  for (let i = 0; i < 4; i++) {
    const lz = (i / 3 - 0.5) * (len - 0.6);
    b.boxLocal(w.rng.pick([M.wood, M.tarp, M.rust]), 0.6, 0.35, 0.5, 0, 0.5 + (i % 3) * 0.7, lz, x, z, rot);
  }
  w.solid(x, z, 0.45, len / 2, 1.1, rot);
}

export function counter(w, x, z, rot, len = 3) {
  const { batch: b, M } = w;
  b.boxLocal(M.wood, 0.7, 1.0, len, 0, 0.5, 0, x, z, rot);
  b.boxLocal(M.metalDark, 0.8, 0.06, len + 0.1, 0, 1.02, 0, x, z, rot);
  w.solid(x, z, 0.35, len / 2, 0.5, rot);
}

export function table(w, x, z, rot) {
  const { batch: b, M } = w;
  b.boxLocal(M.wood, 1.4, 0.06, 0.8, 0, 0.78, 0, x, z, rot);
  for (const [lx, lz] of [[-0.6, -0.32], [0.6, -0.32], [-0.6, 0.32], [0.6, 0.32]]) {
    b.boxLocal(M.metalDark, 0.06, 0.76, 0.06, lx, 0.38, lz, x, z, rot);
  }
  w.solid(x, z, 0.7, 0.4, 0.4, rot);
}

export function bed(w, x, z, rot) {
  const { batch: b, M } = w;
  b.boxLocal(M.metalDark, 1.0, 0.4, 2.0, 0, 0.2, 0, x, z, rot);
  b.boxLocal(M.clothDark, 0.9, 0.15, 1.9, 0, 0.47, 0, x, z, rot);
  w.solid(x, z, 0.5, 1.0, 0.3, rot);
}

export function generator(w, x, z, rot) {
  const { batch: b, M } = w;
  b.boxLocal(M.hazard, 1.6, 1.1, 1.0, 0, 0.55, 0, x, z, rot);
  b.cylLocal(M.metalDark, 0.08, 1.2, 0.5, 1.6, -0.3, x, z, rot, 6);
  b.boxLocal(M.metalDark, 1.7, 0.1, 1.1, 0, 0.05, 0, x, z, rot);
  w.solid(x, z, 0.8, 0.5, 0.55, rot);
}

export function crater(w, x, z, r) {
  const { batch: b, M, rng } = w;
  b.cyl(M.grime, r, 0.04, x, 0.03, z, 16);
  const n = Math.round(r * 6);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + rng.next() * 0.4;
    const s = rng.range(0.3, 0.7);
    b.box(M.asphalt, s * 1.5, s * 0.4, s, x + Math.cos(a) * r, 0.12, z + Math.sin(a) * r, -a, rng.range(-0.5, 0.5), rng.range(0.2, 0.6));
  }
}

export function monument(w, x, z) {
  const { batch: b, M } = w;
  b.box(M.concrete, 4, 0.8, 4, x, 0.4, z);
  b.box(M.concreteDark, 2.4, 1.2, 2.4, x, 1.4, z);
  // Toppled figure: a slab and broken column
  b.cyl(M.metal, 0.5, 3.5, x + 0.2, 3.6, z, 8, 0, 0.12);
  b.box(M.metal, 1.0, 0.6, 3.2, x + 2.6, 0.5, z + 1.2, 0.7, 0, 0.2);
  w.solid(x, z, 2, 2, 1.5, 0);
  w.solid(x + 2.6, z + 1.2, 0.6, 1.6, 0.4, 0.7);
}

export function skylineBlock(w, x, z, wdt, dep, h) {
  // Distant ruined silhouettes past the map edge; no collision
  const { batch: b, M, rng } = w;
  b.box(M.concreteDark, wdt, h, dep, x, h / 2, z);
  if (rng.chance(0.5)) b.box(M.concreteDark, wdt * 0.6, h * 0.25, dep * 0.6, x + wdt * 0.15, h + h * 0.12, z, 0, 0, rng.range(-0.2, 0.2));
}
