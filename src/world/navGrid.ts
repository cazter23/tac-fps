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
import { circleOverlapsBox } from './collision.ts';
import { collectGoalNodes, createAStarScratch, findRoute, runAStar } from './navHeap.ts';
import type { AStarScratch, AStarSeed, GoalContext } from './navHeap.ts';
import { assembleWaypoints, buildStairLinks, groundBelowOn, locateOnNav } from './navStairs.ts';
import type { PathCell, StairLandings, StairLink } from './navStairs.ts';

const EPS = 1e-4;

export interface CreateNavGridOptions {
  world: Pick<WorldData, 'boxes' | 'size' | 'floors' | 'stairs'> & Partial<Pick<WorldData, 'staticBoxes' | 'dynamicBoxes'>>;
  doors?: DoorRecord[];
  radius: number;
  cell?: number;
  yMin?: number;
  yMax?: number;
  doorPenalty?: number;
}

interface LeafState {
  key: number;
  nodes: number[];
}

// Everything built lazily on the first grid query: the masks, stair graph and A* scratch.
interface GridState extends AStarScratch {
  blocked: Uint8Array;      // per layer: 1 = no floor here, or a wall/prop is in the way
  doorAt: Int16Array;       // per layer: door index for door-slab cells, −1 none, −2 multiple (see multiDoorAt)
  multiDoorAt: Map<number, number[]>;   // overlapping door-slab cells: node -> every door index covering it
  leaf: Uint8Array;         // per layer: how many open door leaves cover the node
  leafState: LeafState[];   // what each door last blocked
  links: Map<number, StairLink[]>;      // node -> [{ to, cost, flight }] (stairs)
  landings: (StairLandings | null)[];   // per flight: { lower, upper } nodes, or null if a landing is walled in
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
  let state: GridState | null = null;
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

  const doorClosed = (j: number): boolean => doors[j].open === false;
  const cellHasDoor = (grid: GridState, node: number, j: number): boolean => {
    const at = grid.doorAt[node];
    return at === j || (at === -2 && grid.multiDoorAt.get(node)?.includes(j) === true);
  };
  const cellClosedDoor = (grid: GridState, node: number): number => {
    const at = grid.doorAt[node];
    if (at === -1) return -1;
    if (at >= 0) return doorClosed(at) ? at : -1;
    return grid.multiDoorAt.get(node)?.find(doorClosed) ?? -1;
  };
  const freeNode = (grid: GridState, node: number): boolean =>
    !grid.blocked[node] && !grid.leaf[node] && (passClosed || cellClosedDoor(grid, node) === -1);
  const isFreeAt = (grid: GridState, k: number, ix: number, iz: number): boolean =>
    inRange(ix, iz) && freeNode(grid, k * N + iz * n + ix);

  const groundBelow = (p: NavPoint): number => groundBelowOn(world, p, yMin);

  const locateIn = (grid: GridState, p: NavPoint): NavLocation =>
    locateOnNav(p, { floors, flights, landings: grid.landings, yMin, groundBelow });

  function ensure(): GridState {
    if (state) return state;
    const grid: GridState = {
      blocked: new Uint8Array(layers * N).fill(1),
      doorAt: new Int16Array(layers * N).fill(-1),
      multiDoorAt: new Map(),
      leaf: new Uint8Array(layers * N),
      leafState: doors.map((): LeafState => ({ key: 0, nodes: [] })),
      links: new Map(),
      landings: [],
      ...createAStarScratch(layers * N),
    };
    state = grid;
    const staticBoxes = world.staticBoxes ?? world.boxes;
    floors.forEach(({ y }, k) => {
      const base = k * N;
      const inBand = (b: Box): boolean => b.max.y > y + yMin + EPS && b.min.y < y + yMax - EPS;
      // Floor: any box whose top is within a step of this level.
      for (const b of staticBoxes) {
        if (b.kind !== 'door' && Math.abs(b.max.y - y) <= yMin + EPS) eachCellOver(b, (i) => { grid.blocked[base + i] = 0; });
      }
      // Walls and props in the body band (underfoot and overhead boxes don't count).
      for (const b of staticBoxes) {
        if (b.kind !== 'door' && inBand(b)) eachCellNear(b, radius, (i) => { grid.blocked[base + i] = 1; });
      }
      doors.forEach((d, j) => {
        if (!inBand(d.box)) return;
        eachCellNear(d.box, radius, (i) => {
          const node = base + i;
          const at = grid.doorAt[node];
          if (at === -1) grid.doorAt[node] = j;
          else if (at >= 0 && at !== j) {
            grid.multiDoorAt.set(node, [at, j]);
            grid.doorAt[node] = -2;
          } else if (at === -2) {
            const list = grid.multiDoorAt.get(node);
            if (list && !list.includes(j)) list.push(j);
          }
        });
      });
    });
    // Landings are chosen from the static mask: a shut door nearby must not move them.
    const allowed = passClosed;
    passClosed = true;
    try {
      const graph = buildStairLinks({
        floors, flights, cell,
        nearestFree: (k, x, z) => nearestFreeIn(grid, k, x, z),
      });
      grid.links = graph.links;
      grid.landings = graph.landings;
    } finally {
      passClosed = allowed;
    }
    return grid;
  }

  // Bring the leaf mask up to date with the doors as they stand (open, and how far swung).
  function syncLeaves(grid: GridState): void {
    doors.forEach((d, j) => {
      const key = d.open && d.angle > 0 ? d.angle * (d.dir ?? 1) : 0;
      const ls = grid.leafState[j];
      if (key === ls.key) return;
      for (const node of ls.nodes) grid.leaf[node] -= 1;
      ls.key = key;
      ls.nodes = [];
      if (!key) return;
      const covered = new Set<number>();
      floors.forEach(({ y }, k) => {
        for (const b of d.boxes) {
          if (b.max.y <= y + yMin + EPS || b.min.y >= y + yMax - EPS) continue;
          eachCellNear(b, radius, (i) => { if (!cellHasDoor(grid, k * N + i, j)) covered.add(k * N + i); });
        }
      });
      ls.nodes = [...covered];
      for (const node of ls.nodes) grid.leaf[node] += 1;
    });
  }

  // The closed doors (indices) the straight segment a→b passes through on layer k, or null if it
  // hits something the grid blocks. (Closed doors only count as passable inside a findPath query
  // that allows them.)
  function segment(grid: GridState, k: number, a: XZ, b: XZ): Set<number> | null {
    const through = new Set<number>();
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(dist / (cell * 0.5)));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const ix = cellOf(a.x + (b.x - a.x) * t);
      const iz = cellOf(a.z + (b.z - a.z) * t);
      if (!isFreeAt(grid, k, ix, iz)) return null;
      const d = cellClosedDoor(grid, k * N + iz * n + ix);
      if (d >= 0) through.add(d);
    }
    return through;
  }

  // Can a guard walk the straight line a→b without touching anything the grid blocks? Both ends
  // must be on the same floor, or on the same flight of stairs.
  function walkable(a: NavPoint, b: NavPoint): boolean {
    const grid = ensure();
    syncLeaves(grid);
    const from = locateIn(grid, a);
    const to = locateIn(grid, b);
    if (from.flight !== undefined || to.flight !== undefined) return from.flight === to.flight;
    return from.layer === to.layer && segment(grid, from.layer, a, b) !== null;
  }

  // The free node nearest to (x, z) on layer k within `rings` cells, or null.
  function nearestFreeIn(grid: GridState, k: number, x: number, z: number, rings = 8): number | null {
    const cx = cellOf(x);
    const cz = cellOf(z);
    let best: number | null = null;
    let bestD = Infinity;
    for (let dz = -rings; dz <= rings; dz++) {
      for (let dx = -rings; dx <= rings; dx++) {
        if (!isFreeAt(grid, k, cx + dx, cz + dz)) continue;
        const d = Math.hypot(centre(cx + dx) - x, centre(cz + dz) - z);
        if (d < bestD) { bestD = d; best = k * N + (cz + dz) * n + cx + dx; }
      }
    }
    return best;
  }

  const goalContext = (grid: GridState): GoalContext => ({
    world, floorY: (k) => floors[k].y, cell, N, n, cellOf, centre,
    isFree: (k, ix, iz) => isFreeAt(grid, k, ix, iz),
  });

  // A* from `seeds` ([{ node, cost }]) to any node in `goals`.
  function search(grid: GridState, seeds: readonly AStarSeed[], goals: Set<number>, to: NavPoint, snap: number): number[] | null {
    return runAStar(grid, {
      cell, doorPenalty, N, n, links: grid.links, layerOf, xOf, zOf,
      isFree: (k, ix, iz) => isFreeAt(grid, k, ix, iz),
      freeNode: (node) => freeNode(grid, node),
      closedDoorAt: (node) => cellClosedDoor(grid, node),
    }, seeds, goals, to, snap);
  }

  // String-pull one floor's worth of cells into waypoints: from where we stand, jump to the
  // farthest cell we can walk to in a straight line, but never through a closed door the A*
  // route did not itself go through (it chose its way round a door on purpose).
  function pull(grid: GridState, k: number, start: XZ, cells: PathCell[], out: NavWaypoint[]): void {
    const y = floors[k].y;
    let at: XZ = start;
    let i = 0;
    const shortcutOk = (from: XZ, j: number): boolean => {
      const crossed = segment(grid, k, from, cells[j]);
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
  const waypoints = (
    grid: GridState, nodes: number[], start: XZ, first: Vec3 | null, to: NavPoint, finishOnTarget: boolean,
  ): NavWaypoint[] => assembleWaypoints({
    floors, flights, links: grid.links, landings: grid.landings, N, n, cell,
    layerOf, xOf, zOf, cellOf,
    isFree: (k, ix, iz) => isFreeAt(grid, k, ix, iz),
    closedDoorAt: (node) => cellClosedDoor(grid, node),
    pull: (k, at, cells, out) => pull(grid, k, at, cells, out),
  }, nodes, start, first, to, finishOnTarget);

  function findPath(from: NavPoint, to: NavPoint, opts: NavFindPathOptions = {}): NavWaypoint[] | null {
    passClosed = !!opts.openDoors;
    try {
      const grid = ensure();
      syncLeaves(grid);
      return findRoute({
        N, n, cell, flights, landings: grid.landings,
        locate: (p) => locateIn(grid, p),
        cellOf,
        isFreeCell: (k, ix, iz) => isFreeAt(grid, k, ix, iz),
        nearestFree: (k, x, z) => nearestFreeIn(grid, k, x, z),
        goalNodes: (k, target, snap) => collectGoalNodes(goalContext(grid), k, target, snap),
        search: (seeds, goals, target, snap) => search(grid, seeds, goals, target, snap),
        waypoints: (nodes, start, first, target, finish) => waypoints(grid, nodes, start, first, target, finish),
      }, from, to, opts.snap ?? 1);
    } finally {
      passClosed = false;
    }
  }

  return {
    cell, radius, findPath, walkable,
    locate: (p) => {
      const grid = ensure();
      return locateIn(grid, p);
    },
    groundBelow,
    nearestFree(x, z, rings, y = 0) {
      const grid = ensure();
      syncLeaves(grid);
      const node = nearestFreeIn(grid, locateIn(grid, { x, y, z }).layer ?? 0, x, z, rings);
      return node === null ? null : [(node % N) % n, ((node % N) / n) | 0];
    },
    isFree(x, z, y = 0) {
      const grid = ensure();
      syncLeaves(grid);
      const at = locateIn(grid, { x, y, z });
      return at.layer !== undefined && isFreeAt(grid, at.layer, cellOf(x), cellOf(z));
    },
  };
}
