// Navigation: a uniform grid over the world's boxes plus A*, so enemies route around walls and
// through doorways instead of walking straight at their target. PURE LOGIC (no Three.js / DOM).
//
// A cell is blocked when a guard-sized circle centred on it would overlap a wall/prop (the
// "inflated" grid), so any path of free cells is physically walkable. Door slabs are not part of
// the static mask: their cells are remembered separately (`doorAt`) and are blocked while that
// door is closed. The grid is built lazily on the first query and never rebuilt (doors are read
// live), so it costs nothing in tests that never ask for a path.
//
//   const nav = createNavGrid({ world, doors: doors.list, radius, ...config.nav });
//   nav.findPath(from, to, { snap, openDoors }) -> [{x, z}, ...] waypoints (start excluded), [] if
//   already within `snap` of `to`, or null if no way there. `openDoors`: closed doors can be routed
//   through (at a cost) because the walker will open them; otherwise they are walls.
import { circleOverlapsBox, raycast } from './collision.js';

const EPS = 1e-4;
const SQRT2 = Math.SQRT2;

export function createNavGrid({ world, doors = [], radius, cell = 0.25, yMin = 0.3, yMax = 1.8, doorPenalty = 3 }) {
  const half = world.size / 2;
  const n = Math.round(world.size / cell);
  let blocked = null;      // Uint8Array: 1 = a wall/prop is in the way
  let doorAt = null;       // Int16Array: index into `doors` for door-slab cells, else −1
  // A* scratch, reused between queries (stamped, so no clearing).
  const cost = new Float32Array(n * n);
  const parent = new Int32Array(n * n);
  const seen = new Uint32Array(n * n);   // stamp of the last query that touched the cell
  const done = new Uint32Array(n * n);
  let stamp = 0;
  let passClosed = false;   // this query may route through closed doors (guards open them)

  const cellOf = (v) => Math.floor((v + half) / cell);
  const centre = (i) => -half + (i + 0.5) * cell;
  const inRange = (ix, iz) => ix >= 0 && iz >= 0 && ix < n && iz < n;

  function eachCellNear(b, pad, fn) {
    const x0 = Math.max(0, cellOf(b.min.x - pad));
    const x1 = Math.min(n - 1, cellOf(b.max.x + pad));
    const z0 = Math.max(0, cellOf(b.min.z - pad));
    const z1 = Math.min(n - 1, cellOf(b.max.z + pad));
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        if (circleOverlapsBox(centre(ix), centre(iz), radius, b)) fn(iz * n + ix);
      }
    }
  }

  function ensure() {
    if (blocked) return;
    blocked = new Uint8Array(n * n);
    doorAt = new Int16Array(n * n).fill(-1);
    for (const b of world.boxes) {
      if (b.kind === 'door') continue;
      if (b.max.y <= yMin + EPS || b.min.y >= yMax - EPS) continue;   // underfoot (ground) or overhead (roof)
      eachCellNear(b, radius, (i) => { blocked[i] = 1; });
    }
    doors.forEach((d, k) => eachCellNear(d.box, radius, (i) => { doorAt[i] = k; }));
  }

  const doorClosed = (k) => doors[k].open === false;
  const freeIdx = (i) => !blocked[i] && (passClosed || !(doorAt[i] >= 0 && doorClosed(doorAt[i])));
  const isFree = (ix, iz) => inRange(ix, iz) && freeIdx(iz * n + ix);

  // Can a guard walk the straight segment a→b without touching anything the grid blocks?
  function walkable(a, b) {
    return segment(a, b) !== null;
  }

  // The closed doors (indices) the straight segment a→b passes through, or null if it hits
  // something the grid blocks. (Closed doors only count as passable inside a findPath query
  // that allows them.)
  function segment(a, b) {
    ensure();
    const through = new Set();
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(dist / (cell * 0.5)));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const ix = cellOf(a.x + (b.x - a.x) * t);
      const iz = cellOf(a.z + (b.z - a.z) * t);
      if (!isFree(ix, iz)) return null;
      const d = doorAt[iz * n + ix];
      if (d >= 0 && doorClosed(d)) through.add(d);
    }
    return through;
  }

  // The free cell nearest to (x, z) within `rings` cells, as [ix, iz], or null.
  function nearestFree(x, z, rings = 8) {
    const cx = cellOf(x);
    const cz = cellOf(z);
    let best = null;
    let bestD = Infinity;
    for (let dz = -rings; dz <= rings; dz++) {
      for (let dx = -rings; dx <= rings; dx++) {
        if (!isFree(cx + dx, cz + dz)) continue;
        const d = Math.hypot(centre(cx + dx) - x, centre(cz + dz) - z);
        if (d < bestD) { bestD = d; best = [cx + dx, cz + dz]; }
      }
    }
    return best;
  }

  // Free cells within `snap` metres of `to` that have a clear line to it (a room on the far side
  // of a wall doesn't count as "there"). Door slabs are ignored for that line.
  function goalCells(to, snap) {
    const out = new Set();
    const reach = Math.ceil(snap / cell);
    const tx = cellOf(to.x);
    const tz = cellOf(to.z);
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const ix = tx + dx;
        const iz = tz + dz;
        if (!isFree(ix, iz)) continue;
        const px = centre(ix);
        const pz = centre(iz);
        const d = Math.hypot(to.x - px, to.z - pz);
        if (d > snap) continue;
        if (d > 0.3) {
          const hit = raycast(world, { x: px, y: 1, z: pz }, { x: (to.x - px) / d, y: 0, z: (to.z - pz) / d }, d);
          if (hit && hit.box.kind !== 'door' && hit.t < d - 0.3) continue;
        }
        out.add(iz * n + ix);
      }
    }
    return out;
  }

  // Binary min-heap of [f, index].
  function heap() {
    const f = [];
    const v = [];
    return {
      get size() { return f.length; },
      push(fv, iv) {
        let i = f.length;
        f.push(fv); v.push(iv);
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (f[p] <= f[i]) break;
          [f[p], f[i]] = [f[i], f[p]]; [v[p], v[i]] = [v[i], v[p]];
          i = p;
        }
      },
      pop() {
        const top = v[0];
        const lf = f.pop();
        const lv = v.pop();
        if (f.length) {
          f[0] = lf; v[0] = lv;
          let i = 0;
          for (;;) {
            const l = 2 * i + 1;
            const r = l + 1;
            let m = i;
            if (l < f.length && f[l] < f[m]) m = l;
            if (r < f.length && f[r] < f[m]) m = r;
            if (m === i) break;
            [f[m], f[i]] = [f[i], f[m]]; [v[m], v[i]] = [v[i], v[m]];
            i = m;
          }
        }
        return top;
      },
    };
  }

  function findPath(from, to, opts = {}) {
    passClosed = !!opts.openDoors;
    try {
      return search(from, to, opts.snap ?? 1);
    } finally {
      passClosed = false;
    }
  }

  function search(from, to, snap) {
    ensure();
    let sx = cellOf(from.x);
    let sz = cellOf(from.z);
    if (!isFree(sx, sz)) {
      const near = nearestFree(from.x, from.z);
      if (!near) return null;
      [sx, sz] = near;
    }
    const start = sz * n + sx;
    const goals = goalCells(to, snap);
    if (goals.size === 0) return null;
    if (goals.has(start)) return [];

    stamp += 1;
    const open = heap();
    const h = (i) => Math.max(0, Math.hypot(centre(i % n) - to.x, centre((i / n) | 0) - to.z) - snap);
    cost[start] = 0; parent[start] = -1; seen[start] = stamp;
    open.push(h(start), start);
    let reached = -1;
    while (open.size) {
      const cur = open.pop();
      if (done[cur] === stamp) continue;
      done[cur] = stamp;
      if (goals.has(cur)) { reached = cur; break; }
      const cx = cur % n;
      const cz = (cur / n) | 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (!isFree(nx, nz)) continue;
          if (dx && dz && !(isFree(cx + dx, cz) && isFree(cx, cz + dz))) continue;   // no cutting corners
          const ni = nz * n + nx;
          if (done[ni] === stamp) continue;
          const c = cost[cur] + (dx && dz ? SQRT2 : 1) * cell + (doorAt[ni] >= 0 && doorClosed(doorAt[ni]) ? doorPenalty / 4 : 0);
          if (seen[ni] !== stamp || c < cost[ni]) {
            seen[ni] = stamp; cost[ni] = c; parent[ni] = cur;
            open.push(c + h(ni), ni);
          }
        }
      }
    }
    if (reached < 0) return null;

    const cells = [];
    for (let i = reached; i !== -1; i = parent[i]) cells.push({ x: centre(i % n), z: centre((i / n) | 0), door: doorAt[i] >= 0 && doorClosed(doorAt[i]) ? doorAt[i] : -1 });
    cells.reverse();                         // start cell … goal cell
    // Finish on the exact target when it is open floor (the goal cell can be up to `snap` short of it).
    const last = cells[cells.length - 1];
    if (isFree(cellOf(to.x), cellOf(to.z)) && Math.hypot(to.x - last.x, to.z - last.z) > 0.05) cells.push({ x: to.x, z: to.z });

    // String-pull: from where we stand, jump to the farthest cell we can walk to in a straight line,
    // but never through a closed door the A* route did not itself go through (it chose its way
    // round a door on purpose).
    const out = [];
    let at = { x: from.x, z: from.z };
    let i = 0;
    const shortcutOk = (from_, j) => {
      const crossed = segment(from_, cells[j]);
      if (!crossed) return false;
      for (const d of crossed) {
        let used = false;
        for (let k = i; k <= j && !used; k++) used = cells[k].door === d;
        if (!used) return false;
      }
      return true;
    };
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !shortcutOk(at, j)) j -= 1;
      out.push({ x: cells[j].x, z: cells[j].z });
      at = cells[j];
      i = j;
    }
    return out;
  }

  return { cell, radius, findPath, walkable, nearestFree, isFree: (x, z) => { ensure(); return isFree(cellOf(x), cellOf(z)); } };
}
