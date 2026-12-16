// Grid navigation for enemies. Obstacles from the map are rasterised into a
// walkability grid (inflated by agent radius), then A* finds paths which are
// string-pulled into a few straight waypoints.

const CELL = 0.5;

export function createNavigation(map) {
  const half = map.half + 1;
  const size = Math.ceil((half * 2) / CELL);
  const grids = new Map();

  function rasterise(inflate) {
    const g = new Uint8Array(size * size); // 0 walkable, 1 blocked
    for (const o of map.obstacles) {
      const x0 = toCell(o.minX - inflate), x1 = toCell(o.maxX + inflate);
      const z0 = toCell(o.minZ - inflate), z1 = toCell(o.maxZ + inflate);
      for (let z = Math.max(0, z0); z <= Math.min(size - 1, z1); z++) {
        for (let x = Math.max(0, x0); x <= Math.min(size - 1, x1); x++) g[z * size + x] = 1;
      }
    }
    // Map border
    const edge = Math.ceil(inflate / CELL) + 1;
    for (let i = 0; i < size; i++) {
      for (let k = 0; k < edge; k++) {
        g[k * size + i] = 1;
        g[(size - 1 - k) * size + i] = 1;
        g[i * size + k] = 1;
        g[i * size + size - 1 - k] = 1;
      }
    }
    return g;
  }

  function toCell(v) {
    return Math.floor((v + half) / CELL);
  }
  function toWorld(c) {
    return c * CELL - half + CELL / 2;
  }

  function grid(radius) {
    const key = radius > 0.7 ? 'large' : 'small';
    if (!grids.has(key)) grids.set(key, rasterise(key === 'large' ? 1.0 : 0.45));
    return grids.get(key);
  }

  function walkable(g, cx, cz) {
    return cx >= 0 && cz >= 0 && cx < size && cz < size && g[cz * size + cx] === 0;
  }

  // Bresenham-style supercover line check over the grid
  function clearLine(g, ax, az, bx, bz) {
    let x0 = toCell(ax), z0 = toCell(az);
    const x1 = toCell(bx), z1 = toCell(bz);
    const dx = Math.abs(x1 - x0), dz = Math.abs(z1 - z0);
    const sx = x0 < x1 ? 1 : -1, sz = z0 < z1 ? 1 : -1;
    let err = dx - dz;
    let n = dx + dz + 1;
    while (n-- > 0) {
      if (!walkable(g, x0, z0)) return false;
      const e2 = 2 * err;
      if (e2 > -dz) {
        err -= dz;
        x0 += sx;
      } else {
        err += dx;
        z0 += sz;
      }
    }
    return true;
  }

  function nearestWalkable(g, cx, cz) {
    if (walkable(g, cx, cz)) return [cx, cz];
    for (let r = 1; r < 12; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          if (walkable(g, cx + dx, cz + dz)) return [cx + dx, cz + dz];
        }
      }
    }
    return null;
  }

  // Reused A* buffers
  const gScore = new Float32Array(size * size);
  const came = new Int32Array(size * size);
  const stamp = new Uint32Array(size * size);
  const closed = new Uint32Array(size * size);
  let run = 0;
  const heap = [];
  const fOf = new Float32Array(size * size);

  function push(i) {
    heap.push(i);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (fOf[heap[p]] <= fOf[heap[k]]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  }
  function pop() {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && fOf[heap[l]] < fOf[heap[m]]) m = l;
        if (r < heap.length && fOf[heap[r]] < fOf[heap[m]]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  }

  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

  function findPath(ax, az, bx, bz, radius, maxIter = 7000) {
    const g = grid(radius);
    if (clearLine(g, ax, az, bx, bz)) return [{ x: bx, z: bz }];
    const s = nearestWalkable(g, toCell(ax), toCell(az));
    const t = nearestWalkable(g, toCell(bx), toCell(bz));
    if (!s || !t) return null;
    run++;
    heap.length = 0;
    const si = s[1] * size + s[0];
    const ti = t[1] * size + t[0];
    stamp[si] = run;
    gScore[si] = 0;
    came[si] = -1;
    fOf[si] = heur(s[0], s[1], t[0], t[1]);
    push(si);
    let iter = 0;
    let best = si, bestH = Infinity;
    while (heap.length && iter++ < maxIter) {
      const cur = pop();
      if (cur === ti) {
        best = ti;
        break;
      }
      if (closed[cur] === run) continue;
      closed[cur] = run;
      const cx = cur % size, cz = (cur / size) | 0;
      const h = heur(cx, cz, t[0], t[1]);
      if (h < bestH) {
        bestH = h;
        best = cur;
      }
      for (const [dx, dz, cost] of DIRS) {
        const nx = cx + dx, nz = cz + dz;
        if (!walkable(g, nx, nz)) continue;
        if (dx && dz && (!walkable(g, cx + dx, cz) || !walkable(g, cx, cz + dz))) continue; // no corner cutting
        const ni = nz * size + nx;
        const ng = gScore[cur] + cost;
        if (stamp[ni] !== run || ng < gScore[ni]) {
          stamp[ni] = run;
          gScore[ni] = ng;
          came[ni] = cur;
          fOf[ni] = ng + heur(nx, nz, t[0], t[1]);
          push(ni);
        }
      }
    }
    // Walk back (to target or the closest reachable cell)
    const cells = [];
    for (let c = best; c !== -1; c = came[c]) cells.push(c);
    cells.reverse();
    const pts = cells.map((c) => ({ x: toWorld(c % size), z: toWorld((c / size) | 0) }));
    if (best === ti) pts.push({ x: bx, z: bz });
    // String-pull: greedily extend each straight segment as far as it stays clear.
    // Forward scanning keeps this linear in path length.
    const out = [];
    let anchor = { x: ax, z: az };
    let i = 0;
    while (i < pts.length) {
      let j = i;
      while (j + 1 < pts.length && clearLine(g, anchor.x, anchor.z, pts[j + 1].x, pts[j + 1].z)) j++;
      out.push(pts[j]);
      anchor = pts[j];
      i = j + 1;
    }
    return out;
  }

  function heur(ax, az, bx, bz) {
    const dx = Math.abs(ax - bx), dz = Math.abs(az - bz);
    return dx + dz + (1.414 - 2) * Math.min(dx, dz);
  }

  return {
    findPath,
    isWalkable(x, z, radius = 0.4) {
      return walkable(grid(radius), toCell(x), toCell(z));
    },
    clear(ax, az, bx, bz, radius = 0.4) {
      return clearLine(grid(radius), ax, az, bx, bz);
    },
  };
}
