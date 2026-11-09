import { feel } from '../config/feel.js';
import { longCorridors } from './corridors.js';
import { containsPoint, isFootprint, isPosition, isTraversable, overlaps, sharedWall, wallPortal } from './geometry.js';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const label = value => typeof value === 'string' && value.trim().length > 0;
const positive = value => Number.isFinite(value) && value > 0;
const nonnegative = value => Number.isFinite(value) && value >= 0;
const optional = (value, check) => value === undefined || check(value);

export function validateMap(graph) {
  const errors = [];
  const warnings = [];
  const check = (valid, message) => {
    if (!valid) errors.push(message);
    return valid;
  };
  if (!check(record(graph), 'MapGraph must be an object')) return { errors, warnings };

  function rows(key, visit, { required = false, withId = true } = {}) {
    const list = graph[key];
    if (!check(Array.isArray(list), `${key} must be an array`)) return;
    if (required) check(list.length > 0, `${key} must contain at least one entry`);
    const ids = new Set();
    for (const [index, entry] of list.entries()) {
      const path = `${key}[${index}]`;
      if (!check(record(entry), `${path} must be an object`)) continue;
      if (!withId) {
        visit(entry, path);
      } else if (check(label(entry.id), `${path} needs an id`)
        && check(!ids.has(entry.id), `${path} has duplicate id "${entry.id}"`)) {
        ids.add(entry.id);
        visit(entry, `${key} "${entry.id}"`);
      }
    }
  }

  check(label(graph.id) && label(graph.name), 'MapGraph needs an id and name');
  check(positive(graph.wallThickness), 'wallThickness must be positive');

  const floors = new Map();
  rows('floors', ({ floor, y }, path) => {
    if (check(Number.isSafeInteger(floor) && Number.isFinite(y), `${path} needs an integer floor and finite base Y`)
        && check(!floors.has(floor), `Duplicate floor ${floor}`)) floors.set(floor, y);
  }, { required: true, withId: false });
  check(floors.get(0) === 0, 'Floor 0 must have base Y = 0');
  let lastY = -Infinity;
  for (const [floor, y] of [...floors].sort(([a], [b]) => a - b)) {
    check(y > lastY, `Floor ${floor} base Y must increase with floor index`);
    lastY = y;
  }

  const rooms = new Map();
  rows('rooms', (room, path) => {
    const { id, floor, footprint, ceilingHeight, tags } = room;
    if (!check(floors.has(floor), `${path} references missing floor ${floor}`)
        || !check(isFootprint(footprint), `${path} needs a valid X/Z footprint`)
        || !check(positive(ceilingHeight), `${path} needs positive ceiling height`)
        || !check(Array.isArray(tags) && tags.every(label)
          && tags.includes('interior') !== tags.includes('exterior')
          && (!tags.includes('open-boundary') || tags.includes('exterior')),
        `${path} needs interior or exterior tags (open-boundary is exterior only)`)) return;
    for (const other of rooms.values()) {
      check(floor !== other.floor || !overlaps(footprint, other.footprint),
        `${path} overlaps room "${other.id}" on floor ${floor}`);
    }
    rooms.set(id, room);
  }, { required: true });

  function anchor(entry, path) {
    const room = rooms.get(entry?.roomId);
    if (!check(room, `${path} references missing room "${entry?.roomId}"`)) return null;
    const point = entry.position;
    if (!check(isPosition(point), `${path} needs finite x, y and z`)
      || !check(containsPoint(room.footprint, point) && point.y === floors.get(room.floor),
        `${path} is outside room "${room.id}" at its floor elevation`)) return null;
    return room;
  }

  const gaps = [];
  const traversable = [];
  rows('connections', (connection, path) => {
    const { kind, width } = connection;
    if (kind === 'stairs') {
      const lower = anchor(connection.lower, `${path} lower landing`);
      const upper = anchor(connection.upper, `${path} upper landing`);
      if (!lower || !upper) return;
      const a = connection.lower.position;
      const b = connection.upper.position;
      if (check(lower.floor < upper.floor, `${path} needs ordered landings on distinct floors`)
        && check((a.x === b.x) !== (a.z === b.z), `${path} needs a nonzero axis-aligned stair run`)
        && check(positive(width), `${path} needs a positive width`)
        && isTraversable(connection)) traversable.push({ kind, rooms: [lower.id, upper.id] });
      return;
    }

    if (!check(['door', 'opening', 'window'].includes(kind), `${path} has unknown kind "${kind}"`)
        || !check(Array.isArray(connection.rooms) && connection.rooms.length === 2,
          `${path} needs two room ids`)) return;
    const [a, b] = connection.rooms.map(id => rooms.get(id));
    if (!check(a && b, `${path} references missing room "${a ? connection.rooms[1] : connection.rooms[0]}"`)) return;
    const wall = sharedWall(a, b);
    if (!check(wall, `${path} needs a shared wall between "${a.id}" and "${b.id}"`)) return;

    const sill = kind === 'window' ? connection.sill : 0;
    const { at, top } = connection;
    if (!check(Number.isFinite(at) && positive(width), `${path} needs a finite centre and positive width`)
        || !check(nonnegative(sill) && Number.isFinite(top) && top > sill
          && top <= Math.min(a.ceilingHeight, b.ceilingHeight), `${path} has invalid sill or top height`)
        || !check(kind === 'window' || connection.sill === undefined, `${path} cannot have a sill`)
        || !check(kind !== 'door' || ['min', 'max'].includes(connection.hinge), `${path} needs a min or max hinge`)) return;

    const y = floors.get(a.floor);
    const gap = { ...wallPortal(connection, wall, y), floor: a.floor };
    if (!check(gap.from >= wall.from && gap.to <= wall.to, `${path} does not fit the shared wall`)) return;
    const collision = gaps.find(other => gap.floor === other.floor && gap.axis === other.axis
      && gap.at === other.at && gap.from < other.to && other.from < gap.to);
    if (!check(!collision, `${path} overlaps gap "${collision?.id}"`)) return;
    gaps.push(gap);
    if (isTraversable(connection)) traversable.push(gap);
  });

  rows('cover', (item, path) => {
    const room = rooms.get(item.roomId);
    if (!check(room, `${path} references missing room "${item.roomId}"`)
      || !check(isFootprint(item.footprint), `${path} needs a valid X/Z footprint`)
      || !check(positive(item.height) && typeof item.standable === 'boolean', `${path} needs a positive height and standable flag`)) return;
    const { minX, minZ, maxX, maxZ } = item.footprint;
    check(containsPoint(room.footprint, { x: minX, z: minZ })
      && containsPoint(room.footprint, { x: maxX, z: maxZ }), `${path} is outside room "${room.id}"`);
    if (!item.standable) return;
    const { height } = item;
    const accessible = height <= feel.move.stepHeight || (height >= feel.vault.minHeight && height <= feel.vault.maxHeight);
    const clearance = room.tags.includes('exterior') || room.ceilingHeight >= height + feel.body.standHeight;
    if (!accessible || !clearance) warnings.push(`${path} exceeds the step, vault or standing clearance limits`);
  });

  const spawnIds = new Set();
  function spawn(entry, path) {
    anchor(entry, path);
    check(!spawnIds.has(entry.id), `${path} duplicates another actor id`);
    spawnIds.add(entry.id);
    check(optional(entry.yaw, Number.isFinite), `${path} yaw must be finite`);
  }
  rows('enemySpawns', (entry, path) => {
    spawn(entry, path);
    check(label(entry.archetype), `${path} needs an archetype`);
    if (entry.patrolRoute === undefined || !check(Array.isArray(entry.patrolRoute), `${path} needs a patrol array`)) return;
    for (const [index, point] of entry.patrolRoute.entries()) {
      const waypoint = `${path} patrol waypoint ${index}`;
      if (anchor(point, waypoint)) {
        check(optional(point.wait, nonnegative) && optional(point.yaw, Number.isFinite), `${waypoint} has invalid wait or yaw`);
      }
    }
  });
  rows('civilianSpawns', (entry, path) => {
    spawn(entry, path);
    check(['cower', 'flee'].includes(entry.behavior) && optional(entry.archetype, label), `${path} has invalid behavior or archetype`);
  });

  const starts = new Set();
  rows('insertionPoints', (entry, path) => {
    const room = anchor(entry, path);
    if (room) starts.add(room.id);
    check(label(entry.name) && label(entry.exposure), `${path} needs a name and exposure`);
  }, { required: true });
  anchor(graph.extractionPoint, 'extractionPoint');

  rows('ambientEmitters', (emitter, path) => {
    check(optional(emitter.gain, nonnegative), `${path} gain must be finite and nonnegative`);
    if (emitter.kind === 'generator' || emitter.kind === 'tv') {
      check(isPosition(emitter.position) && positive(emitter.radius), `${path} needs a finite position and positive radius`);
    } else if (emitter.kind === 'rain' || emitter.kind === 'wind') {
      check(floors.has(emitter.floor) && isFootprint(emitter.footprint), `${path} needs an existing floor and valid footprint`);
    } else {
      errors.push(`${path} has unknown emitter kind "${emitter.kind}"`);
    }
  });

  const neighbors = new Map([...rooms.keys()].map(id => [id, []]));
  for (const { rooms: [a, b] } of traversable) {
    neighbors.get(a).push(b);
    neighbors.get(b).push(a);
  }
  const reachable = new Set(starts);
  for (const id of reachable) {
    for (const neighbor of neighbors.get(id)) reachable.add(neighbor);
  }
  for (const [id, routes] of neighbors) {
    if (starts.size && !reachable.has(id)) errors.push(`Room "${id}" is unreachable from insertion`);
    if (routes.length === 1) warnings.push(`Room "${id}" has only one way in`);
  }
  warnings.push(...longCorridors(rooms, traversable));
  return { errors, warnings };
}
