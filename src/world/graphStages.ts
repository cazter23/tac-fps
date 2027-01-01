// Stage helpers for world/graphWorld.ts. PURE LOGIC — no DOM or Three.js.
import { deriveWalls } from '../mapgraph/derive.ts';
import { containsPoint, overlaps, stairGeometry } from '../mapgraph/geometry.ts';
import type { StairGeometry } from '../mapgraph/geometry.ts';
import type { Box, BoxKind, Footprint, Vec3 } from '../types/common.ts';
import type {
  Axis,
  DerivedPortal,
  DoorDef,
  MapFloor,
  MapGraph,
  MapGraphRoom,
  StairInfo,
  WorldBuildTuning,
} from '../types/world.ts';

export interface GraphBuildContext {
  floors: MapFloor[];
  floorY: Map<number, number>;
  below: Map<number, number | undefined>;
  above: Map<number, number | undefined>;
  roomsOn: Map<number, MapGraphRoom[]>;
  roomById: Map<string, MapGraphRoom>;
  roomOnFloor: (floor: number, x: number, z: number) => MapGraphRoom | null;
  isInterior: (room: MapGraphRoom) => boolean;
  roomMetadata: (roomIds: string[]) => Pick<Box, 'roomIds' | 'materialTag'>;
  slabBottom: (floor: number, x: number, z: number) => number;
  tuning: WorldBuildTuning;
  bodyRadius: number;
  wallThickness: number;
  half: number;
}

interface CornerAccum {
  x: number;
  z: number;
  x1: number;
  x_1: number;
  z1: number;
  z_1: number;
  minY: number;
  maxY: number;
  kind: BoxKind;
  roomIds: Set<string>;
}

interface MergedCell {
  key: string;
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: BoxKind): Box => ({
  min: { x: x0, y: y0, z: z0 },
  max: { x: x1, y: y1, z: z1 },
  kind,
});

const uniqueSorted = (values: number[]): number[] => [...new Set(values)].sort((a, b) => a - b);

// Paint a floor plan on the grid formed by every edge coordinate, then merge equal neighbours
// into as few rectangles as a greedy sweep finds. `keyAt(x, z)` names what is at a point (null =
// nothing); the result is [{ key, minX, minZ, maxX, maxZ }].
function mergeCells(xs: number[], zs: number[], keyAt: (x: number, z: number) => string | null): MergedCell[] {
  const nx = xs.length - 1;
  const nz = zs.length - 1;
  const keys: (string | null)[] = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) keys.push(keyAt((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2));
  }
  const used = new Uint8Array(nx * nz);
  const out: MergedCell[] = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const key = keys[j * nx + i];
      if (key === null || used[j * nx + i]) continue;
      let i1 = i;
      while (i1 + 1 < nx && keys[j * nx + i1 + 1] === key && !used[j * nx + i1 + 1]) i1 += 1;
      let j1 = j;
      const rowFree = (row: number): boolean => {
        for (let k = i; k <= i1; k++) if (keys[row * nx + k] !== key || used[row * nx + k]) return false;
        return true;
      };
      while (j1 + 1 < nz && rowFree(j1 + 1)) j1 += 1;
      for (let row = j; row <= j1; row++) for (let k = i; k <= i1; k++) used[row * nx + k] = 1;
      out.push({ key, minX: xs[i], minZ: zs[j], maxX: xs[i1 + 1], maxZ: zs[j1 + 1] });
    }
  }
  return out;
}

const edgesOf = (footprints: Footprint[]): { xs: number[]; zs: number[] } => ({
  xs: footprints.flatMap((f) => [f.minX, f.maxX]),
  zs: footprints.flatMap((f) => [f.minZ, f.maxZ]),
});

// A stair's footprint pieces in world X/Z: along-run distances d0..d1 from the lower landing.
function runRect(shape: StairGeometry, lower: Vec3, d0: number, d1: number): Footprint {
  const a = lower[shape.axis] + shape.up * d0;
  const b = lower[shape.axis] + shape.up * d1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const s0 = shape.centre - shape.width / 2;
  const s1 = shape.centre + shape.width / 2;
  return shape.axis === 'x' ? { minX: lo, maxX: hi, minZ: s0, maxZ: s1 } : { minX: s0, maxX: s1, minZ: lo, maxZ: hi };
}

// A panel standing on the floor along each edge of the shaft except the head (where you walk
// in). An edge with no room for a body between it and the room's wall needs none.
function railingBoxes(
  shape: StairGeometry,
  shaft: Footprint,
  room: MapGraphRoom,
  y: number,
  ctx: GraphBuildContext,
): Box[] {
  const { height, thickness: w } = ctx.tuning.railing;
  const body = 2 * ctx.bodyRadius;
  const along: Axis = shape.axis;                       // the run's axis
  const across: Axis = along === 'x' ? 'z' : 'x';
  const key = (axis: Axis, end: 'min' | 'max'): keyof Footprint =>
    (end + axis.toUpperCase()) as keyof Footprint;      // 'min' + 'X' -> 'minX'
  const lo = (axis: Axis): number => shaft[key(axis, 'min')];
  const hi = (axis: Axis): number => shaft[key(axis, 'max')];
  if (hi(along) - lo(along) < 1e-6) return [];
  const room0 = (axis: Axis): number => room.footprint[key(axis, 'min')] + ctx.wallThickness / 2; // inner wall faces
  const room1 = (axis: Axis): number => room.footprint[key(axis, 'max')] - ctx.wallThickness / 2;
  // A rail as [along0, along1, across0, across1].
  const rails: [number, number, number, number][] = [];
  const footEnd = shape.up > 0 ? 'min' : 'max';         // the end of the shaft farthest from the head
  const a0 = lo(along) - (footEnd === 'min' ? w : 0);
  const a1 = hi(along) + (footEnd === 'max' ? w : 0);
  if (lo(across) - room0(across) >= body) rails.push([a0, a1, lo(across) - w, lo(across)]);
  if (room1(across) - hi(across) >= body) rails.push([a0, a1, hi(across), hi(across) + w]);
  const beyond = footEnd === 'min' ? lo(along) - room0(along) : room1(along) - hi(along);
  if (beyond >= body) {
    rails.push(footEnd === 'min'
      ? [lo(along) - w, lo(along), lo(across), hi(across)]
      : [hi(along), hi(along) + w, lo(across), hi(across)]);
  }
  return rails.map(([p0, p1, q0, q1]) => (along === 'x'
    ? box(p0, y, q0, p1, y + height, q1, 'railing')
    : box(q0, y, p0, q1, y + height, p1, 'railing')));
}

// --- stairs: steps, the opening above them, its railing -----------------------------------
export function buildStairsStage(
  graph: MapGraph,
  ctx: GraphBuildContext,
): { boxes: Box[]; stairs: StairInfo[]; openings: Map<number, Footprint[]> } {
  const boxes: Box[] = [];
  const stairs: StairInfo[] = [];
  const openings = new Map<number, Footprint[]>(ctx.floors.map(({ floor }) => [floor, []])); // floor -> rects cut out of its slab

  for (const connection of graph.connections) {
    if (connection.kind !== 'stairs') continue;
    const shape = stairGeometry(connection);
    const upperRoom = ctx.roomById.get(connection.upper.roomId);
    const lowerRoom = ctx.roomById.get(connection.lower.roomId);
    if (!shape || !upperRoom || !lowerRoom) continue;

    const lower = connection.lower.position;
    const upper = connection.upper.position;
    const mid = runRect(shape, lower, 0, shape.run);
    const underside = ctx.slabBottom(upperRoom.floor, (mid.minX + mid.maxX) / 2, (mid.minZ + mid.maxZ) / 2);
    const stairMetadata = ctx.roomMetadata([connection.lower.roomId, connection.upper.roomId]);

    // The first step (1-based) a standing body can't clear the floor above from. A body on step k
    // reaches a body's width back down the run, so the floor is cut open that much earlier.
    let tight = shape.steps;
    for (let i = 1; i <= shape.steps; i++) {
      const top = i === shape.steps ? upper.y : lower.y + i * shape.riser;
      const r = runRect(shape, lower, (i - 1) * shape.tread, i * shape.tread);
      boxes.push({
        ...box(r.minX, lower.y, r.minZ, r.maxX, top, r.maxZ, 'stairs'),
        ...stairMetadata,
        portalId: connection.id,
      });
      if (i < tight && top + ctx.tuning.stairs.headroom > underside) tight = i;
    }
    const firstOpen = Math.max(1, tight - Math.ceil(2 * ctx.bodyRadius / shape.tread));
    // The last step is flush with the upper floor: it fills its own share of the cut, and the
    // shaft (what is left open) stops where it starts.
    const cut = runRect(shape, lower, (firstOpen - 1) * shape.tread, shape.run);
    const shaft = runRect(shape, lower, (firstOpen - 1) * shape.tread, (shape.steps - 1) * shape.tread);
    openings.get(upperRoom.floor)?.push(cut);
    stairs.push({
      id: connection.id, ...shape, lower: { ...lower }, upper: { ...upper },
      lowerRoomId: connection.lower.roomId, upperRoomId: connection.upper.roomId,
      lowerFloor: lowerRoom.floor, upperFloor: upperRoom.floor,
      shaft,
    });
    const railingMetadata = ctx.roomMetadata([upperRoom.id]);
    for (const railing of railingBoxes(shape, shaft, upperRoom, upper.y, ctx)) {
      boxes.push({ ...railing, ...railingMetadata, portalId: connection.id });
    }
  }

  return { boxes, stairs, openings };
}

// --- floor slabs and terrain ---------------------------------------------------------------
export function buildFloorSlabsStage(ctx: GraphBuildContext, openings: Map<number, Footprint[]>): Box[] {
  const boxes: Box[] = [];
  for (const { floor, y } of ctx.floors) {
    const rooms = ctx.roomsOn.get(floor) ?? [];
    const belowFloor = ctx.below.get(floor);
    const under = belowFloor === undefined ? [] : (ctx.roomsOn.get(belowFloor) ?? []);
    const holes = openings.get(floor) ?? [];
    const terrain = floor === 0;
    const { xs, zs } = edgesOf([...rooms, ...under].map((room) => room.footprint).concat(holes));
    if (terrain) { xs.push(-ctx.half, ctx.half); zs.push(-ctx.half, ctx.half); }
    const inBounds = (x: number, z: number): boolean => Math.abs(x) < ctx.half && Math.abs(z) < ctx.half;
    const cells = mergeCells(uniqueSorted(xs), uniqueSorted(zs), (x, z) => {
      if (holes.some((hole) => containsPoint(hole, { x, z }))) return null;
      const room = ctx.roomOnFloor(floor, x, z);
      if (!room && !(terrain && inBounds(x, z))) return null;
      return `${ctx.slabBottom(floor, x, z)}:${room?.id ?? ''}`;
    });
    for (const { key, minX, minZ, maxX, maxZ } of cells) {
      const separator = key.indexOf(':');
      const bottom = Number(key.slice(0, separator));
      const room = ctx.roomById.get(key.slice(separator + 1));
      const kind = room && ctx.isInterior(room) ? 'floor' : 'ground';
      boxes.push({
        ...box(minX, bottom, minZ, maxX, y, maxZ, kind),
        ...ctx.roomMetadata(room ? [room.id] : []),
      });
    }
  }
  return boxes;
}

// --- roofs ---------------------------------------------------------------------------------
export function buildRoofsStage(ctx: GraphBuildContext): Box[] {
  const boxes: Box[] = [];
  const t = ctx.wallThickness;
  for (const { floor, y } of ctx.floors) {
    const over = ctx.above.get(floor);
    if (over === 0) continue;                     // the ground floor and its terrain cover everything below
    const rooms = (ctx.roomsOn.get(floor) ?? []).filter(ctx.isInterior);
    const covering = over === undefined ? [] : (ctx.roomsOn.get(over) ?? []);
    const { xs, zs } = edgesOf([...rooms, ...covering].map((room) => room.footprint));
    const cells = mergeCells(uniqueSorted(xs), uniqueSorted(zs), (x, z) => {
      const room = rooms.find((candidate) => containsPoint(candidate.footprint, { x, z }));
      if (!room || covering.some((candidate) => containsPoint(candidate.footprint, { x, z }))) return null;
      return String(y + room.ceilingHeight);
    });
    for (const { key, minX, minZ, maxX, maxZ } of cells) {
      const top = Number(key);
      const roomIds = rooms
        .filter(room => y + room.ceilingHeight === top && overlaps(room.footprint, { minX, minZ, maxX, maxZ }))
        .map(room => room.id);
      boxes.push({
        ...box(minX - t / 2, top, minZ - t / 2, maxX + t / 2, top + ctx.tuning.roofThickness, maxZ + t / 2, 'roof'),
        ...ctx.roomMetadata(roomIds),
      });
    }
  }
  return boxes;
}

// --- walls and outside corner posts --------------------------------------------------------
export function buildWallsAndCornersStage(
  graph: MapGraph,
  ctx: GraphBuildContext,
): { boxes: Box[]; portals: DerivedPortal[] } {
  const boxes: Box[] = [];
  const t = ctx.wallThickness;
  const { segments, portals } = deriveWalls(graph);
  const corners = new Map<string, CornerAccum>();   // "floor:x:z" -> what ends there
  for (const s of segments) {
    const kind: BoxKind = s.roomIds.length === 2 && s.roomIds.every((id) => {
      const room = ctx.roomById.get(id);
      return room !== undefined && ctx.isInterior(room);
    }) ? 'interior' : 'wall';
    const wall = s.axis === 'x'
      ? box(s.from, s.minY, s.at - t / 2, s.to, s.maxY, s.at + t / 2, kind)
      : box(s.at - t / 2, s.minY, s.from, s.at + t / 2, s.maxY, s.to, kind);
    boxes.push({ ...wall, ...ctx.roomMetadata(s.roomIds), ...(s.portalId !== undefined && { portalId: s.portalId }) });
    for (const [along, dir] of [[s.from, 1], [s.to, -1]] as const) {
      const x = s.axis === 'x' ? along : s.at;
      const z = s.axis === 'x' ? s.at : along;
      const key = `${s.floor}:${x}:${z}`;
      let c = corners.get(key);
      if (!c) {
        c = { x, z, x1: 0, x_1: 0, z1: 0, z_1: 0, minY: Infinity, maxY: -Infinity, kind: 'interior', roomIds: new Set() };
        corners.set(key, c);
      }
      c[`${s.axis}${dir === 1 ? '1' : '_1'}` as 'x1' | 'x_1' | 'z1' | 'z_1'] += 1;
      c.minY = Math.min(c.minY, s.minY);
      c.maxY = Math.max(c.maxY, s.maxY);
      for (const id of s.roomIds) c.roomIds.add(id);
      if (kind === 'wall') c.kind = 'wall';
    }
  }
  // Two walls meeting in an L leave the outer quarter of the corner open; a post closes it.
  for (const c of corners.values()) {
    const alongX = (c.x1 > 0 ? 1 : 0) + (c.x_1 > 0 ? 1 : 0);
    const alongZ = (c.z1 > 0 ? 1 : 0) + (c.z_1 > 0 ? 1 : 0);
    if (alongX === 1 && alongZ === 1) {
      boxes.push({
        ...box(c.x - t / 2, c.minY, c.z - t / 2, c.x + t / 2, c.maxY, c.z + t / 2, c.kind),
        ...ctx.roomMetadata([...c.roomIds]),
      });
    }
  }
  return { boxes, portals };
}

// --- cover and doors -----------------------------------------------------------------------
export function buildCoverAndDoorsStage(
  graph: MapGraph,
  ctx: GraphBuildContext,
  portals: DerivedPortal[],
): { boxes: Box[]; doors: DoorDef[] } {
  const boxes: Box[] = [];
  for (const item of graph.cover) {
    const room = ctx.roomById.get(item.roomId);
    const y = room ? ctx.floorY.get(room.floor) : undefined;
    if (y === undefined) continue;
    const f = item.footprint;
    boxes.push({
      ...box(f.minX, y, f.minZ, f.maxX, y + item.height, f.maxZ, 'prop'),
      ...ctx.roomMetadata([item.roomId]),
      id: item.id,
      propId: item.id,
      standable: item.standable,
    });
  }

  type WallPortal = Exclude<DerivedPortal, { kind: 'stairs' }>;
  const doors: DoorDef[] = portals
    .filter((portal): portal is WallPortal => portal.kind === 'door')
    .map((portal) => ({
      id: portal.id,
      x: portal.axis === 'x' ? (portal.from + portal.to) / 2 : portal.at,
      z: portal.axis === 'x' ? portal.at : (portal.from + portal.to) / 2,
      y: portal.minY,
      width: portal.width,
      height: portal.maxY - portal.minY,
      thickness: ctx.tuning.doorThickness,
      axis: portal.axis,
      hinge: portal.hinge,
      floor: portal.floor,
      metadata: { ...ctx.roomMetadata(portal.rooms), portalId: portal.id },
    }));

  return { boxes, doors };
}
