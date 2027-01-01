// MapGraph (src/types/world.ts) → the same box world the legacy Map builder makes, so
// collision, raycasts, doors, navigation and the view need no special case. PURE LOGIC.
//
// What gets built, per floor:
//   floors   : a slab under every room. Thin where a room on the floor below sits under it (the
//              slab is that room's ceiling), `groundThickness` otherwise. Floor 0 also gets flat
//              terrain out to the edge of the world.
//   stairs   : solid steps from the lower landing to the upper one. The floor above is cut open
//              where a step lacks headroom, and the opening gets a railing on every side but the head.
//   walls    : deriveWalls() segments as boxes (door and window gaps, sills, lintels), plus a post
//              in each outside corner.
//   roofs    : over interior rooms with no floor above them.
//   cover    : one box per cover item, standing on its room's floor.
//   doors    : definitions for world/door.ts, one per door connection, at the floor's elevation.
//
// Box kinds: 'ground' | 'floor' | 'wall' | 'interior' | 'roof' | 'prop' | 'stairs' | 'railing'.
import { feel as defaultFeel } from '../config/feel.ts';
import { worldBuild } from '../config/worldBuild.ts';
import { containsPoint } from '../mapgraph/geometry.ts';
import { validateMap } from '../mapgraph/validateMap.ts';
import type { ValidateMapOptions } from '../mapgraph/validateMap.ts';
import type { Box, Vec3, XZ } from '../types/common.ts';
import type { MapGraph, MapGraphRoom, WorldBuildTuning, WorldData } from '../types/world.ts';
import {
  buildCoverAndDoorsStage,
  buildFloorSlabsStage,
  buildRoofsStage,
  buildStairsStage,
  buildWallsAndCornersStage,
} from './graphStages.ts';
import type { GraphBuildContext } from './graphStages.ts';

export type { WorldBuildTuning };

export interface BuildGraphWorldOptions extends ValidateMapOptions {
  bodyRadius?: number;
}

export const isMapGraph = (map: unknown): map is MapGraph =>
  Array.isArray((map as MapGraph | null | undefined)?.rooms)
  && Array.isArray((map as MapGraph | null | undefined)?.floors);

export function buildGraphWorld(
  graph: MapGraph,
  tuning: WorldBuildTuning = worldBuild,
  options: BuildGraphWorldOptions = {},
): WorldData {
  const { errors } = validateMap(graph, options);
  if (errors.length) throw new Error(`MapGraph "${graph?.id}" cannot be built: ${errors.slice(0, 3).join('; ')}`);

  const bodyRadius = options.bodyRadius ?? options.feel?.body.radius ?? defaultFeel.body.radius;
  const floors = [...graph.floors].sort((a, b) => a.y - b.y).map(({ floor, y }) => ({ floor, y }));
  const floorY = new Map(floors.map(({ floor, y }) => [floor, y]));
  const below = new Map<number, number | undefined>(floors.map(({ floor }, i) => [floor, floors[i - 1]?.floor]));
  const above = new Map<number, number | undefined>(floors.map(({ floor }, i) => [floor, floors[i + 1]?.floor]));
  const roomsOn = new Map<number, MapGraphRoom[]>(
    floors.map(({ floor }) => [floor, graph.rooms.filter((room) => room.floor === floor)]),
  );
  const roomById = new Map(graph.rooms.map((room) => [room.id, room]));
  const roomOnFloor = (floor: number, x: number, z: number): MapGraphRoom | null =>
    roomsOn.get(floor)?.find((room) => containsPoint(room.footprint, { x, z })) ?? null;
  const isInterior = (room: MapGraphRoom): boolean => room.tags.includes('interior');
  const roomMetadata = (roomIds: string[]): Pick<Box, 'roomIds' | 'materialTag'> => {
    if (!roomIds.length) return {};
    const firstRoom = roomById.get(roomIds[0]);
    if (!firstRoom) return { roomIds };
    const shared = firstRoom.tags.filter(tag => roomIds.every(id => roomById.get(id)?.tags.includes(tag)));
    // An explicit material:<name> tag takes precedence over the common room category.
    const materialTag = shared.find(tag => tag.startsWith('material:')) ?? shared[0];
    return { roomIds, ...(materialTag !== undefined && { materialTag }) };
  };
  const roomAt = (pos: Vec3): MapGraphRoom | null => {
    for (let i = floors.length - 1; i >= 0; i--) {
      const { floor, y } = floors[i];
      if (pos.y < y) continue;
      const room = roomsOn.get(floor)?.find(candidate =>
        pos.y < y + candidate.ceilingHeight && containsPoint(candidate.footprint, pos));
      if (room) return room;
    }
    return null;
  };

  // World extent: a square centred on the origin (the navigation grid's layout), with margin.
  const reach = Math.max(...graph.rooms.flatMap(({ footprint: f }) => [f.minX, f.maxX, f.minZ, f.maxZ].map(Math.abs)));
  const size = 2 * Math.ceil(reach + tuning.groundMargin);
  const half = size / 2;

  // The underside of the floor at (x, z) on `floor`: the ceiling of the room below, if any.
  function slabBottom(floor: number, x: number, z: number): number {
    const y = floorY.get(floor) ?? 0;
    const belowFloor = below.get(floor);
    const under = belowFloor === undefined ? null : roomOnFloor(belowFloor, x, z);
    if (!under) return y - tuning.groundThickness;
    const underY = floorY.get(under.floor) ?? 0;
    return Math.min(underY + under.ceilingHeight, y - tuning.minSlabThickness);
  }

  const ctx: GraphBuildContext = {
    floors, floorY, below, above, roomsOn, roomById, roomOnFloor, isInterior, roomMetadata, slabBottom,
    tuning, bodyRadius, wallThickness: graph.wallThickness, half,
  };

  const stairsStage = buildStairsStage(graph, ctx);
  const floorBoxes = buildFloorSlabsStage(ctx, stairsStage.openings);
  const roofBoxes = buildRoofsStage(ctx);
  const wallStage = buildWallsAndCornersStage(graph, ctx);
  const coverDoorStage = buildCoverAndDoorsStage(graph, ctx, wallStage.portals);
  const boxes: Box[] = [
    ...stairsStage.boxes,
    ...floorBoxes,
    ...roofBoxes,
    ...wallStage.boxes,
    ...coverDoorStage.boxes,
  ];

  // With no mission, start at the first anchor (or the middle of the first room).
  const firstRoom = graph.rooms[0];
  const first: Vec3 = graph.anchors[0]?.position ?? {
    x: (firstRoom.footprint.minX + firstRoom.footprint.maxX) / 2,
    y: floorY.get(firstRoom.floor) ?? 0,
    z: (firstRoom.footprint.minZ + firstRoom.footprint.maxZ) / 2,
  };
  // Face the middle of the map: an insertion point outside the wall looks at the compound.
  const centre = {
    x: (Math.min(...graph.rooms.map((room) => room.footprint.minX)) + Math.max(...graph.rooms.map((room) => room.footprint.maxX))) / 2,
    z: (Math.min(...graph.rooms.map((room) => room.footprint.minZ)) + Math.max(...graph.rooms.map((room) => room.footprint.maxZ))) / 2,
  };
  const facing = ({ x, z }: XZ | Vec3): number =>
    (Math.hypot(centre.x - x, centre.z - z) < 1e-6 ? 0 : Math.atan2(-(centre.x - x), -(centre.z - z)));

  Object.freeze(boxes);
  return {
    map: graph, staticBoxes: boxes, dynamicBoxes: [], size, floors, doors: coverDoorStage.doors, stairs: stairsStage.stairs,
    get boxes() { return [...this.staticBoxes, ...this.dynamicBoxes]; },
    topology: { roomsById: roomById, portals: [...graph.connections], roomAt },
    spawn: { ...first, yaw: facing(first) },
    facing,
  };
}
