// Multi-floor navigation (world/navGrid.ts): one grid layer per floor, linked by stairs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { nightingale } from '../src/config/maps/nightingale.ts';
import { deriveWalkableOutline } from '../src/mapgraph/derive.ts';
import type { MapGraph, NavPoint, NavWaypoint, Vec3 } from '../src/types/index.ts';
import { fitsAt, groundFollow, pushOut } from '../src/world/collision.ts';
import type { CollisionWorld } from '../src/world/collision.ts';
import { makeHeadlessGame, testMap } from './helpers/headlessGame.ts';
import { stairwellMap } from './helpers/mapGraph.ts';

const guard = config.enemies.guard.body;
const anchor = (id: string): Vec3 => nightingale.anchors.find(entry => entry.id === id)!.position;
// The same map with every door taken off its hinges: route tests are about the geometry. (An
// open leaf is a real obstacle the grid does not model; guards opening doors is in floorsAi.test.ts.)
function withoutDoors(map: MapGraph): MapGraph {
  const copy = structuredClone(map);
  copy.connections = copy.connections.map((connection) => {
    if (connection.kind !== 'door') return connection;
    const { hinge: _hinge, ...rest } = connection;
    return { ...rest, kind: 'opening' as const };
  });
  return copy;
}
const length = (from: NavPoint, path: readonly NavWaypoint[]): number => path.reduce((sum, p, i) => {
  const a = i ? path[i - 1] : from;
  return sum + Math.hypot(p.x - a.x, p.y - (a.y ?? 0), p.z - a.z);
}, 0);

// Walk a guard body along a path the way the AI does (straight legs, pushed out of walls, feet
// following the ground) and report where it ends up. Proves a route is physically walkable.
function walk(world: CollisionWorld, from: NavPoint, path: readonly NavWaypoint[]) {
  const pos = { x: from.x, y: from.y ?? 0, z: from.z };
  let lowest = pos.y;
  let highest = pos.y;
  for (const wp of path) {
    for (let i = 0; i < 4000; i++) {
      const dx = wp.x - pos.x;
      const dz = wp.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) break;
      const stepLength = Math.min(0.03, d);
      pos.x += (dx / d) * stepLength;
      pos.z += (dz / d) * stepLength;
      pushOut(world, pos, guard.radius, pos.y + guard.stepHeight, pos.y + guard.height);
      assert.ok(groundFollow(world, pos, guard.radius, guard.stepHeight), `no ground at ${pos.x.toFixed(2)}, ${pos.z.toFixed(2)}`);
      lowest = Math.min(lowest, pos.y);
      highest = Math.max(highest, pos.y);
    }
    assert.ok(Math.hypot(wp.x - pos.x, wp.z - pos.z) < 0.1, `stuck before ${JSON.stringify(wp)} at ${JSON.stringify(pos)}`);
    // At the foot of a flight the body still overlaps the first two steps, so its feet are up to two risers high.
    assert.ok(Math.abs(wp.y - pos.y) < 0.45, `waypoint ${JSON.stringify(wp)} is not at the walker's height ${pos.y}`);
  }
  return { pos, lowest, highest };
}

test('a flat map still navigates on its one floor, and waypoints carry its height', () => {
  const g = makeHeadlessGame({ map: testMap({ walls: [{ x1: -4, z1: -5, x2: 4, z2: -5, height: 2.4, thickness: 0.3 }] }) });
  const from = { x: 0, z: -3 };
  const path = g.nav.findPath(from, { x: 0, z: -8 }, { snap: 0.3 });
  assert.ok(path && path.length >= 2);
  assert.ok(path.every(p => p.y === 0));
  assert.deepEqual(g.nav.locate({ x: 0, z: 0 }), { layer: 0, y: 0 });
  assert.equal(g.nav.walkable({ x: 0, z: 0 }, { x: 3, z: 3 }), true);
  assert.equal(g.nav.walkable({ x: 0, z: -3 }, { x: 0, z: -8 }), false);
  walk(g.world, from, path);
});

test('a route between floors goes landing to landing up the flight', () => {
  const g = makeHeadlessGame({ map: withoutDoors(stairwellMap()) });
  const hall = { x: 2, y: 0, z: -12 };
  const holding = { x: 2, y: -3.2, z: -12 };
  const [flight] = g.world.stairs;

  const down = g.nav.findPath(hall, holding, { snap: 0.3 });
  assert.ok(down);
  const top = down.findIndex(p => p.x === flight.upper.x && p.y === 0 && p.z === flight.upper.z);
  assert.ok(top >= 0, 'the route visits the upper landing');
  assert.deepEqual(down[top + 1], flight.lower);
  assert.deepEqual(down.at(-1), holding);
  assert.ok(down.slice(0, top + 1).every(p => p.y === 0) && down.slice(top + 1).every(p => p.y === -3.2));
  const walked = walk(g.world, hall, down);
  assert.deepEqual([walked.highest, walked.lowest], [0, -3.2]);

  const up = g.nav.findPath(holding, hall, { snap: 0.3 });
  assert.ok(up);
  const foot = up.findIndex(p => p.z === flight.lower.z && p.y === -3.2 && p.x === flight.lower.x);
  assert.deepEqual(up[foot + 1], flight.upper);
  walk(g.world, holding, up);
  // The trip is the hall, the flight and the holding room: longer than the 3.2 m between the points.
  assert.ok(length(hall, down) > 15 && Math.abs(length(hall, down) - length(holding, up)) < 1.5);

  // Same spot on the plan, different floors: not a straight walk, and not "already there".
  assert.equal(g.nav.walkable(hall, holding), false);
  assert.notDeepEqual(g.nav.findPath(hall, holding, { snap: 1 }), []);
  assert.deepEqual(g.nav.findPath(holding, { x: 2.2, y: -3.2, z: -12 }, { snap: 1 }), []);
});

test('a point is placed by the ground under it: feet, a sound at head height, a body on the stairs', () => {
  const g = makeHeadlessGame({ map: stairwellMap() });
  assert.deepEqual(g.nav.locate({ x: 2, y: 0, z: -12 }), { layer: 1, y: 0 });
  assert.deepEqual(g.nav.locate({ x: 2, y: 1.6, z: -12 }), { layer: 1, y: 0 });
  assert.deepEqual(g.nav.locate({ x: 2, y: -3.2, z: -12 }), { layer: 0, y: -3.2 });
  assert.deepEqual(g.nav.locate({ x: 2, y: -1.7, z: -12 }), { layer: 0, y: -3.2 });
  const [flight] = g.world.stairs;
  const mid = { x: 7, y: -1.6, z: -12 };
  const at = g.nav.locate(mid);
  assert.equal(at.flight, 0);
  assert.ok(at.d !== undefined && Math.abs(at.d - 2.5) < 1e-9 && at.y > -3.2 && at.y < 0);
  // The first step and the last two are within a step of a floor, so they belong to that floor.
  assert.equal(g.nav.locate({ x: 7, y: -3, z: flight.lower.z + 0.1 }).layer, 0);
  assert.equal(g.nav.locate({ x: 7, y: 0, z: flight.upper.z - 0.1 }).layer, 1);
});

test('routes that start or end part-way up a flight use the nearer landing', () => {
  const g = makeHeadlessGame({ map: withoutDoors(stairwellMap()) });
  const [flight] = g.world.stairs;
  const low = { x: 7, y: -2.6, z: -13.6 };    // three steps up
  const high = { x: 7, y: -0.6, z: -10.4 };   // three steps from the top
  const hall = { x: 2, y: 0, z: -12 };
  const holding = { x: 2, y: -3.2, z: -12 };

  // On the same flight: straight there.
  assert.equal(g.nav.walkable(low, high), true);
  assert.equal(g.nav.findPath(low, high, { snap: 0.3 })!.length, 1);
  // From the flight: first to a landing, whichever suits the destination.
  assert.deepEqual(g.nav.findPath(high, hall, { snap: 0.3 })![0], flight.upper);
  assert.deepEqual(g.nav.findPath(low, holding, { snap: 0.3 })![0], flight.lower);
  assert.deepEqual(g.nav.findPath(low, hall, { snap: 0.3 })![0], flight.upper);
  walk(g.world, low, g.nav.findPath(low, hall, { snap: 0.3 })!);
  // Onto the flight: to a landing, then the spot itself.
  const toHigh = g.nav.findPath(hall, high, { snap: 0.3 })!;
  assert.deepEqual(toHigh.at(-2), flight.upper);
  assert.ok(Math.abs(toHigh.at(-1)!.x - high.x) < 1e-9 && Math.abs(toHigh.at(-1)!.z - high.z) < 1e-9);
  const toLow = g.nav.findPath(hall, low, { snap: 0.3 })!;
  assert.ok(toLow.some(p => p.x === flight.upper.x && p.z === flight.upper.z), 'from upstairs you come down the flight');
  assert.equal(g.nav.walkable(hall, high), false);
});

test('a shut door between the floors blocks the route unless the walker may open it', () => {
  const g = makeHeadlessGame({ map: stairwellMap() });
  const hall = { x: 2, y: 0, z: -12 };
  const holding = { x: 2, y: -3.2, z: -12 };
  assert.equal(g.nav.findPath(hall, holding, { snap: 0.3 }), null);
  assert.ok(g.nav.findPath(hall, holding, { snap: 0.3, openDoors: true }));
  g.doors.open(g.doors.byId('hall-door')!);
  assert.equal(g.nav.findPath(hall, holding, { snap: 0.3 }), null, 'the basement door is still shut');
  g.doors.open(g.doors.byId('holding-door')!);
  assert.ok(g.nav.findPath(hall, holding, { snap: 0.3 }));
});

test('Nightingale: every anchor is reachable, and a guard body can walk the routes', () => {
  const g = makeHeadlessGame({ map: withoutDoors(nightingale) });
  assert.equal(g.doors.list.length, 0);
  const start = anchor('yard-post');
  for (const entry of nightingale.anchors) {
    const path = g.nav.findPath(start, entry.position, { snap: 0.3 });
    assert.ok(path, `no route to ${entry.id}`);
    if (path.length) assert.ok(Math.hypot(path.at(-1)!.x - entry.position.x, path.at(-1)!.z - entry.position.z) <= 0.3 + 1e-9, entry.id);
    if (path.length) assert.equal(path.at(-1)!.y, entry.position.y, entry.id);
  }
  // The long way round, on foot: service gate to the hostage, then out to extraction.
  const toHostage = g.nav.findPath(anchor('service-approach'), anchor('holding-position'), { snap: 0.3 })!;
  const there = walk(g.world, anchor('service-approach'), toHostage);
  assert.equal(there.pos.y, -3.2);
  const out = g.nav.findPath(there.pos, anchor('extraction-approach'), { snap: 0.3 })!;
  assert.equal(walk(g.world, there.pos, out).pos.y, 0);
  // Both staircases are real routes: each landing pair is joined by its own flight.
  for (const flight of g.world.stairs) {
    const off = (d: number): Vec3 => ({ ...flight.lower, [flight.axis]: flight.lower[flight.axis] - flight.up * d });
    const beyond = (d: number): Vec3 => ({ ...flight.upper, [flight.axis]: flight.upper[flight.axis] + flight.up * d });
    const path = g.nav.findPath(off(0.3), beyond(0.3), { snap: 0.2 });
    assert.ok(path, flight.id);
    assert.ok(length(off(0.3), path) < Math.hypot(flight.run, flight.rise) + 1.5, `${flight.id} is not used directly`);
    walk(g.world, off(0.3), path);
  }
});

test('Nightingale: every door and opening is a short walk through for a guard, both ways in', () => {
  const g = makeHeadlessGame({ mapId: 'nightingale' });
  const { links } = deriveWalkableOutline(nightingale);
  const floorY = (floor: number): number => g.world.floors.find(entry => entry.floor === floor)!.y;
  const entrances = new Map<string, number>(nightingale.rooms.map(room => [room.id, 0]));
  for (const link of links) {
    if (link.kind === 'stairs') {
      entrances.set(link.lower.roomId, entrances.get(link.lower.roomId)! + 1);
      entrances.set(link.upper.roomId, entrances.get(link.upper.roomId)! + 1);
      continue;
    }
    if (link.kind === 'window') continue;   // the player vaults these; guards and the hostage don't
    const mid = (link.from + link.to) / 2;
    const y = floorY(link.floor);
    const side = (offset: number): Vec3 => (link.axis === 'x' ? { x: mid, y, z: link.at + offset } : { x: link.at + offset, y, z: mid });
    const path = g.nav.findPath(side(-0.7), side(0.7), { snap: 0.2, openDoors: true });
    assert.ok(path, `${link.id}: no way through`);
    assert.ok(length(side(-0.7), path) < 2.5, `${link.id}: the route goes round, not through (${length(side(-0.7), path).toFixed(1)} m)`);
    for (const id of link.rooms) entrances.set(id, entrances.get(id)! + 1);
  }
  // The validator's two-ways-in rule holds for a guard too, without counting any window.
  for (const [id, count] of entrances) assert.ok(count >= 2, `${id} has ${count} walkable entrances`);
  // A standing guard fits at the foot and the head of each flight.
  for (const flight of g.world.stairs) {
    assert.ok(fitsAt(g.world, flight.lower.x, flight.lower.y + guard.stepHeight, flight.lower.z, guard.radius, guard.height - guard.stepHeight));
    assert.ok(fitsAt(g.world, flight.upper.x, flight.upper.y, flight.upper.z, guard.radius, guard.height));
  }
});
