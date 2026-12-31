import { isTraversable, roomEdges, sharedWall, wallPortal } from './geometry.ts';
import type { RoomEdge } from './geometry.ts';
import type {
  Axis, DerivedPortal, DerivedWallSegment, Footprint, MapGraph, MapGraphAnchor, MapGraphRoom,
  MissionData, PlanShape, XZ,
} from '../types/index.ts';

interface GraphIndex {
  rooms: Map<string, MapGraphRoom>;
  elevations: Map<number, number>;
}

export interface DerivedWalls {
  segments: DerivedWallSegment[];
  portals: DerivedPortal[];
}

export interface WalkableRoom {
  id: string;
  floor: number;
  y: number;
  outline: XZ[];
}

export interface WalkableObstacle {
  id: string;
  roomId: string;
  floor: number;
  outline: XZ[];
  height: number;
  standable: boolean;
}

export interface WalkableOutline {
  rooms: WalkableRoom[];
  obstacles: WalkableObstacle[];
  links: DerivedPortal[];
}

interface LinePointsInput {
  axis: Axis;
  at: number;
  from: number;
  to: number;
}

function indexGraph(graph: MapGraph): GraphIndex {
  return {
    rooms: new Map(graph.rooms.map(room => [room.id, room])),
    elevations: new Map(graph.floors.map(({ floor, y }) => [floor, y])),
  };
}

const wallKey = ({ floor, axis, at }: { floor: number; axis: Axis; at: number }): string =>
  [floor, axis, at].join(':');
const copyAnchor = ({ roomId, position }: MapGraphAnchor): MapGraphAnchor =>
  ({ roomId, position: { ...position } });

function portalsOf(graph: MapGraph, { rooms, elevations }: GraphIndex): DerivedPortal[] {
  return graph.connections.map(connection => {
    if (connection.kind === 'stairs') {
      const lower = copyAnchor(connection.lower);
      const upper = copyAnchor(connection.upper);
      return { id: connection.id, kind: 'stairs', width: connection.width, lower, upper };
    }
    const [a, b] = connection.rooms.map(id => rooms.get(id)!) as [MapGraphRoom, MapGraphRoom];
    return {
      ...wallPortal(connection, sharedWall(a, b)!, elevations.get(a.floor)!),
      floor: a.floor,
      thickness: graph.wallThickness,
    };
  });
}

// Each line can have a different neighbor on either side of every breakpoint.
function wallLines(rooms: MapGraphRoom[]): Map<string, Array<RoomEdge & { room: MapGraphRoom }>> {
  const lines = new Map<string, Array<RoomEdge & { room: MapGraphRoom }>>();
  for (const room of rooms) {
    for (const edge of roomEdges(room)) {
      const key = wallKey({ floor: room.floor, ...edge });
      if (!lines.has(key)) lines.set(key, []);
      lines.get(key)!.push({ ...edge, room });
    }
  }
  return lines;
}

export function deriveWalls(graph: MapGraph): DerivedWalls {
  const index = indexGraph(graph);
  const portals = portalsOf(graph, index);
  const gapsByLine = new Map<string, Array<Exclude<DerivedPortal, { kind: 'stairs' }>>>();
  for (const gap of portals) {
    if (gap.kind === 'stairs') continue;
    const key = wallKey(gap);
    if (!gapsByLine.has(key)) gapsByLine.set(key, []);
    gapsByLine.get(key)!.push(gap);
  }

  const segments: DerivedWallSegment[] = [];
  for (const [key, edges] of wallLines(graph.rooms)) {
    const cuts = [...new Set(edges.flatMap(({ from, to }) => [from, to]))].sort((a, b) => a - b);
    const { axis, at, room: { floor } } = edges[0]!;
    const base = index.elevations.get(floor)!;
    const gaps = (gapsByLine.get(key) ?? []).sort((a, b) => a.from - b.from);
    for (let i = 1; i < cuts.length; i += 1) {
      const from = cuts[i - 1]!;
      const to = cuts[i]!;
      const rooms = edges.filter(edge => edge.from <= from && edge.to >= to).map(edge => edge.room);
      if (!rooms.length || (rooms.length === 1 && rooms[0]!.tags.includes('open-boundary'))) continue;
      const top = base + Math.max(...rooms.map(room => room.ceilingHeight));
      const roomIds = rooms.map(room => room.id);
      const emit = (start: number, end: number, minY: number, maxY: number, part: DerivedWallSegment['part'], portalId?: string): void => {
        if (start < end && minY < maxY) {
          segments.push({ floor, axis, at, from: start, to: end, minY, maxY, thickness: graph.wallThickness, roomIds: [...roomIds], part, ...(portalId !== undefined && { portalId }) });
        }
      };
      let cursor = from;
      for (const gap of gaps) {
        const start = Math.max(from, gap.from);
        const end = Math.min(to, gap.to);
        if (start >= end) continue;
        emit(cursor, start, base, top, 'wall');
        emit(start, end, base, gap.minY, 'sill', gap.id);
        emit(start, end, gap.maxY, top, 'lintel', gap.id);
        cursor = end;
      }
      emit(cursor, to, base, top, 'wall');
    }
  }
  return { segments, portals };
}

function outline({ minX, minZ, maxX, maxZ }: Footprint): XZ[] {
  return [{ x: minX, z: minZ }, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, { x: minX, z: maxZ }];
}

export function deriveWalkableOutline(graph: MapGraph): WalkableOutline {
  const index = indexGraph(graph);
  return {
    rooms: graph.rooms.map(room => ({
      id: room.id, floor: room.floor, y: index.elevations.get(room.floor)!, outline: outline(room.footprint),
    })),
    obstacles: graph.cover.map(item => ({
      id: item.id, roomId: item.roomId, floor: index.rooms.get(item.roomId)!.floor,
      outline: outline(item.footprint), height: item.height, standable: item.standable,
    })),
    links: portalsOf(graph, index).filter((_, i) => isTraversable(graph.connections[i]!)),
  };
}

function linePoints({ axis, at, from, to }: LinePointsInput): { from: XZ; to: XZ } {
  return axis === 'x'
    ? { from: { x: from, z: at }, to: { x: to, z: at } }
    : { from: { x: at, z: from }, to: { x: at, z: to } };
}

function xz({ x, z }: XZ): XZ {
  return { x, z };
}

export function derivePlan(graph: MapGraph, floor = 0, mission?: MissionData): PlanShape[] {
  const roomFloor = new Map(graph.rooms.map(room => [room.id, room.floor]));
  const { segments, portals } = deriveWalls(graph);
  const shapes: PlanShape[] = [
    ...graph.rooms.filter(room => room.floor === floor).map(room => ({
      type: room.tags.includes('exterior') ? 'exterior' as const : 'room' as const, id: room.id, footprint: { ...room.footprint },
    })),
    ...graph.cover.filter(item => roomFloor.get(item.roomId) === floor).map(item => ({
      type: 'cover' as const, id: item.id, footprint: { ...item.footprint },
    })),
    ...segments.filter(segment => segment.floor === floor && segment.part === 'wall').map(segment => ({
      type: 'wall' as const, ...linePoints(segment),
    })),
  ];
  for (const portal of portals) {
    if (portal.kind === 'stairs') {
      if (roomFloor.get(portal.lower.roomId) === floor) {
        shapes.push({ type: 'stairs-up', id: portal.id, from: xz(portal.lower.position), to: xz(portal.upper.position) });
      }
      if (roomFloor.get(portal.upper.roomId) === floor) {
        shapes.push({ type: 'stairs-down', id: portal.id, from: xz(portal.upper.position), to: xz(portal.lower.position) });
      }
    } else if (portal.floor === floor) {
      shapes.push({ type: portal.kind, id: portal.id, ...linePoints(portal) });
    }
  }
  const y = graph.floors.find(entry => entry.floor === floor)?.y;
  for (const entry of mission?.insertionPoints ?? []) {
    if (entry.position.y === y) shapes.push({ type: 'insertion', id: entry.id, position: xz(entry.position) });
  }
  const extraction = mission?.extractionPoint?.position;
  if (extraction && extraction.y === y) shapes.push({ type: 'extraction', position: xz(extraction) });
  return shapes;
}
