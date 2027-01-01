// Navigation: a uniform grid over the world's boxes plus A*, so enemies route around walls and
// through doorways instead of walking straight at their target. PURE LOGIC (no Three.js / DOM).
//
// There is one grid LAYER per floor (world.floors). A cell is free on a layer when there is floor
// within a step of that level under it and a guard-sized circle centred on it would not overlap a
// wall/prop (the "inflated" grid), so any path of free cells is physically walkable. Door slabs
// are not part of the static mask: their cells are remembered separately (`doorAt`) and are
// blocked while that door is closed. An OPEN door's leaf sticks out into the room: the cells it
// covers there (not its own doorway) are blocked for as long as it stands open, so routes go
// round a leaf lying across a walkway or another doorway instead of into it. Each flight of stairs (world.stairs) LINKS the cell at its
// lower landing to the cell at its upper landing, and A* searches across layers through those
// links. The grid is built lazily on the first query and never rebuilt (doors are read live), so
// it costs nothing in tests that never ask for a path.
//
//   const nav = createNavGrid({ world, doors: doors.list, radius, ...config.nav });
//   nav.findPath(from, to, { snap, openDoors }) -> [{x, y, z}, ...] waypoints (start excluded), [] if
//   already within `snap` of `to`, or null if no way there. `openDoors`: closed doors can be routed
//   through (at a cost) because the walker will open them; otherwise they are walls.
//
// Points are { x, y?, z }: `y` is anywhere from the feet up to head height (a sound, a sighting);
// the ground under the point decides its floor. No `y` means y = 0. A flight is always crossed as
// two waypoints, one landing then the other, in a straight line up the middle.
import type { Box, Vec3, XZ } from '../types/common.ts';
import type {
  DoorRecord,
  NavFindPathOptions,
  NavGrid,
  NavLocation,
  NavPoint,
  NavWaypoint,
  WorldData,
} from '../types/world.ts';
import { circleOverlapsBox, raycast, supportHeight } from './collision.ts';

const EPS = 1e-4;
const SQRT2 = Math.SQRT2;

export interface CreateNavGridOptions {
  world: Pick<WorldData, 'boxes' | 'size' | 'floors' | 'stairs'> & Partial<Pick<WorldData, 'staticBoxes' | 'dynamicBoxes'>>;
  doors?: DoorRecord[];
  radius: number;
  cell?: number;
  yMin?: number;
  yMax?: number;
  doorPenalty?: number;
}

interface StairLink {
  to: number;
  cost: number;
  flight: number;
}

interface StairLandings {
  lower: number;
  upper: number;
}

interface PathCell {
  x: number;
  z: number;
  door: number;
}

interface SeedNode {
  node: number;
  cost: number;
}

export function createNavGrid({
  world, doors = [], radius, cell = 0.25, yMin = 0.3, yMax = 1.8, doorPenalty = 3,
}: CreateNavGridOptions): NavGrid {
  const half = world.size / 2;
  const n = Math.round(world.size / cell);
  const N = n * n;
  const floors = world.floors?.length ? world.floors : [{ floor: 0, y: 0 }];
  const flights = world.stairs ?? [];
  const layers = floors.length;
  let blocked: Uint8Array | null = null;      // Uint8Array per layer: 1 = no floor here, or a wall/prop is in the way
  let doorAt: Int16Array | null = null;       // Int16Array per layer: door index for door-slab cells, −1 none, −2 multiple (see multiDoorAt)
  let multiDoorAt: Map<number, number[]> | null = null;   // overlapping door-slab cells: node -> every door index covering it
  let leaf: Uint8Array | null = null;         // Uint8Array per layer: how many open door leaves cover the node
  const leafState: { key: number; nodes: number[] }[] = doors.map(() => ({ key: 0, nodes: [] }));   // what each door last blocked
  let links: Map<number, StairLink[]> | null = null;        // Map: node -> [{ to, cost, flight }] (stairs)
  let landings: (StairLandings | null)[] | null = null;     // per flight: { lower, upper } nodes, or null if a landing is walled in
  // A* scratch, reused between queries (stamped, so no clearing).
  const cost = new Float32Array(layers * N);
  const parent = new Int32Array(layers * N);
  const seen = new Uint32Array(layers * N);   // stamp of the last query that touched the node
  const done = new Uint32Array(layers * N);
  let stamp = 0;
  let passClosed = false;   // this query may route through closed doors (guards open them)

  const cellOf = (v: number): number => Math.floor((v + half) / cell);
  const centre = (i: number): number => -half + (i + 0.5) * cell;
  const inRange = (ix: number, iz: number): boolean => ix >= 0 && iz >= 0 && ix < n && iz < n;
  const layerOf = (node: number): number => (node / N) | 0;
  const xOf = (node: number): number => centre((node % N) % n);
  const zOf = (node: number): number => centre(((node % N) / n) | 0);

  function eachCellNear(b: Box, pad: number, fn: (i: number) => void): void {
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

  // Cells whose centre is over the box.
  function eachCellOver(b: Box, fn: (i: number) => void): void {
    const x0 = Math.max(0, Math.ceil((b.min.x + half) / cell - 0.5));
    const x1 = Math.min(n - 1, Math.floor((b.max.x + half) / cell - 0.5));
    const z0 = Math.max(0, Math.ceil((b.min.z + half) / cell - 0.5));
    const z1 = Math.min(n - 1, Math.floor((b.max.z + half) / cell - 0.5));
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) fn(iz * n + ix);
  }

  function ensure(): void {
    if (blocked) return;
    blocked = new Uint8Array(layers * N).fill(1);
    doorAt = new Int16Array(layers * N).fill(-1);
    multiDoorAt = new Map();
    leaf = new Uint8Array(layers * N);
    const staticBoxes = world.staticBoxes ?? world.boxes;
    floors.forEach(({ y }, k) => {
      const base = k * N;
      const inBand = (b: Box): boolean => b.max.y > y + yMin + EPS && b.min.y < y + yMax - EPS;
      // Floor: any box whose top is within a step of this level.
      for (const b of staticBoxes) {
        if (b.kind !== 'door' && Math.abs(b.max.y - y) <= yMin + EPS) eachCellOver(b, (i) => { blocked![base + i] = 0; });
      }
      // Walls and props in the body band (underfoot and overhead boxes don't count).
      for (const b of staticBoxes) {
        if (b.kind !== 'door' && inBand(b)) eachCellNear(b, radius, (i) => { blocked![base + i] = 1; });
      }
      doors.forEach((d, j) => {
        if (!inBand(d.box)) return;
        eachCellNear(d.box, radius, (i) => {
          const node = base + i;
          const at = doorAt![node];
          if (at === -1) doorAt![node] = j;
          else if (at >= 0 && at !== j) {
            multiDoorAt!.set(node, [at, j]);
            doorAt![node] = -2;
          } else if (at === -2) {
            const list = multiDoorAt!.get(node)!;
            if (!list.includes(j)) list.push(j);
          }
        });
      });
    });

    links = new Map();
    // Landings are chosen from the static mask: a shut door nearby must not move them.
    const allowed = passClosed;
    passClosed = true;
    const link = (from: number, to: number, length: number, flight: number): void => {
      if (!links!.has(from)) links!.set(from, []);
      links!.get(from)!.push({ to, cost: length, flight });
    };
    landings = flights.map((s, flight) => {
      const lo = floors.findIndex((f) => f.floor === s.lowerFloor);
      const hi = floors.findIndex((f) => f.floor === s.upperFloor);
      if (lo < 0 || hi < 0) return null;
      // Stand a cell clear of the flight at each end.
      const off = (p: Vec3, d: number): XZ => ({
        x: p.x + (s.axis === 'x' ? s.up * d : 0),
        z: p.z + (s.axis === 'z' ? s.up * d : 0),
      });
      const lower = nearestFree(lo, off(s.lower, -cell).x, off(s.lower, -cell).z);
      const upper = nearestFree(hi, off(s.upper, cell).x, off(s.upper, cell).z);
      if (lower === null || upper === null) return null;
      const length = Math.hypot(s.run, s.rise) + 2 * cell;
      link(lower, upper, length, flight);
      link(upper, lower, length, flight);
      return { lower, upper };
    });
    passClosed = allowed;
  }

  // Bring the leaf mask up to date with the doors as they stand (open, and how far swung).
  function syncLeaves(): void {
    doors.forEach((d, j) => {
      const key = d.open && d.angle > 0 ? d.angle * (d.dir ?? 1) : 0;
      const state = leafState[j];
      if (key === state.key) return;
      for (const node of state.nodes) leaf![node] -= 1;
      state.key = key;
      state.nodes = [];
      if (!key) return;
      const covered = new Set<number>();
      floors.forEach(({ y }, k) => {
        for (const b of d.boxes) {
          if (b.max.y <= y + yMin + EPS || b.min.y >= y + yMax - EPS) continue;
          eachCellNear(b, radius, (i) => { if (!cellHasDoor(k * N + i, j)) covered.add(k * N + i); });
        }
      });
      state.nodes = [...covered];
      for (const node of state.nodes) leaf![node] += 1;
    });
  }

  const doorClosed = (j: number): boolean => doors[j].open === false;
  const cellHasDoor = (node: number, j: number): boolean => {
    const at = doorAt![node];
    return at === j || (at === -2 && multiDoorAt!.get(node)?.includes(j) === true);
  };
  const cellClosedDoor = (node: number): number => {
    const at = doorAt![node];
    if (at === -1) return -1;
    if (at >= 0) return doorClosed(at) ? at : -1;
    return multiDoorAt!.get(node)?.find(doorClosed) ?? -1;
  };
  const freeNode = (node: number): boolean => !blocked![node] && !leaf![node] && (passClosed || cellClosedDoor(node) === -1);
  const isFree = (k: number, ix: number, iz: number): boolean => inRange(ix, iz) && freeNode(k * N + iz * n + ix);
  const closedDoorAt = (node: number): number => cellClosedDoor(node);

  // The ground under a point: the highest surface at or below it (a step above its y counts, so
  // feet on the floor and a sound at head height both find the floor they are on).
  function groundBelow(p: NavPoint): number {
    const y = p.y ?? 0;
    const ground = supportHeight(world, p.x, p.z, 0.05, y + yMin);
    return ground === -Infinity ? y : ground;
  }

  // Where a point is: on a floor's layer, or part-way up a flight.
  //   -> { layer, y }   or   { flight, d, y }  (d = metres along the run from the lower landing)
  function locate(p: NavPoint): NavLocation {
    const y = groundBelow(p);
    let layer = -1;
    let nearest = yMin + EPS;
    floors.forEach((f, k) => {
      const d = Math.abs(f.y - y);
      if (d <= nearest) { nearest = d; layer = k; }
    });
    if (layer >= 0) return { layer, y };
    for (const [flight, s] of flights.entries()) {
      const across = s.axis === 'x' ? 'z' : 'x';
      if (Math.abs(p[across] - s.centre) > s.width / 2 + EPS) continue;
      const d = (p[s.axis] - s.lower[s.axis]) * s.up;
      if (d >= 0 && d <= s.run && y > s.lowerY && y < s.upperY && landings![flight]) return { flight, d, y };
    }
    // Standing on something (a crate), or in the air: the floor below.
    layer = 0;
    floors.forEach((f, k) => { if (f.y <= y + EPS) layer = k; });
    return { layer, y };
  }

  // The closed doors (indices) the straight segment a→b passes through on layer k, or null if it
  // hits something the grid blocks. (Closed doors only count as passable inside a findPath query
  // that allows them.)
  function segment(k: number, a: XZ, b: XZ): Set<number> | null {
    const through = new Set<number>();
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(dist / (cell * 0.5)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const ix = cellOf(a.x + (b.x - a.x) * t);
      const iz = cellOf(a.z + (b.z - a.z) * t);
      if (!isFree(k, ix, iz)) return null;
      const d = closedDoorAt(k * N + iz * n + ix);
      if (d >= 0) through.add(d);
    }
    return through;
  }

  // Can a guard walk the straight line a→b without touching anything the grid blocks? Both ends
  // must be on the same floor, or on the same flight of stairs.
  function walkable(a: NavPoint, b: NavPoint): boolean {
    ensure();
    syncLeaves();
    const from = locate(a);
    const to = locate(b);
    if (from.flight !== undefined || to.flight !== undefined) return from.flight === to.flight;
    return from.layer === to.layer && segment(from.layer, a, b) !== null;
  }

  // The free node nearest to (x, z) on layer k within `rings` cells, or null.
  function nearestFree(k: number, x: number, z: number, rings = 8): number | null {
    const cx = cellOf(x);
    const cz = cellOf(z);
    let best: number | null = null;
    let bestD = Infinity;
    for (let dz = -rings; dz <= rings; dz++) {
      for (let dx = -rings; dx <= rings; dx++) {
        if (!isFree(k, cx + dx, cz + dz)) continue;
        const d = Math.hypot(centre(cx + dx) - x, centre(cz + dz) - z);
        if (d < bestD) { bestD = d; best = k * N + (cz + dz) * n + cx + dx; }
      }
    }
    return best;
  }

  // Free nodes on layer k within `snap` metres of `to` that have a clear line to it (a room on
  // the far side of a wall doesn't count as "there"). Door slabs are ignored for that line.
  function goalNodes(k: number, to: NavPoint, snap: number): Set<number> {
    const out = new Set<number>();
    const eye = floors[k].y + 1;
    const reach = Math.ceil(snap / cell);
    const tx = cellOf(to.x);
    const tz = cellOf(to.z);
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const ix = tx + dx;
        const iz = tz + dz;
        if (!isFree(k, ix, iz)) continue;
        const px = centre(ix);
        const pz = centre(iz);
        const d = Math.hypot(to.x - px, to.z - pz);
        if (d > snap) continue;
        if (d > 0.3) {
          const hit = raycast(world, { x: px, y: eye, z: pz }, { x: (to.x - px) / d, y: 0, z: (to.z - pz) / d }, d);
          if (hit && hit.box.kind !== 'door' && hit.t < d - 0.3) continue;
        }
        out.add(k * N + iz * n + ix);
      }
    }
    return out;
  }

  // Binary min-heap of [f, index].
  function heap(): { readonly size: number; push(fv: number, iv: number): void; pop(): number } {
    const f: number[] = [];
    const v: number[] = [];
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
        const lf = f.pop()!;
        const lv = v.pop()!;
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

  // A* from `seeds` ([{ node, cost }]) to any node in `goals`, steering by the straight-line
  // distance to `to` (never an overestimate, on any layer). Returns the nodes from seed to goal.
  function search(seeds: SeedNode[], goals: Set<number>, to: NavPoint, snap: number): number[] | null {
    stamp += 1;
    const open = heap();
    const h = (node: number): number => Math.max(0, Math.hypot(xOf(node) - to.x, zOf(node) - to.z) - snap);
    const relax = (node: number, c: number, from: number): void => {
      if (done[node] === stamp || (seen[node] === stamp && c >= cost[node])) return;
      seen[node] = stamp; cost[node] = c; parent[node] = from;
      open.push(c + h(node), node);
    };
    for (const seed of seeds) relax(seed.node, seed.cost, -1);
    let reached = -1;
    while (open.size) {
      const cur = open.pop();
      if (done[cur] === stamp) continue;
      done[cur] = stamp;
      if (goals.has(cur)) { reached = cur; break; }
      const k = layerOf(cur);
      const i = cur - k * N;
      const cx = i % n;
      const cz = (i / n) | 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (!isFree(k, nx, nz)) continue;
          if (dx && dz && !(isFree(k, cx + dx, cz) && isFree(k, cx, cz + dz))) continue;   // no cutting corners
          const next = k * N + nz * n + nx;
          relax(next, cost[cur] + (dx && dz ? SQRT2 : 1) * cell + (closedDoorAt(next) >= 0 ? doorPenalty / 4 : 0), cur);
        }
      }
      for (const stairs of links!.get(cur) ?? []) {
        if (freeNode(stairs.to)) relax(stairs.to, cost[cur] + stairs.cost, cur);
      }
    }
    if (reached < 0) return null;
    const nodes: number[] = [];
    for (let node = reached; node !== -1; node = parent[node]) nodes.push(node);
    return nodes.reverse();
  }

  // String-pull one floor's worth of cells into waypoints: from where we stand, jump to the
  // farthest cell we can walk to in a straight line, but never through a closed door the A*
  // route did not itself go through (it chose its way round a door on purpose).
  function pull(k: number, start: XZ, cells: PathCell[], out: NavWaypoint[]): void {
    const y = floors[k].y;
    let at: XZ = start;
    let i = 0;
    const shortcutOk = (from: XZ, j: number): boolean => {
      const crossed = segment(k, from, cells[j]);
      if (!crossed) return false;
      for (const d of crossed) {
        let used = false;
        for (let c = i; c <= j && !used; c++) used = cells[c].door === d;
        if (!used) return false;
      }
      return true;
    };
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !shortcutOk(at, j)) j -= 1;
      out.push({ x: cells[j].x, y, z: cells[j].z });
      at = cells[j];
      i = j;
    }
  }

  // Nodes (seed … goal) -> waypoints. `start` is where the walker stands; `first` is a landing it
  // must walk to before the first node (it started part-way up a flight).
  function waypoints(
    nodes: number[],
    start: XZ,
    first: Vec3 | null,
    to: NavPoint,
    finishOnTarget: boolean,
  ): NavWaypoint[] {
    const out: NavWaypoint[] = [];
    let at: XZ = start;
    if (first) {
      out.push({ ...first });
      at = first;
    }
    let i = 0;
    while (i < nodes.length) {
      const k = layerOf(nodes[i]);
      let j = i;
      while (j + 1 < nodes.length && layerOf(nodes[j + 1]) === k) j += 1;
      const cells: PathCell[] = nodes.slice(i, j + 1).map((node) => ({ x: xOf(node), z: zOf(node), door: closedDoorAt(node) }));
      const last = j === nodes.length - 1;
      // Finish on the exact target when it is open floor (the goal cell can be up to `snap` short of it).
      const end = cells[cells.length - 1];
      if (last && finishOnTarget && isFree(k, cellOf(to.x), cellOf(to.z)) && Math.hypot(to.x - end.x, to.z - end.z) > 0.05) {
        cells.push({ x: to.x, z: to.z, door: -1 });
      }
      // A run that follows a flight starts at its landing, which is the walker's position by then.
      pull(k, at, i === 0 && !first ? cells : [{ x: at.x, z: at.z, door: -1 }, ...cells], out);
      if (!last) {
        // Up or down the flight this route took: one landing, then the other.
        const next = nodes[j + 1];
        const flight = (links!.get(nodes[j]) ?? []).find((stairs) => stairs.to === next)!.flight;
        const s = flights[flight];
        const [a, b] = landings![flight]!.lower === nodes[j] ? [s.lower, s.upper] : [s.upper, s.lower];
        out.push({ ...a }, { ...b });
        at = b;
      }
      i = j + 1;
    }
    return out;
  }

  const pathLength = (start: NavPoint, path: NavWaypoint[]): number => {
    let length = 0;
    let at: NavPoint = start;
    for (const p of path) {
      length += Math.hypot(p.x - at.x, (p.y ?? 0) - (at.y ?? 0), p.z - at.z);
      at = p;
    }
    return length;
  };

  function findPath(from: NavPoint, to: NavPoint, opts: NavFindPathOptions = {}): NavWaypoint[] | null {
    passClosed = !!opts.openDoors;
    try {
      ensure();
      syncLeaves();
      return route(from, to, opts.snap ?? 1);
    } finally {
      passClosed = false;
    }
  }

  function route(from: NavPoint, to: NavPoint, snap: number): NavWaypoint[] | null {
    const a = locate(from);
    const b = locate(to);
    const onto: NavWaypoint = { x: to.x, y: b.y, z: to.z };
    if (a.flight !== undefined && a.flight === b.flight) return [onto];

    // Where the search starts: the cell underfoot, or either end of the flight we are on.
    let seeds: SeedNode[];
    let firstOf: (node: number) => Vec3 | null = () => null;
    if (a.flight === undefined) {
      let node: number | null = a.layer * N + cellOf(from.z) * n + cellOf(from.x);
      if (!isFree(a.layer, cellOf(from.x), cellOf(from.z))) {
        node = nearestFree(a.layer, from.x, from.z);
        if (node === null) return null;
      }
      seeds = [{ node, cost: 0 }];
    } else {
      const s = flights[a.flight];
      const slope = Math.hypot(s.run, s.rise) / s.run;
      const ends = landings?.[a.flight];
      if (!ends) return null;
      seeds = [{ node: ends.lower, cost: a.d * slope }, { node: ends.upper, cost: (s.run - a.d) * slope }];
      firstOf = (node) => (node === ends.lower ? s.lower : s.upper);
    }
    const run = (goals: Set<number>, target: NavPoint, finishOnTarget: boolean): NavWaypoint[] | null => {
      if (goals.size === 0) return null;
      if (a.flight === undefined && goals.has(seeds[0].node)) return [];
      const nodes = search(seeds, goals, target, finishOnTarget ? snap : 0);
      return nodes && waypoints(nodes, from, firstOf(nodes[0]), target, finishOnTarget);
    };

    if (b.flight === undefined) return run(goalNodes(b.layer, to, snap), to, true);

    // The target is part-way up a flight: reach whichever landing makes the shorter trip, then step on.
    const s = flights[b.flight];
    const ends = landings?.[b.flight];
    if (!ends) return null;
    let best: NavWaypoint[] | null = null;
    let bestLength = Infinity;
    for (const [node, landing, along] of [[ends.lower, s.lower, b.d], [ends.upper, s.upper, s.run - b.d]] as const) {
      const path = run(new Set([node]), landing, false);
      if (!path) continue;
      const whole = [...path, { ...landing }, onto];
      const length = pathLength(from, path) + along;
      if (length < bestLength) { bestLength = length; best = whole; }
    }
    return best;
  }

  return {
    cell, radius, findPath, walkable, locate: (p) => { ensure(); return locate(p); },
    groundBelow,
    nearestFree(x, z, rings, y = 0) {
      ensure();
      syncLeaves();
      const node = nearestFree(locate({ x, y, z }).layer ?? 0, x, z, rings);
      return node === null ? null : [(node % N) % n, ((node % N) / n) | 0];
    },
    isFree(x, z, y = 0) {
      ensure();
      syncLeaves();
      const at = locate({ x, y, z });
      return at.layer !== undefined && isFree(at.layer, cellOf(x), cellOf(z));
    },
  };
}
