// Stair links, flight locations and waypoint helpers for the nav grid. PURE LOGIC (no DOM/WebGL).
import type { Vec3, XZ } from '../types/common.ts';
import type { MapFloor, NavLocation, NavPoint, NavWaypoint, StairInfo } from '../types/world.ts';
import { supportHeight } from './collision.ts';
import type { CollisionWorld } from './collision.ts';

const EPS = 1e-4;

export interface StairLink {
  to: number;
  cost: number;
  flight: number;
}

export interface StairLandings {
  lower: number;
  upper: number;
}

export interface StairBuildContext {
  floors: readonly MapFloor[];
  flights: readonly StairInfo[];
  cell: number;
  nearestFree(k: number, x: number, z: number): number | null;
}

export interface StairGraph {
  links: Map<number, StairLink[]>;
  landings: (StairLandings | null)[];
}

// Link the cell at each flight's lower landing to the cell at its upper landing, and back.
// Landings are chosen from the static mask: a shut door nearby must not move them.
export function buildStairLinks({ floors, flights, cell, nearestFree }: StairBuildContext): StairGraph {
  const links = new Map<number, StairLink[]>();
  const link = (from: number, to: number, length: number, flight: number): void => {
    const entry: StairLink = { to, cost: length, flight };
    const list = links.get(from);
    if (list) list.push(entry);
    else links.set(from, [entry]);
  };
  const landings = flights.map((s, flight) => {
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
  return { links, landings };
}

// The ground under a point: the highest surface at or below it (a step above its y counts, so
// feet on the floor and a sound at head height both find the floor they are on).
export function groundBelowOn(world: CollisionWorld, p: NavPoint, yMin: number): number {
  const y = p.y ?? 0;
  const ground = supportHeight(world, p.x, p.z, 0.05, y + yMin);
  return ground === -Infinity ? y : ground;
}

export interface LocateContext {
  floors: readonly MapFloor[];
  flights: readonly StairInfo[];
  landings: readonly (StairLandings | null)[];
  yMin: number;
  groundBelow(p: NavPoint): number;
}

// Where a point is: on a floor's layer, or part-way up a flight.
//   -> { layer, y }   or   { flight, d, y }  (d = metres along the run from the lower landing)
export function locateOnNav(
  p: NavPoint,
  { floors, flights, landings, yMin, groundBelow }: LocateContext,
): NavLocation {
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
    if (d >= 0 && d <= s.run && y > s.lowerY && y < s.upperY && landings[flight]) return { flight, d, y };
  }
  // Standing on something (a crate), or in the air: the floor below.
  layer = 0;
  floors.forEach((f, k) => { if (f.y <= y + EPS) layer = k; });
  return { layer, y };
}

export interface StairCrossing {
  from: Vec3;
  to: Vec3;
}

// The two landing waypoints across the flight that joins `node` to `next`.
export function stairCrossing(
  node: number,
  next: number,
  links: ReadonlyMap<number, StairLink[]>,
  flights: readonly StairInfo[],
  landings: readonly (StairLandings | null)[],
): StairCrossing | null {
  const stairs = (links.get(node) ?? []).find((entry) => entry.to === next);
  if (!stairs) return null;
  const s = flights[stairs.flight];
  const ends = landings[stairs.flight];
  if (!s || !ends) return null;
  const [from, to] = ends.lower === node ? [s.lower, s.upper] : [s.upper, s.lower];
  return { from, to };
}

export function pathLength(start: NavPoint, path: readonly NavWaypoint[]): number {
  let length = 0;
  let at: NavPoint = start;
  for (const p of path) {
    length += Math.hypot(p.x - at.x, (p.y ?? 0) - (at.y ?? 0), p.z - at.z);
    at = p;
  }
  return length;
}

export interface PathCell {
  x: number;
  z: number;
  door: number;
}

export interface WaypointContext {
  floors: readonly MapFloor[];
  flights: readonly StairInfo[];
  links: ReadonlyMap<number, StairLink[]>;
  landings: readonly (StairLandings | null)[];
  N: number;
  n: number;
  cell: number;
  layerOf(node: number): number;
  xOf(node: number): number;
  zOf(node: number): number;
  cellOf(v: number): number;
  isFree(k: number, ix: number, iz: number): boolean;
  closedDoorAt(node: number): number;
  pull(k: number, at: XZ, cells: PathCell[], out: NavWaypoint[]): void;
}

// Nodes (seed … goal) -> waypoints. `start` is where the walker stands; `first` is a landing it
// must walk to before the first node (it started part-way up a flight).
export function assembleWaypoints(
  ctx: WaypointContext,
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
    const k = ctx.layerOf(nodes[i]);
    let j = i;
    while (j + 1 < nodes.length && ctx.layerOf(nodes[j + 1]) === k) j += 1;
    const cells: PathCell[] = nodes.slice(i, j + 1).map((node) => ({
      x: ctx.xOf(node), z: ctx.zOf(node), door: ctx.closedDoorAt(node),
    }));
    const last = j === nodes.length - 1;
    // Finish on the exact target when it is open floor (the goal cell can be up to `snap` short of it).
    const end = cells[cells.length - 1];
    if (last && finishOnTarget && ctx.isFree(k, ctx.cellOf(to.x), ctx.cellOf(to.z)) && Math.hypot(to.x - end.x, to.z - end.z) > 0.05) {
      cells.push({ x: to.x, z: to.z, door: -1 });
    }
    // A run that follows a flight starts at its landing, which is the walker's position by then.
    ctx.pull(k, at, i === 0 && !first ? cells : [{ x: at.x, z: at.z, door: -1 }, ...cells], out);
    if (!last) {
      // Up or down the flight this route took: one landing, then the other.
      const crossing = stairCrossing(nodes[j], nodes[j + 1], ctx.links, ctx.flights, ctx.landings);
      if (crossing) {
        out.push({ ...crossing.from }, { ...crossing.to });
        at = crossing.to;
      }
    }
    i = j + 1;
  }
  return out;
}
