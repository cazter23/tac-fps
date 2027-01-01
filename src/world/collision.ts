// Collision and ray queries against the world's axis-aligned boxes. No physics engine.
// The player body is a vertical cylinder: a circle (radius r) in XZ plus a y range.
// Pure logic; positions are plain {x,y,z}.
import { worldBuild } from '../config/worldBuild.ts';
import type { Box, RayHit, Vec3 } from '../types/common.ts';
import type { WorldData } from '../types/world.ts';

export type CollisionWorld = Pick<WorldData, 'boxes'> & Partial<Pick<WorldData, 'staticBoxes' | 'dynamicBoxes'>>;

const EPS = 1e-4;
const DDA_EPS = 1e-9;
const MAX_GRID_CELLS = 65536;
const EMPTY_CELL = new Int32Array(0);

interface StaticSpatialGrid {
  boxes: readonly Box[];
  cellSize: number;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  originX: number;
  originZ: number;
  nx: number;
  nz: number;
  cells: Int32Array[];
  stamp: Uint32Array;
  queryStamp: number;
  pushScratch: number[];
}

const staticGridCache = new WeakMap<readonly Box[], StaticSpatialGrid>();

const clampInt = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

function buildStaticSpatialGrid(boxes: readonly Box[], configuredCellSize: number): StaticSpatialGrid {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.min.x < minX) minX = b.min.x;
    if (b.min.y < minY) minY = b.min.y;
    if (b.min.z < minZ) minZ = b.min.z;
    if (b.max.x > maxX) maxX = b.max.x;
    if (b.max.y > maxY) maxY = b.max.y;
    if (b.max.z > maxZ) maxZ = b.max.z;
  }

  let cellSize = configuredCellSize > 0 ? configuredCellSize : 4;
  const spanX = Math.max(0, maxX - minX) + EPS;
  const spanZ = Math.max(0, maxZ - minZ) + EPS;
  let nx = Math.max(1, Math.floor(spanX / cellSize) + 1);
  let nz = Math.max(1, Math.floor(spanZ / cellSize) + 1);
  if (nx * nz > MAX_GRID_CELLS) {
    const scale = Math.sqrt((nx * nz) / MAX_GRID_CELLS);
    cellSize *= scale;
    nx = Math.max(1, Math.floor(spanX / cellSize) + 1);
    nz = Math.max(1, Math.floor(spanZ / cellSize) + 1);
  }

  const originX = minX;
  const originZ = minZ;
  const buckets: (number[] | null)[] = new Array<number[] | null>(nx * nz).fill(null);

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const cx0 = clampInt(Math.floor((b.min.x - originX - EPS) / cellSize), 0, nx - 1);
    const cx1 = clampInt(Math.floor((b.max.x - originX + EPS) / cellSize), 0, nx - 1);
    const cz0 = clampInt(Math.floor((b.min.z - originZ - EPS) / cellSize), 0, nz - 1);
    const cz1 = clampInt(Math.floor((b.max.z - originZ + EPS) / cellSize), 0, nz - 1);
    for (let cz = cz0; cz <= cz1; cz++) {
      const row = cz * nx;
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = row + cx;
        let bucket = buckets[key];
        if (bucket === null) {
          bucket = [];
          buckets[key] = bucket;
        }
        bucket.push(i);
      }
    }
  }

  const cells: Int32Array[] = new Array<Int32Array>(nx * nz);
  for (let i = 0; i < buckets.length; i++) {
    const bucket = buckets[i];
    cells[i] = bucket === null ? EMPTY_CELL : Int32Array.from(bucket);
  }

  return {
    boxes,
    cellSize,
    minX,
    minY,
    minZ,
    maxX,
    maxY,
    maxZ,
    originX,
    originZ,
    nx,
    nz,
    cells,
    stamp: new Uint32Array(boxes.length),
    queryStamp: 0,
    pushScratch: [],
  };
}

function getStaticGrid(world: CollisionWorld): StaticSpatialGrid | null {
  const staticBoxes = world.staticBoxes;
  if (
    staticBoxes === undefined
    || world.dynamicBoxes === undefined
    || staticBoxes.length === 0
    || !Object.isFrozen(staticBoxes)
  ) {
    return null;
  }
  let grid = staticGridCache.get(staticBoxes);
  if (grid === undefined) {
    grid = buildStaticSpatialGrid(staticBoxes, worldBuild.spatialCellSize);
    staticGridCache.set(staticBoxes, grid);
  }
  return grid;
}

function nextStamp(grid: StaticSpatialGrid): number {
  let s = grid.queryStamp + 1;
  if (s >= 0xffffffff) {
    grid.stamp.fill(0);
    s = 1;
  }
  grid.queryStamp = s;
  return s;
}

function sortTailAscending(arr: number[], start: number): void {
  for (let i = start + 1; i < arr.length; i++) {
    const v = arr[i];
    let j = i - 1;
    while (j >= start && arr[j] > v) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = v;
  }
}

export interface BoxRayHit {
  t: number;
  tFar: number;
  normal: Vec3;
}

export interface CylinderRayHit {
  t: number;
  normal: Vec3;
  point: Vec3;
}

// Ray vs one box (slab method). Returns { t, tFar, normal } for the entry point, or null.
// A ray starting inside the box does not hit it.
export function rayVsBox(o: Vec3, d: Vec3, b: Box, maxT = Infinity): BoxRayHit | null {
  let tNear = -Infinity;
  let tFar = Infinity;
  let nAxis: 'x' | 'y' | 'z' | null = null;
  let nSign = 0;
  for (const axis of ['x', 'y', 'z'] as const) {
    const lo = b.min[axis];
    const hi = b.max[axis];
    if (Math.abs(d[axis]) < 1e-12) {
      if (o[axis] < lo || o[axis] > hi) return null;
      continue;
    }
    let t0 = (lo - o[axis]) / d[axis];
    let t1 = (hi - o[axis]) / d[axis];
    let sign = -1;                       // entering through the min face → normal points −axis
    if (t0 > t1) { [t0, t1] = [t1, t0]; sign = 1; }
    if (t0 > tNear) { tNear = t0; nAxis = axis; nSign = sign; }
    if (t1 < tFar) tFar = t1;
    if (tNear > tFar) return null;
  }
  if (tNear < 0 || tNear > maxT || nAxis === null) return null;
  const normal: Vec3 = { x: 0, y: 0, z: 0 };
  normal[nAxis] = nSign;
  return { t: tNear, tFar, normal };
}

// Nearest box hit along a ray. `dir` must be normalised.
export function raycast(world: CollisionWorld, origin: Vec3, dir: Vec3, maxDist = Infinity): RayHit | null {
  let best: (BoxRayHit & { box: Box }) | null = null;
  const grid = getStaticGrid(world);

  if (grid !== null) {
    let bestIdx = Infinity;
    let tEnter = 0;
    let tExit = maxDist;
    const dxSmall = Math.abs(dir.x) < 1e-12;
    const dySmall = Math.abs(dir.y) < 1e-12;
    const dzSmall = Math.abs(dir.z) < 1e-12;

    if (dxSmall) {
      if (origin.x < grid.minX || origin.x > grid.maxX) tExit = -1;
    } else {
      let t0 = (grid.minX - EPS - origin.x) / dir.x;
      let t1 = (grid.maxX + EPS - origin.x) / dir.x;
      if (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }
      if (t0 > tEnter) tEnter = t0;
      if (t1 < tExit) tExit = t1;
    }

    if (tEnter <= tExit) {
      if (dySmall) {
        if (origin.y < grid.minY || origin.y > grid.maxY) tExit = -1;
      } else {
        let t0 = (grid.minY - EPS - origin.y) / dir.y;
        let t1 = (grid.maxY + EPS - origin.y) / dir.y;
        if (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }
        if (t0 > tEnter) tEnter = t0;
        if (t1 < tExit) tExit = t1;
      }
    }

    if (tEnter <= tExit) {
      if (dzSmall) {
        if (origin.z < grid.minZ || origin.z > grid.maxZ) tExit = -1;
      } else {
        let t0 = (grid.minZ - EPS - origin.z) / dir.z;
        let t1 = (grid.maxZ + EPS - origin.z) / dir.z;
        if (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }
        if (t0 > tEnter) tEnter = t0;
        if (t1 < tExit) tExit = t1;
      }
    }

    if (tEnter <= tExit) {
      const { cells, boxes, nx, nz, originX, originZ, cellSize } = grid;
      if (dxSmall && dzSmall) {
        const cx = clampInt(Math.floor((origin.x - originX) / cellSize), 0, nx - 1);
        const cz = clampInt(Math.floor((origin.z - originZ) / cellSize), 0, nz - 1);
        const cell = cells[cz * nx + cx];
        for (let k = 0; k < cell.length; k++) {
          const idx = cell[k];
          const b = boxes[idx];
          const hit = rayVsBox(origin, dir, b, best ? best.t : maxDist);
          if (hit && (!best || hit.t < best.t || (hit.t === best.t && idx < bestIdx))) {
            best = { ...hit, box: b };
            bestIdx = idx;
          }
        }
      } else {
        const s = nextStamp(grid);
        const { stamp } = grid;
        const startX = origin.x + dir.x * tEnter;
        const startZ = origin.z + dir.z * tEnter;
        let cx = clampInt(Math.floor((startX - originX) / cellSize), 0, nx - 1);
        let cz = clampInt(Math.floor((startZ - originZ) / cellSize), 0, nz - 1);

        let stepX = 0;
        let tMaxX = Infinity;
        let tDeltaX = Infinity;
        if (!dxSmall) {
          stepX = dir.x > 0 ? 1 : -1;
          const nextX = originX + (cx + (stepX > 0 ? 1 : 0)) * cellSize;
          tMaxX = (nextX - origin.x) / dir.x;
          tDeltaX = Math.abs(cellSize / dir.x);
        }

        let stepZ = 0;
        let tMaxZ = Infinity;
        let tDeltaZ = Infinity;
        if (!dzSmall) {
          stepZ = dir.z > 0 ? 1 : -1;
          const nextZ = originZ + (cz + (stepZ > 0 ? 1 : 0)) * cellSize;
          tMaxZ = (nextZ - origin.z) / dir.z;
          tDeltaZ = Math.abs(cellSize / dir.z);
        }

        while (true) {
          const cell = cells[cz * nx + cx];
          for (let k = 0; k < cell.length; k++) {
            const idx = cell[k];
            if (stamp[idx] === s) continue;
            stamp[idx] = s;
            const b = boxes[idx];
            const hit = rayVsBox(origin, dir, b, best ? best.t : maxDist);
            if (hit && (!best || hit.t < best.t || (hit.t === best.t && idx < bestIdx))) {
              best = { ...hit, box: b };
              bestIdx = idx;
            }
          }

          const limit = best ? best.t : tExit;
          if (tMaxX < tMaxZ) {
            if (!(tMaxX <= limit + DDA_EPS && tMaxX <= tExit + DDA_EPS)) break;
            cx += stepX;
            if (cx < 0 || cx >= nx) break;
            tMaxX += tDeltaX;
          } else {
            if (!(tMaxZ <= limit + DDA_EPS && tMaxZ <= tExit + DDA_EPS)) break;
            cz += stepZ;
            if (cz < 0 || cz >= nz) break;
            tMaxZ += tDeltaZ;
          }
        }
      }
    }

    const dyn = world.dynamicBoxes!;
    for (let i = 0; i < dyn.length; i++) {
      const b = dyn[i];
      const hit = rayVsBox(origin, dir, b, best ? best.t : maxDist);
      if (hit && (!best || hit.t < best.t)) best = { ...hit, box: b };
    }
  } else {
    const split = world.staticBoxes !== undefined && world.dynamicBoxes !== undefined;
    for (let group = 0; group < (split ? 2 : 1); group++) {
      const list = split ? (group === 0 ? world.staticBoxes! : world.dynamicBoxes!) : world.boxes;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const hit = rayVsBox(origin, dir, b, best ? best.t : maxDist);
        if (hit && (!best || hit.t < best.t)) best = { ...hit, box: b };
      }
    }
  }

  if (!best) return null;
  return {
    ...best,
    point: { x: origin.x + dir.x * best.t, y: origin.y + dir.y * best.t, z: origin.z + dir.z * best.t },
  };
}

// Does a circle in XZ overlap a box's footprint (strictly, so touching doesn't count)?
export function circleOverlapsBox(x: number, z: number, r: number, b: Box): boolean {
  const cx = Math.min(Math.max(x, b.min.x), b.max.x);
  const cz = Math.min(Math.max(z, b.min.z), b.max.z);
  const dx = x - cx;
  const dz = z - cz;
  return dx * dx + dz * dz < (r - EPS) * (r - EPS);
}

// Highest box top under the circle that is at or below maxY (what you'd stand on).
export function supportHeight(world: CollisionWorld, x: number, z: number, r: number, maxY: number): number {
  let best = -Infinity;
  const grid = getStaticGrid(world);

  if (grid !== null) {
    const qr = Math.abs(r) + EPS;
    if (x + qr >= grid.minX && x - qr <= grid.maxX && z + qr >= grid.minZ && z - qr <= grid.maxZ) {
      const { cells, boxes, stamp, nx, nz, originX, originZ, cellSize } = grid;
      const cx0 = clampInt(Math.floor((x - qr - originX) / cellSize), 0, nx - 1);
      const cx1 = clampInt(Math.floor((x + qr - originX) / cellSize), 0, nx - 1);
      const cz0 = clampInt(Math.floor((z - qr - originZ) / cellSize), 0, nz - 1);
      const cz1 = clampInt(Math.floor((z + qr - originZ) / cellSize), 0, nz - 1);
      const s = nextStamp(grid);
      for (let cz = cz0; cz <= cz1; cz++) {
        const row = cz * nx;
        for (let cx = cx0; cx <= cx1; cx++) {
          const cell = cells[row + cx];
          for (let k = 0; k < cell.length; k++) {
            const idx = cell[k];
            if (stamp[idx] === s) continue;
            stamp[idx] = s;
            const b = boxes[idx];
            if (b.max.y <= maxY + EPS && b.max.y > best && circleOverlapsBox(x, z, r, b)) best = b.max.y;
          }
        }
      }
    }
    const dyn = world.dynamicBoxes!;
    for (let i = 0; i < dyn.length; i++) {
      const b = dyn[i];
      if (b.max.y <= maxY + EPS && b.max.y > best && circleOverlapsBox(x, z, r, b)) best = b.max.y;
    }
    return best;
  }

  const split = world.staticBoxes !== undefined && world.dynamicBoxes !== undefined;
  for (let group = 0; group < (split ? 2 : 1); group++) {
    const list = split ? (group === 0 ? world.staticBoxes! : world.dynamicBoxes!) : world.boxes;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.max.y <= maxY + EPS && b.max.y > best && circleOverlapsBox(x, z, r, b)) best = b.max.y;
    }
  }
  return best;
}

// Keep a walker's feet on the ground as it moves: up a step, down a step, never off a drop.
// Mutates pos.y. Returns false (and leaves y alone) when the ground ahead is more than a step
// down, so guards and the hostage stay on floors and stairs. The player has its own gravity.
export function groundFollow(world: CollisionWorld, pos: Vec3, r: number, stepHeight: number): boolean {
  const ground = supportHeight(world, pos.x, pos.z, r, pos.y + stepHeight);
  if (ground < pos.y - stepHeight - EPS) return false;
  pos.y = ground;
  return true;
}

// Would a cylinder standing at (x, y, z) with this radius and height be free of boxes?
export function fitsAt(world: CollisionWorld, x: number, y: number, z: number, r: number, height: number): boolean {
  const grid = getStaticGrid(world);

  if (grid !== null) {
    const qr = Math.abs(r) + EPS;
    if (x + qr >= grid.minX && x - qr <= grid.maxX && z + qr >= grid.minZ && z - qr <= grid.maxZ) {
      const { cells, boxes, stamp, nx, nz, originX, originZ, cellSize } = grid;
      const cx0 = clampInt(Math.floor((x - qr - originX) / cellSize), 0, nx - 1);
      const cx1 = clampInt(Math.floor((x + qr - originX) / cellSize), 0, nx - 1);
      const cz0 = clampInt(Math.floor((z - qr - originZ) / cellSize), 0, nz - 1);
      const cz1 = clampInt(Math.floor((z + qr - originZ) / cellSize), 0, nz - 1);
      const s = nextStamp(grid);
      for (let cz = cz0; cz <= cz1; cz++) {
        const row = cz * nx;
        for (let cx = cx0; cx <= cx1; cx++) {
          const cell = cells[row + cx];
          for (let k = 0; k < cell.length; k++) {
            const idx = cell[k];
            if (stamp[idx] === s) continue;
            stamp[idx] = s;
            const b = boxes[idx];
            if (b.min.y < y + height - EPS && b.max.y > y + EPS && circleOverlapsBox(x, z, r, b)) return false;
          }
        }
      }
    }
    const dyn = world.dynamicBoxes!;
    for (let i = 0; i < dyn.length; i++) {
      const b = dyn[i];
      if (b.min.y < y + height - EPS && b.max.y > y + EPS && circleOverlapsBox(x, z, r, b)) return false;
    }
    return true;
  }

  const split = world.staticBoxes !== undefined && world.dynamicBoxes !== undefined;
  for (let group = 0; group < (split ? 2 : 1); group++) {
    const list = split ? (group === 0 ? world.staticBoxes! : world.dynamicBoxes!) : world.boxes;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.min.y < y + height - EPS && b.max.y > y + EPS && circleOverlapsBox(x, z, r, b)) return false;
    }
  }
  return true;
}

function pushCircleOutOfBox(pos: { x: number; z: number }, r: number, yMin: number, yMax: number, b: Box): boolean {
  if (b.max.y <= yMin + EPS || b.min.y >= yMax - EPS) return false;
  const cx = Math.min(Math.max(pos.x, b.min.x), b.max.x);
  const cz = Math.min(Math.max(pos.z, b.min.z), b.max.z);
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return false;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    pos.x += (dx / d) * (r - d);
    pos.z += (dz / d) * (r - d);
  } else {
    // Centre is inside the footprint: leave by the nearest side.
    const exits: [number, 'x' | 'z'][] = [
      [b.min.x - r - pos.x, 'x'], [b.max.x + r - pos.x, 'x'],
      [b.min.z - r - pos.z, 'z'], [b.max.z + r - pos.z, 'z'],
    ];
    exits.sort((p, q) => Math.abs(p[0]) - Math.abs(q[0]));
    pos[exits[0][1]] += exits[0][0];
  }
  return true;
}

// Push a circle out of every box whose y range overlaps [yMin, yMax]. Mutates pos.x/pos.z.
// A few passes so inside corners settle. Returns true if anything pushed.
export function pushOut(
  world: CollisionWorld,
  pos: { x: number; z: number },
  r: number,
  yMin: number,
  yMax: number,
  passes = 3,
): boolean {
  let any = false;
  const grid = getStaticGrid(world);

  if (grid !== null) {
    const { cells, boxes, stamp, nx, nz, originX, originZ, cellSize, pushScratch } = grid;
    const dyn = world.dynamicBoxes!;
    const qr = Math.abs(r) + EPS;

    for (let pass = 0; pass < passes; pass++) {
      let moved = false;
      pushScratch.length = 0;
      const s = nextStamp(grid);

      let lastCx0 = -1;
      let lastCx1 = -2;
      let lastCz0 = -1;
      let lastCz1 = -2;

      const collect = (minIdx: number, sortFrom: number): void => {
        if (pos.x + qr < grid.minX || pos.x - qr > grid.maxX || pos.z + qr < grid.minZ || pos.z - qr > grid.maxZ) {
          lastCx0 = -1;
          lastCx1 = -2;
          lastCz0 = -1;
          lastCz1 = -2;
          return;
        }
        const cx0 = clampInt(Math.floor((pos.x - qr - originX) / cellSize), 0, nx - 1);
        const cx1 = clampInt(Math.floor((pos.x + qr - originX) / cellSize), 0, nx - 1);
        const cz0 = clampInt(Math.floor((pos.z - qr - originZ) / cellSize), 0, nz - 1);
        const cz1 = clampInt(Math.floor((pos.z + qr - originZ) / cellSize), 0, nz - 1);
        if (cx0 === lastCx0 && cx1 === lastCx1 && cz0 === lastCz0 && cz1 === lastCz1) return;
        lastCx0 = cx0;
        lastCx1 = cx1;
        lastCz0 = cz0;
        lastCz1 = cz1;
        let added = false;
        for (let cz = cz0; cz <= cz1; cz++) {
          const row = cz * nx;
          for (let cx = cx0; cx <= cx1; cx++) {
            const cell = cells[row + cx];
            for (let k = 0; k < cell.length; k++) {
              const idx = cell[k];
              if (stamp[idx] === s) continue;
              stamp[idx] = s;
              if (idx > minIdx) {
                pushScratch.push(idx);
                added = true;
              }
            }
          }
        }
        if (added) sortTailAscending(pushScratch, sortFrom);
      };

      collect(-1, 0);
      for (let k = 0; k < pushScratch.length; k++) {
        const idx = pushScratch[k];
        if (pushCircleOutOfBox(pos, r, yMin, yMax, boxes[idx])) {
          moved = true;
          collect(idx, k + 1);
        }
      }

      for (let i = 0; i < dyn.length; i++) {
        if (pushCircleOutOfBox(pos, r, yMin, yMax, dyn[i])) moved = true;
      }

      any ||= moved;
      if (!moved) break;
    }
    return any;
  }

  const split = world.staticBoxes !== undefined && world.dynamicBoxes !== undefined;
  for (let pass = 0; pass < passes; pass++) {
    let moved = false;
    for (let group = 0; group < (split ? 2 : 1); group++) {
      const list = split ? (group === 0 ? world.staticBoxes! : world.dynamicBoxes!) : world.boxes;
      for (let i = 0; i < list.length; i++) {
        if (pushCircleOutOfBox(pos, r, yMin, yMax, list[i])) moved = true;
      }
    }
    any ||= moved;
    if (!moved) break;
  }
  return any;
}

// Ray vs a vertical cylinder (axis through (cx, cz), radius r, spanning y0..y1): how bullets
// meet bodies. `dir` must be normalised. Returns { t, point, normal } or null. A ray that
// starts inside the cylinder does not hit it (same rule as rayVsBox).
export function rayVsCylinder(
  o: Vec3,
  d: Vec3,
  cx: number,
  cz: number,
  r: number,
  y0: number,
  y1: number,
  maxT = Infinity,
): CylinderRayHit | null {
  const ox = o.x - cx;
  const oz = o.z - cz;
  if (ox * ox + oz * oz < r * r && o.y > y0 && o.y < y1) return null;
  let best: { t: number; normal: Vec3 } | null = null;
  const consider = (t: number, normal: Vec3): void => {
    if (t >= 0 && t <= maxT && (!best || t < best.t)) best = { t, normal };
  };

  const a = d.x * d.x + d.z * d.z;
  if (a > 1e-12) {
    const b = ox * d.x + oz * d.z;
    const c = ox * ox + oz * oz - r * r;
    const disc = b * b - a * c;
    if (disc >= 0 && c > 0) {
      const t = (-b - Math.sqrt(disc)) / a;
      const y = o.y + d.y * t;
      if (t >= 0 && y >= y0 && y <= y1) {
        consider(t, { x: (ox + d.x * t) / r, y: 0, z: (oz + d.z * t) / r });
      }
    }
  }
  if (Math.abs(d.y) > 1e-12) {
    for (const [yy, ny] of [[y1, 1], [y0, -1]] as const) {
      if (ny * d.y >= 0) continue;                 // only the cap the ray comes through
      const t = (yy - o.y) / d.y;
      const px = ox + d.x * t;
      const pz = oz + d.z * t;
      if (t >= 0 && px * px + pz * pz <= r * r) consider(t, { x: 0, y: ny, z: 0 });
    }
  }
  if (!best) return null;
  const hit = best as { t: number; normal: Vec3 };
  return { ...hit, point: { x: o.x + d.x * hit.t, y: o.y + d.y * hit.t, z: o.z + d.z * hit.t } };
}
