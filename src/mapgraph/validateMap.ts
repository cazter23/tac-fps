import { feel as defaultFeel } from '../config/feel.ts';
import { mapGraph as defaultMapGraph } from '../config/mapGraph.ts';
import { longCorridors } from './corridors.ts';
import type { CorridorPortal } from './corridors.ts';
import {
  containsPoint, isFootprint, isPosition, isTraversable, overlaps, sharedWall, stairGeometry, wallPortal,
} from './geometry.ts';
import type { StairsConnection, StairGeometry, WallConnection, WallPortal } from './geometry.ts';
import type {
  Footprint, MapGraphConnection, MapGraphRoom, Vec3,
} from '../types/index.ts';

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const label = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const positive = (value: unknown): boolean => Number.isFinite(value) && (value as number) > 0;
const nonnegative = (value: unknown): boolean => Number.isFinite(value) && (value as number) >= 0;
const optional = (value: unknown, checkFn: (value: unknown) => boolean): boolean =>
  value === undefined || checkFn(value);

export interface ValidateMapOptions {
  feel?: {
    body: { radius: number; standHeight: number };
    move: { stepHeight: number };
    vault: { minHeight: number; maxHeight: number };
  };
  mapGraph?: {
    stairs: { maxPitchDegrees: number };
  };
}

export interface MapValidationResult {
  errors: string[];
  warnings: string[];
}

interface Gap extends WallPortal {
  floor: number;
}

interface Flight {
  id: string;
  shape: StairGeometry;
  rooms: Record<number, string>;
}

type RowVisitor = (row: Record<string, unknown>, path: string) => void;

export function validateMap(graph: unknown, options: ValidateMapOptions = {}): MapValidationResult {
  const feelCfg = options.feel ?? defaultFeel;
  const mapGraphCfg = options.mapGraph ?? defaultMapGraph;
  const errors: string[] = [];
  const warnings: string[] = [];
  const check = (valid: boolean, message: string): boolean => {
    if (!valid) errors.push(message);
    return valid;
  };
  if (!check(record(graph), 'MapGraph must be an object')) return { errors, warnings };
  const graphRecord = graph as Record<string, unknown>;

  function rows(
    key: string,
    visit: RowVisitor,
    { required = false, withId = true }: { required?: boolean; withId?: boolean } = {},
  ): void {
    const list = graphRecord[key];
    if (!check(Array.isArray(list), `${key} must be an array`)) return;
    const entries = list as unknown[];
    if (required) check(entries.length > 0, `${key} must contain at least one entry`);
    const ids = new Set<string>();
    for (const [index, entry] of entries.entries()) {
      const path = `${key}[${index}]`;
      if (!check(record(entry), `${path} must be an object`)) continue;
      const entryRecord = entry as Record<string, unknown>;
      if (!withId) {
        visit(entryRecord, path);
      } else if (check(label(entryRecord.id), `${path} needs an id`)
        && check(!ids.has(entryRecord.id as string), `${path} has duplicate id "${entryRecord.id as string}"`)) {
        ids.add(entryRecord.id as string);
        visit(entryRecord, `${key} "${entryRecord.id as string}"`);
      }
    }
  }

  check(label(graphRecord.id) && label(graphRecord.name), 'MapGraph needs an id and name');
  check(positive(graphRecord.wallThickness), 'wallThickness must be positive');

  const floors = new Map<number, number>();
  rows('floors', (row, path) => {
    const { floor, y } = row;
    if (check(Number.isSafeInteger(floor) && Number.isFinite(y), `${path} needs an integer floor and finite base Y`)
        && check(!floors.has(floor as number), `Duplicate floor ${floor as number}`)) {
      floors.set(floor as number, y as number);
    }
  }, { required: true, withId: false });
  check(floors.get(0) === 0, 'Floor 0 must have base Y = 0');
  let lastY = -Infinity;
  for (const [floor, y] of [...floors].sort(([a], [b]) => a - b)) {
    check(y > lastY, `Floor ${floor} base Y must increase with floor index`);
    lastY = y;
  }

  const rooms = new Map<string, MapGraphRoom>();
  rows('rooms', (room, path) => {
    const { id, floor, footprint, ceilingHeight, tags } = room;
    check(optional(room.allowSingleEntry, label), `${path} allowSingleEntry needs a nonempty reason`);
    if (!check(floors.has(floor as number), `${path} references missing floor ${floor as number}`)
        || !check(isFootprint(footprint), `${path} needs a valid X/Z footprint`)
        || !check(positive(ceilingHeight), `${path} needs positive ceiling height`)
        || !check(Array.isArray(tags) && tags.every(label)
          && tags.includes('interior') !== tags.includes('exterior')
          && (!tags.includes('open-boundary') || tags.includes('exterior')),
        `${path} needs interior or exterior tags (open-boundary is exterior only)`)) return;
    for (const other of rooms.values()) {
      check(floor !== other.floor || !overlaps(footprint as Footprint, other.footprint),
        `${path} overlaps room "${other.id}" on floor ${floor as number}`);
    }
    rooms.set(id as string, room as unknown as MapGraphRoom);
  }, { required: true });

  function anchor(entry: unknown, path: string): MapGraphRoom | null {
    const entryRecord = entry as Record<string, unknown> | null | undefined;
    const room = rooms.get(entryRecord?.roomId as string);
    if (!check(room !== undefined, `${path} references missing room "${entryRecord?.roomId as string}"`) || !room || !entryRecord) {
      return null;
    }
    const point = entryRecord.position;
    if (!check(isPosition(point), `${path} needs finite x, y and z`)
      || !check(containsPoint(room.footprint, point as Vec3)
        && (point as Vec3).y === floors.get(room.floor),
        `${path} is outside room "${room.id}" at its floor elevation`)) return null;
    return room;
  }

  const gaps: Gap[] = [];
  const flights: Flight[] = [];
  const traversable: CorridorPortal[] = [];
  rows('connections', (connection, path) => {
    const { kind, width } = connection;
    if (kind === 'stairs') {
      const lower = anchor(connection.lower, `${path} lower landing`);
      const upper = anchor(connection.upper, `${path} upper landing`);
      if (!lower || !upper) return;
      const a = (connection.lower as { position: Vec3 }).position;
      const b = (connection.upper as { position: Vec3 }).position;
      if (!check(lower.floor < upper.floor, `${path} needs ordered landings on distinct floors`)
        || !check((a.x === b.x) !== (a.z === b.z), `${path} needs a nonzero axis-aligned stair run`)
        || !check(positive(width), `${path} needs a positive width`)) return;
      const shape = stairGeometry(connection as StairsConnection);
      const { maxPitchDegrees } = mapGraphCfg.stairs;
      // A guideline, like the corridor limit: steep fixtures still validate, with a warning.
      if (shape.tread < feelCfg.body.radius || shape.pitchDegrees > maxPitchDegrees) {
        warnings.push(`${path} is too steep: ${shape.steps} steps of ${shape.tread.toFixed(2)} m at ${shape.pitchDegrees.toFixed(1)}°`
          + ` (a tread needs ${feelCfg.body.radius} m and the pitch limit is ${maxPitchDegrees}°)`);
      }
      flights.push({ id: connection.id as string, shape, rooms: { [lower.floor]: lower.id, [upper.floor]: upper.id } });
      if (isTraversable(connection as MapGraphConnection)) {
        traversable.push({ kind: 'stairs', rooms: [lower.id, upper.id] });
      }
      return;
    }

    if (!check(['door', 'opening', 'window'].includes(kind as string), `${path} has unknown kind "${kind as string}"`)
        || !check(Array.isArray(connection.rooms) && (connection.rooms as unknown[]).length === 2,
          `${path} needs two room ids`)) return;
    const roomIds = connection.rooms as string[];
    const [a, b] = roomIds.map(id => rooms.get(id));
    if (!check(a !== undefined && b !== undefined,
      `${path} references missing room "${a ? roomIds[1] : roomIds[0]}"`) || !a || !b) return;
    const wall = sharedWall(a, b);
    if (!check(wall !== null, `${path} needs a shared wall between "${a.id}" and "${b.id}"`) || !wall) return;

    const sill = kind === 'window' ? connection.sill : 0;
    const { at, top } = connection;
    if (!check(Number.isFinite(at) && positive(width), `${path} needs a finite centre and positive width`)
        || !check(nonnegative(sill) && Number.isFinite(top) && (top as number) > (sill as number)
          && (top as number) <= Math.min(a.ceilingHeight, b.ceilingHeight), `${path} has invalid sill or top height`)
        || !check(kind === 'window' || connection.sill === undefined, `${path} cannot have a sill`)
        || !check(kind !== 'door' || ['min', 'max'].includes(connection.hinge as string),
          `${path} needs a min or max hinge`)) return;

    const y = floors.get(a.floor);
    if (y === undefined) return;
    const gap: Gap = { ...wallPortal(connection as unknown as WallConnection, wall, y), floor: a.floor };
    if (!check(gap.from >= wall.from && gap.to <= wall.to, `${path} does not fit the shared wall`)) return;
    const collision = gaps.find(other => gap.floor === other.floor && gap.axis === other.axis
      && gap.at === other.at && gap.from < other.to && other.from < gap.to);
    if (!check(!collision, `${path} overlaps gap "${collision?.id}"`)) return;
    gaps.push(gap);
    if (isTraversable(connection as MapGraphConnection)) traversable.push(gap);
  });

  // A door or opening into a room with stairs must lead onto a landing or a walkway beside the
  // flight. The run's footprint is the open shaft on the upper floor and the side of the steps on
  // the lower one, so a gap facing it is a drop or a ledge. Windows are not walking routes.
  if (positive(graphRecord.wallThickness)) {
    const body = 2 * feelCfg.body.radius;
    const face = (graphRecord.wallThickness as number) / 2;
    for (const gap of gaps) {
      if (gap.kind === 'window') continue;
      for (const { id, shape, rooms: landingRooms } of flights) {
        const landingRoom = landingRooms[gap.floor];
        if (!landingRoom || !gap.rooms.includes(landingRoom)) continue;
        const side = { from: shape.centre - shape.width / 2, to: shape.centre + shape.width / 2 };
        // Along the wall, the flight covers its length (a side wall) or its width (an end wall).
        const facing = gap.axis === shape.axis ? shape : side;
        const blocked = Math.min(gap.to, facing.to) - Math.max(gap.from, facing.from);
        if (blocked <= 0) continue;
        const clear = gap.axis === shape.axis
          ? Math.min(Math.abs(gap.at - side.from), Math.abs(gap.at - side.to)) - face
          : Math.min(Math.abs(gap.at - shape.from), Math.abs(gap.at - shape.to)) - face;
        check(clear >= body - 1e-9 || gap.width - blocked >= body - 1e-9,
          `connections "${gap.id}" opens onto the stair run "${id}" instead of a landing`
          + ` (${Math.max(0, clear).toFixed(2)} m clear; a body needs ${body} m)`);
      }
    }
  }

  rows('cover', (item, path) => {
    const room = rooms.get(item.roomId as string);
    if (!check(room !== undefined, `${path} references missing room "${item.roomId as string}"`)
      || !room
      || !check(isFootprint(item.footprint), `${path} needs a valid X/Z footprint`)
      || !check(positive(item.height) && typeof item.standable === 'boolean',
        `${path} needs a positive height and standable flag`)) return;
    const { minX, minZ, maxX, maxZ } = item.footprint as Footprint;
    check(containsPoint(room.footprint, { x: minX, z: minZ })
      && containsPoint(room.footprint, { x: maxX, z: maxZ }), `${path} is outside room "${room.id}"`);
    if (!item.standable) return;
    const height = item.height as number;
    const accessible = height <= feelCfg.move.stepHeight
      || (height >= feelCfg.vault.minHeight && height <= feelCfg.vault.maxHeight);
    const clearance = room.tags.includes('exterior') || room.ceilingHeight >= height + feelCfg.body.standHeight;
    if (!accessible || !clearance) warnings.push(`${path} exceeds the step, vault or standing clearance limits`);
  });

  rows('anchors', (entry, path) => {
    anchor(entry, path);
    check(optional(entry.role, role => role === 'hostage'), `${path} has invalid role`);
  });

  rows('ambientEmitters', (emitter, path) => {
    check(optional(emitter.gain, nonnegative), `${path} gain must be finite and nonnegative`);
    if (emitter.kind === 'generator' || emitter.kind === 'tv') {
      check(isPosition(emitter.position) && positive(emitter.radius),
        `${path} needs a finite position and positive radius`);
    } else if (emitter.kind === 'rain' || emitter.kind === 'wind') {
      check(floors.has(emitter.floor as number) && isFootprint(emitter.footprint),
        `${path} needs an existing floor and valid footprint`);
    } else {
      errors.push(`${path} has unknown emitter kind "${emitter.kind as string}"`);
    }
  });

  const neighbors = new Map<string, string[]>([...rooms.keys()].map((id): [string, string[]] => [id, []]));
  for (const { rooms: [a, b] } of traversable) {
    neighbors.get(a)?.push(b);
    neighbors.get(b)?.push(a);
  }
  const first = rooms.keys().next().value as string | undefined;
  const reachable = new Set<string>(first === undefined ? [] : [first]);
  for (const id of reachable) {
    for (const neighbor of neighbors.get(id) ?? []) reachable.add(neighbor);
  }
  for (const [id, routes] of neighbors) {
    if (!reachable.has(id)) errors.push('Room "' + id + '" is unreachable from "' + first + '"');
    const room = rooms.get(id);
    if (routes.length < 2 && !(room && label(room.allowSingleEntry))) {
      errors.push('Room "' + id + '" has fewer than two ways in');
    }
  }
  warnings.push(...longCorridors(rooms, traversable));
  return { errors, warnings };
}
