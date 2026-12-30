import { feel } from '../config/feel.ts';
import { mapGraph } from '../config/mapGraph.ts';
import type {
  Axis, Footprint, HingeSide, MapGraphConnection, MapGraphRoom, Vec3, XZ,
} from '../types/index.ts';

export interface RoomEdge {
  axis: Axis;
  at: number;
  from: number;
  to: number;
  side: number;
}

export interface SharedWall {
  axis: Axis;
  at: number;
  from: number;
  to: number;
}

export type WallConnection = Extract<MapGraphConnection, { kind: 'door' | 'opening' | 'window' }>;
export type StairsConnection = Extract<MapGraphConnection, { kind: 'stairs' }>;

export interface WallPortal {
  id: string;
  rooms: [string, string];
  kind: 'door' | 'opening' | 'window';
  width: number;
  axis: Axis;
  at: number;
  from: number;
  to: number;
  minY: number;
  maxY: number;
  hinge?: HingeSide;
}

export interface StairGeometry {
  axis: Axis;
  from: number;
  to: number;
  centre: number;
  width: number;
  up: number;
  run: number;
  rise: number;
  lowerY: number;
  upperY: number;
  steps: number;
  riser: number;
  tread: number;
  pitchDegrees: number;
}

// MapGraph coordinates are in metres. Room and prop footprints use world X/Z bounds.
// See src/types/world.ts for the authored format and docs/ARCHITECTURE.md for coordinate conventions.
export function isFootprint(value: unknown): value is Footprint {
  const footprint = value as Footprint;
  return value != null
    && [footprint.minX, footprint.minZ, footprint.maxX, footprint.maxZ].every(Number.isFinite)
    && footprint.minX < footprint.maxX && footprint.minZ < footprint.maxZ;
}

export function isPosition(value: unknown): value is Vec3 {
  const position = value as Vec3;
  return value != null && [position.x, position.y, position.z].every(Number.isFinite);
}

export function containsPoint(bounds: Footprint, { x, z }: XZ): boolean {
  return bounds.minX <= x && x <= bounds.maxX && bounds.minZ <= z && z <= bounds.maxZ;
}

export function roomEdges(room: MapGraphRoom): RoomEdge[] {
  const { minX, minZ, maxX, maxZ } = room.footprint;
  return [
    { axis: 'x', at: minZ, from: minX, to: maxX, side: 1 },
    { axis: 'x', at: maxZ, from: minX, to: maxX, side: -1 },
    { axis: 'z', at: minX, from: minZ, to: maxZ, side: 1 },
    { axis: 'z', at: maxX, from: minZ, to: maxZ, side: -1 },
  ];
}

export function sharedWall(a: MapGraphRoom, b: MapGraphRoom): SharedWall | null {
  if (a.floor !== b.floor) return null;
  for (const edge of roomEdges(a)) {
    for (const other of roomEdges(b)) {
      if (edge.axis !== other.axis || edge.at !== other.at || edge.side === other.side) continue;
      const from = Math.max(edge.from, other.from);
      const to = Math.min(edge.to, other.to);
      if (from < to) return { axis: edge.axis, at: edge.at, from, to };
    }
  }
  return null;
}

export function isTraversable(connection: MapGraphConnection): boolean {
  if (connection.width < 2 * feel.body.radius) return false;
  if (connection.kind === 'stairs') return true;
  const sill = (connection as { sill?: number }).sill ?? 0;
  return connection.top >= sill + feel.body.crouchHeight
    && (sill <= feel.move.stepHeight || (sill >= feel.vault.minHeight && sill <= feel.vault.maxHeight));
}

export function wallPortal(connection: WallConnection, wall: SharedWall, y: number): WallPortal {
  const { id, rooms, kind, width, top } = connection;
  return {
    id, rooms: [...rooms] as [string, string], kind, width, axis: wall.axis, at: wall.at,
    from: connection.at - width / 2, to: connection.at + width / 2,
    minY: y + ((connection as { sill?: number }).sill ?? 0), maxY: y + top,
    ...(kind === 'door' && { hinge: connection.hinge }),
  };
}

// The shape of a stair connection: where the flight runs and how it is cut into steps.
//   axis          : 'x' | 'z', the world axis the flight runs along
//   from, to      : its extent along that axis (increasing)       centre : its perpendicular coordinate
//   up            : +1 | −1, the direction along `axis` that climbs
//   run, rise     : horizontal length and height, metres          lowerY, upperY : landing elevations
//   steps, riser, tread, pitchDegrees : the fewest risers no taller than mapGraph.stairs.maxRiser
// Step i (1..steps) covers [(i − 1)·tread, i·tread] from the lower landing and tops out at
// lowerY + i·riser, so the last step is flush with the upper floor.
export function stairGeometry({ lower, upper, width }: StairsConnection): StairGeometry {
  const a = lower.position;
  const b = upper.position;
  const axis: Axis = a.x === b.x ? 'z' : 'x';
  const across: Axis = axis === 'x' ? 'z' : 'x';
  const run = Math.abs(b[axis] - a[axis]);
  const rise = b.y - a.y;
  const steps = Math.max(1, Math.ceil(rise / mapGraph.stairs.maxRiser - 1e-9));
  return {
    axis, from: Math.min(a[axis], b[axis]), to: Math.max(a[axis], b[axis]), centre: a[across], width,
    up: Math.sign(b[axis] - a[axis]), run, rise, lowerY: a.y, upperY: b.y,
    steps, riser: rise / steps, tread: run / steps, pitchDegrees: Math.atan2(rise, run) * 180 / Math.PI,
  };
}

export function overlaps(a: Footprint, b: Footprint): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
}
