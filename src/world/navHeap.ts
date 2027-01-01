// Min-heap and A* search over the nav grid's node graph. PURE LOGIC (no DOM/WebGL).
import type { Vec3, XZ } from '../types/common.ts';
import type { NavLocation, NavPoint, NavWaypoint, StairInfo } from '../types/world.ts';
import { raycast } from './collision.ts';
import type { CollisionWorld } from './collision.ts';
import { pathLength } from './navStairs.ts';
import type { StairLandings, StairLink } from './navStairs.ts';

const SQRT2 = Math.SQRT2;

export interface MinHeap {
  readonly size: number;
  push(f: number, node: number): void;
  pop(): number;
}

// Binary min-heap of [f, node].
export function createMinHeap(): MinHeap {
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
      const top = v[0] ?? -1;
      const lf = f.pop();
      const lv = v.pop();
      if (lf === undefined || lv === undefined || f.length === 0) return top;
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
      return top;
    },
  };
}

export interface AStarScratch {
  cost: Float32Array;
  parent: Int32Array;
  seen: Uint32Array;
  done: Uint32Array;
  stamp: number;
}

// A* scratch buffers, reused between queries (stamped, so no clearing).
export function createAStarScratch(size: number): AStarScratch {
  return {
    cost: new Float32Array(size),
    parent: new Int32Array(size),
    seen: new Uint32Array(size),
    done: new Uint32Array(size),
    stamp: 0,
  };
}

export interface AStarSeed {
  node: number;
  cost: number;
}

export interface AStarContext {
  cell: number;
  doorPenalty: number;
  N: number;
  n: number;
  links: ReadonlyMap<number, StairLink[]>;
  layerOf(node: number): number;
  xOf(node: number): number;
  zOf(node: number): number;
  isFree(k: number, ix: number, iz: number): boolean;
  freeNode(node: number): boolean;
  closedDoorAt(node: number): number;
}

// A* from `seeds` to any node in `goals`, steering by the straight-line distance to `to` (never
// an overestimate, on any layer). Returns the nodes from seed to goal.
export function runAStar(
  scratch: AStarScratch,
  ctx: AStarContext,
  seeds: readonly AStarSeed[],
  goals: ReadonlySet<number>,
  to: NavPoint,
  snap: number,
): number[] | null {
  const { cost, parent, seen, done } = scratch;
  const { cell, doorPenalty, N, n, links } = ctx;
  if (scratch.stamp >= 0xffffffff) {
    seen.fill(0);
    done.fill(0);
    scratch.stamp = 0;
  }
  scratch.stamp += 1;
  const stamp = scratch.stamp;
  const open = createMinHeap();
  const h = (node: number): number => Math.max(0, Math.hypot(ctx.xOf(node) - to.x, ctx.zOf(node) - to.z) - snap);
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
    const k = ctx.layerOf(cur);
    const i = cur - k * N;
    const cx = i % n;
    const cz = (i / n) | 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (!ctx.isFree(k, nx, nz)) continue;
        if (dx && dz && !(ctx.isFree(k, cx + dx, cz) && ctx.isFree(k, cx, cz + dz))) continue;   // no cutting corners
        const next = k * N + nz * n + nx;
        relax(next, cost[cur] + (dx && dz ? SQRT2 : 1) * cell + (ctx.closedDoorAt(next) >= 0 ? doorPenalty / 4 : 0), cur);
      }
    }
    for (const stairs of links.get(cur) ?? []) {
      if (ctx.freeNode(stairs.to)) relax(stairs.to, cost[cur] + stairs.cost, cur);
    }
  }
  if (reached < 0) return null;
  const nodes: number[] = [];
  for (let node = reached; node !== -1; node = parent[node]) nodes.push(node);
  return nodes.reverse();
}

export interface GoalContext {
  world: CollisionWorld;
  floorY(k: number): number;
  cell: number;
  N: number;
  n: number;
  cellOf(v: number): number;
  centre(i: number): number;
  isFree(k: number, ix: number, iz: number): boolean;
}

// Free nodes on layer k within `snap` metres of `to` that have a clear line to it (a room on
// the far side of a wall doesn't count as "there"). Door slabs are ignored for that line.
export function collectGoalNodes(ctx: GoalContext, k: number, to: NavPoint, snap: number): Set<number> {
  const out = new Set<number>();
  const eye = ctx.floorY(k) + 1;
  const reach = Math.ceil(snap / ctx.cell);
  const tx = ctx.cellOf(to.x);
  const tz = ctx.cellOf(to.z);
  for (let dz = -reach; dz <= reach; dz++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const ix = tx + dx;
      const iz = tz + dz;
      if (!ctx.isFree(k, ix, iz)) continue;
      const px = ctx.centre(ix);
      const pz = ctx.centre(iz);
      const d = Math.hypot(to.x - px, to.z - pz);
      if (d > snap) continue;
      if (d > 0.3) {
        const hit = raycast(ctx.world, { x: px, y: eye, z: pz }, { x: (to.x - px) / d, y: 0, z: (to.z - pz) / d }, d);
        if (hit && hit.box.kind !== 'door' && hit.t < d - 0.3) continue;
      }
      out.add(k * ctx.N + iz * ctx.n + ix);
    }
  }
  return out;
}

export interface RouteContext {
  N: number;
  n: number;
  cell: number;
  flights: readonly StairInfo[];
  landings: readonly (StairLandings | null)[];
  locate(p: NavPoint): NavLocation;
  cellOf(v: number): number;
  isFreeCell(k: number, ix: number, iz: number): boolean;
  nearestFree(k: number, x: number, z: number): number | null;
  goalNodes(k: number, to: NavPoint, snap: number): Set<number>;
  search(seeds: readonly AStarSeed[], goals: Set<number>, to: NavPoint, snap: number): number[] | null;
  waypoints(nodes: number[], start: XZ, first: Vec3 | null, to: NavPoint, finishOnTarget: boolean): NavWaypoint[];
}

export function findRoute(ctx: RouteContext, from: NavPoint, to: NavPoint, snap: number): NavWaypoint[] | null {
  const a = ctx.locate(from);
  const b = ctx.locate(to);
  const onto: NavWaypoint = { x: to.x, y: b.y, z: to.z };
  if (a.flight !== undefined && a.flight === b.flight) return [onto];

  // Where the search starts: the cell underfoot, or either end of the flight we are on.
  let seeds: AStarSeed[];
  let firstOf: (node: number) => Vec3 | null = () => null;
  if (a.flight === undefined) {
    let node: number | null = a.layer * ctx.N + ctx.cellOf(from.z) * ctx.n + ctx.cellOf(from.x);
    if (!ctx.isFreeCell(a.layer, ctx.cellOf(from.x), ctx.cellOf(from.z))) {
      node = ctx.nearestFree(a.layer, from.x, from.z);
      if (node === null) return null;
    }
    seeds = [{ node, cost: 0 }];
  } else {
    const s = ctx.flights[a.flight];
    const slope = Math.hypot(s.run, s.rise) / s.run;
    const ends = ctx.landings[a.flight];
    if (!ends) return null;
    seeds = [{ node: ends.lower, cost: a.d * slope }, { node: ends.upper, cost: (s.run - a.d) * slope }];
    firstOf = (node) => (node === ends.lower ? s.lower : s.upper);
  }
  const run = (goals: Set<number>, target: NavPoint, finishOnTarget: boolean): NavWaypoint[] | null => {
    if (goals.size === 0) return null;
    if (a.flight === undefined && goals.has(seeds[0].node)) return [];
    const nodes = ctx.search(seeds, goals, target, finishOnTarget ? snap : 0);
    return nodes && ctx.waypoints(nodes, from, firstOf(nodes[0]), target, finishOnTarget);
  };

  if (b.flight === undefined) return run(ctx.goalNodes(b.layer, to, snap), to, true);

  // The target is part-way up a flight: reach whichever landing makes the shorter trip, then step on.
  const s = ctx.flights[b.flight];
  const ends = ctx.landings[b.flight];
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
