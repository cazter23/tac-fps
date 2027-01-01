// Map building blocks: turns MapData (src/types/world.ts) into a flat list of
// axis-aligned boxes. Pure logic — the same boxes drive collision, raycasts and the view.
// Box: { min: {x,y,z}, max: {x,y,z}, kind: 'ground'|'wall'|'interior'|'roof'|'prop' }
import { worldBuild } from '../config/worldBuild.ts';
import type { Box, BoxKind } from '../types/common.ts';
import type { BuildingDef, MapData, MapGraph, Opening, WorldBuildTuning, WorldData } from '../types/world.ts';
import { buildGraphWorld, isMapGraph } from './graphWorld.ts';
import type { BuildGraphWorldOptions } from './graphWorld.ts';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: BoxKind): Box => ({
  min: { x: x0, y: y0, z: z0 },
  max: { x: x1, y: y1, z: z1 },
  kind,
});

export interface WallBoxesInput {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height: number;
  thickness: number;
  base?: number;
  openings?: Opening[];
  kind?: BoxKind;
  clamp?: [number, number];
}

// One straight wall, axis-aligned, split around its openings (doorways have no sill;
// windows do). Opening `at` is measured from the wall's midpoint along +x or +z.
// `clamp` optionally limits the run (interior walls stop at the inside of the shell).
export function wallBoxes({
  x1, z1, x2, z2, height, thickness, base = 0, openings = [], kind = 'wall', clamp,
}: WallBoxesInput): Box[] {
  const alongX = z1 === z2;
  if (!alongX && x1 !== x2) throw new Error('walls must be axis-aligned');
  const c = alongX ? z1 : x1;
  let a0 = Math.min(alongX ? x1 : z1, alongX ? x2 : z2);
  let a1 = Math.max(alongX ? x1 : z1, alongX ? x2 : z2);
  const mid = (a0 + a1) / 2;
  // Extend by half the thickness so corners close; then clamp if asked.
  a0 -= thickness / 2;
  a1 += thickness / 2;
  if (clamp) {
    a0 = Math.max(a0, clamp[0]);
    a1 = Math.min(a1, clamp[1]);
  }

  const out: Box[] = [];
  const piece = (lo: number, hi: number, y0: number, y1: number): void => {
    if (hi - lo <= 1e-6 || y1 - y0 <= 1e-6) return;
    out.push(alongX
      ? box(lo, y0, c - thickness / 2, hi, y1, c + thickness / 2, kind)
      : box(c - thickness / 2, y0, lo, c + thickness / 2, y1, hi, kind));
  };

  const ops = openings
    .map((o) => ({ lo: mid + o.at - o.width / 2, hi: mid + o.at + o.width / 2, sill: o.sill ?? 0, top: o.height }))
    .sort((p, q) => p.lo - q.lo);

  let cursor = a0;
  for (const op of ops) {
    const lo = Math.max(op.lo, a0);
    const hi = Math.min(op.hi, a1);
    if (lo > cursor) piece(cursor, lo, base, base + height);
    if (op.sill > 0) piece(lo, hi, base, base + op.sill);
    if (op.top < height) piece(lo, hi, base + op.top, base + height);
    cursor = Math.max(cursor, hi);
  }
  if (cursor < a1) piece(cursor, a1, base, base + height);
  return out;
}

// A rectangular building: four outer walls, interior walls, optional roof.
export function buildingBoxes(b: BuildingDef, tuning: WorldBuildTuning = worldBuild): Box[] {
  const { x: cx, z: cz, width: w, depth: d, height: h, wall: t } = b;
  const op = b.openings ?? {};
  const xIn: [number, number] = [cx - w / 2 + t, cx + w / 2 - t];
  const zIn: [number, number] = [cz - d / 2 + t, cz + d / 2 - t];
  const out: Box[] = [
    // North/south span the full width; east/west fit between them.
    ...wallBoxes({ x1: cx - w / 2 + t / 2, z1: cz - d / 2 + t / 2, x2: cx + w / 2 - t / 2, z2: cz - d / 2 + t / 2, height: h, thickness: t, openings: op.north }),
    ...wallBoxes({ x1: cx - w / 2 + t / 2, z1: cz + d / 2 - t / 2, x2: cx + w / 2 - t / 2, z2: cz + d / 2 - t / 2, height: h, thickness: t, openings: op.south }),
    ...wallBoxes({ x1: cx - w / 2 + t / 2, z1: cz - d / 2 + t / 2, x2: cx - w / 2 + t / 2, z2: cz + d / 2 - t / 2, height: h, thickness: t, openings: op.west, clamp: zIn }),
    ...wallBoxes({ x1: cx + w / 2 - t / 2, z1: cz - d / 2 + t / 2, x2: cx + w / 2 - t / 2, z2: cz + d / 2 - t / 2, height: h, thickness: t, openings: op.east, clamp: zIn }),
  ];
  for (const iw of b.interior ?? []) {
    const alongX = iw.z1 === iw.z2;
    out.push(...wallBoxes({
      x1: cx + iw.x1, z1: cz + iw.z1, x2: cx + iw.x2, z2: cz + iw.z2,
      height: h, thickness: t, openings: iw.openings, kind: 'interior',
      clamp: alongX ? xIn : zIn,
    }));
  }
  if (b.roof) out.push(box(cx - w / 2, h, cz - d / 2, cx + w / 2, h + tuning.roofThickness, cz + d / 2, 'roof'));
  return out;
}

// The floor index someone at height `y` (their feet) is on: the highest floor at or below them,
// with a step of slack. On a flight of stairs that is the floor being left or climbed from.
export function floorAt(world: Pick<WorldData, 'floors'>, y: number, slack = worldBuild.floorAtSlack): number {
  let floor = world.floors[0].floor;
  for (const entry of world.floors) if (entry.y <= y + slack) floor = entry.floor;
  return floor;
}

// Map data -> world. The ground is a box too, so collision and raycasts need no special case.
// A MapGraph (rooms + floors) goes to world/graphWorld.ts; the legacy Map shape is built here.
// Either way the world is:
//   { map, staticBoxes, dynamicBoxes, boxes (combined read view), size,
//     floors : [{ floor, y }] lowest first,
//     doors  : door definitions for world/door.ts (base `y` optional, default 0),
//     stairs : flights between floors (graphWorld.ts), empty on a flat map,
//     spawn  : { x, y?, z, yaw } with no mission,   facing(position) -> a default yaw there }
export function buildWorld(
  map: MapData | MapGraph,
  tuning: WorldBuildTuning = worldBuild,
  options?: BuildGraphWorldOptions,
): WorldData {
  if (isMapGraph(map)) return buildGraphWorld(map, tuning, options);
  const half = map.size / 2;
  const boxes: Box[] = [box(-half, -tuning.groundThickness, -half, half, 0, half, 'ground')];
  for (const w of map.walls ?? []) boxes.push(...wallBoxes(w));
  for (const b of map.buildings ?? []) boxes.push(...buildingBoxes(b, tuning));
  for (const p of map.boxes ?? []) {
    const y = p.y ?? 0;
    boxes.push(box(p.x - p.width / 2, y, p.z - p.depth / 2, p.x + p.width / 2, y + p.height, p.z + p.depth / 2, p.kind ?? 'prop'));
  }
  Object.freeze(boxes);
  return {
    map, staticBoxes: boxes, dynamicBoxes: [], size: map.size,
    get boxes() { return [...this.staticBoxes, ...this.dynamicBoxes]; },
    floors: [{ floor: 0, y: 0 }], doors: map.doors ?? [], stairs: [],
    spawn: map.playerSpawn, facing: () => map.playerSpawn?.yaw ?? 0,
  };
}
