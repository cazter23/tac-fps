// Regression tests for Wave 1 Track 3B: lazy nav grid allocation, the navGrid helper split
// (navHeap / navStairs), and the per-guard path-check cap in spreadOrders.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { createCompoundDirector } from '../src/enemies/ai/compoundDirector.ts';
import { createEnemy } from '../src/enemies/enemy.ts';
import { createEventBus } from '../src/game/events.ts';
import type { Box, CivilianRecord, CompoundResponseTuning, DoorRecord, EnemyRecord, MapGraph, NavGrid, Vec3 } from '../src/types/index.ts';
import { createNavGrid } from '../src/world/navGrid.ts';
import { createScriptedInput, makeHeadlessGame, testMap } from './helpers/headlessGame.ts';
import { stairwellMap } from './helpers/mapGraph.ts';
import { asInvalid } from './helpers/typing.ts';

const at = (x: number, y = 0): Vec3 => ({ x, y, z: 0 });

// The same map with every door taken off its hinges: route tests are about the geometry.
function withoutDoors(map: MapGraph): MapGraph {
  const copy = structuredClone(map);
  copy.connections = copy.connections.map((connection) => {
    if (connection.kind !== 'door') return connection;
    const { hinge: _hinge, ...rest } = connection;
    return { ...rest, kind: 'opening' as const };
  });
  return copy;
}

test('nav grid builds lazily on a large multi-floor world and still routes accurately', () => {
  const size = 120;
  const slab = (y: number): Box => ({
    min: { x: -size / 2, y: y - 0.5, z: -size / 2 },
    max: { x: size / 2, y, z: size / 2 },
    kind: 'floor',
  });
  const wall = { min: { x: -4, y: 0, z: -10 }, max: { x: 4, y: 3, z: -9.7 }, kind: 'wall' };
  const world = {
    size,
    floors: [{ floor: 0, y: 0 }, { floor: 1, y: 4 }, { floor: 2, y: 8 }],
    boxes: [slab(0), slab(4), slab(8), wall],
    stairs: [],
  };

  const before = process.memoryUsage().arrayBuffers;
  const t0 = performance.now();
  const nav = createNavGrid({ world, radius: 0.3, cell: 0.25 });
  assert.equal(nav.groundBelow({ x: 10, y: 8.4, z: 10 }), 8);
  const elapsed = performance.now() - t0;
  const afterCreate = process.memoryUsage().arrayBuffers;
  const eagerBytes = afterCreate - before;
  assert.ok(eagerBytes < 256 * 1024, `createNavGrid allocated ${eagerBytes} typedarrays bytes before any query`);
  assert.ok(elapsed < 200, `lazy creation + groundBelow took ${elapsed.toFixed(1)} ms`);

  // The first query builds the masks and A* scratch (layers * N * (1 + 2 + 1 + 4 + 4 + 4 + 4)).
  assert.equal(nav.isFree(0, 0, 0), true);
  const afterQuery = process.memoryUsage().arrayBuffers;
  assert.ok(afterQuery - afterCreate > 10 * 1024 * 1024, 'first query built the grid and A* buffers');
  assert.equal(nav.isFree(0, -9.9, 0), false, 'wall cell is blocked');
  assert.equal(nav.isFree(0, 0, 8), true, 'upper floor is walkable');

  const from = { x: 0, y: 0, z: 0 };
  const to = { x: 0, y: 0, z: -20 };
  const path = nav.findPath(from, to, { snap: 0.3 });
  assert.ok(path && path.length >= 2, 'found a route around the wall');
  let length = 0;
  let prev = from;
  for (const p of path) {
    length += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
    prev = p;
  }
  assert.ok(Math.hypot(path.at(-1)!.x - to.x, path.at(-1)!.z - to.z) < 0.4, 'ends at the target');
  assert.ok(length > 20.5, `goes round the wall (${length.toFixed(1)} m)`);
});

test('modular parity: multi-floor stair routes cross landing to landing', () => {
  const g = makeHeadlessGame({ map: withoutDoors(stairwellMap()) });
  const hall = { x: 2, y: 0, z: -12 };
  const holding = { x: 2, y: -3.2, z: -12 };
  const [flight] = g.world.stairs;

  const down = g.nav.findPath(hall, holding, { snap: 0.3 });
  assert.ok(down);
  const top = down.findIndex((p) => p.x === flight.upper.x && p.y === 0 && p.z === flight.upper.z);
  assert.ok(top >= 0, 'the route visits the upper landing');
  assert.deepEqual(down[top + 1], flight.lower);
  assert.deepEqual(down.at(-1), holding);
  assert.ok(down.slice(0, top + 1).every((p) => p.y === 0) && down.slice(top + 1).every((p) => p.y === -3.2));

  const up = g.nav.findPath(holding, hall, { snap: 0.3 });
  assert.ok(up);
  const foot = up.findIndex((p) => p.z === flight.lower.z && p.y === -3.2 && p.x === flight.lower.x);
  assert.deepEqual(up[foot + 1], flight.upper);
  assert.equal(g.nav.walkable(hall, holding), false);
  assert.deepEqual(g.nav.findPath(holding, { x: 2.2, y: -3.2, z: -12 }, { snap: 1 }), []);
  assert.equal(g.nav.locate({ x: 7, y: -1.6, z: -12 }).flight, 0);
});

test('modular parity: closed doors block routing unless openDoors is set', () => {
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

test('modular parity: an open door leaf blocks its footprint and routes go round it', () => {
  const floor = { min: { x: -10, y: -0.5, z: -10 }, max: { x: 10, y: 0, z: 10 }, kind: 'floor' };
  const wallLeft = { min: { x: -10, y: 0, z: -0.1 }, max: { x: -1, y: 3, z: 0.1 }, kind: 'wall' };
  const wallRight = { min: { x: 1, y: 0, z: -0.1 }, max: { x: 10, y: 3, z: 0.1 }, kind: 'wall' };
  const slab = { min: { x: -1, y: 0, z: -0.05 }, max: { x: 1, y: 2.1, z: 0.05 }, kind: 'door' };
  const width = 2;
  const thickness = 0.1;
  const angle = Math.PI / 2;
  const segments = 8;
  const dir = { x: 0, z: 1 };
  const hinge = { x: -1, z: 0 };
  const segLen = width / segments;
  const boxes: Box[] = [];
  for (let k = 0; k < segments; k++) {
    const along = (k + 0.5) * segLen;
    const cx = hinge.x + dir.x * along;
    const cz = hinge.z + dir.z * along;
    const hx = (Math.abs(dir.x) * segLen + Math.abs(dir.z) * thickness) / 2;
    const hz = (Math.abs(dir.z) * segLen + Math.abs(dir.x) * thickness) / 2;
    boxes.push({ min: { x: cx - hx, y: 0, z: cz - hz }, max: { x: cx + hx, y: 2.1, z: cz + hz }, kind: 'door' });
  }
  const door: DoorRecord = {
    id: 'd', x: 0, z: 0, y: 0, width, height: 2.1, thickness, axis: 'x',
    box: slab, along: { x: 1, z: 0 }, normal: { x: 0, z: 1 }, hinge, dir: 1,
    open: true, angle, speed: 0, boxes,
  };
  const world = { size: 20, floors: [{ floor: 0, y: 0 }], stairs: [], boxes: [floor, wallLeft, wallRight] };
  const nav = createNavGrid({ world, doors: [door], radius: 0.3, cell: 0.25 });

  assert.equal(nav.isFree(-1, 1, 0), false, 'open leaf blocks the room-side cell');
  assert.equal(nav.isFree(0.5, 0, 0), true, 'doorway stays open beside the leaf');
  const from = { x: -1, y: 0, z: 2.5 };
  const to = { x: -1, y: 0, z: -2.5 };
  const path = nav.findPath(from, to, { snap: 0.3 });
  assert.ok(path, 'route goes around the open leaf');
  let length = 0;
  let prev = from;
  for (const p of path) {
    length += Math.hypot(p.x - prev.x, p.z - prev.z);
    prev = p;
  }
  assert.ok(Math.max(...path.map((p) => p.x)) > -0.7, 'steps clear of the leaf toward the open side');
  assert.ok(length > 5.1, `detours around the leaf (${length.toFixed(2)} m)`);

  // Closing the leaf frees the room-side cell and blocks the doorway again.
  door.open = false;
  door.angle = 0;
  door.boxes = [slab];
  assert.equal(nav.isFree(-1, 1, 0), true);
  assert.equal(nav.findPath(from, to, { snap: 0.3 }), null);
});

test('modular parity: overlapping doors keep shared nav cells blocked until all open', () => {
  const wall = {
    x1: -30, z1: 0, x2: 30, z2: 0, height: 3, thickness: 0.2,
    openings: [{ at: 0, width: 1.4, height: 2.1 }],
  };
  const map = testMap({ walls: [wall], spawn: { x: 0, z: 4, yaw: 0 } });
  map.doors = [
    { id: 'a', x: -0.25, z: 0, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' },
    { id: 'b', x: 0.25, z: 0, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' },
  ];
  const g = makeHeadlessGame({ input: createScriptedInput(), map });
  const a = g.doors.byId('a')!;
  const b = g.doors.byId('b')!;
  const from = { x: 0, z: 3 };
  const to = { x: 0, z: -3 };
  const shared = [0.125, 0.125];

  b.open = true;
  b.angle = 0;
  assert.equal(g.nav.isFree(shared[0], shared[1], 0), false, 'shared cell blocked while A is shut');
  assert.equal(g.nav.findPath(from, to, { snap: 0.3 }), null, 'cannot pass through closed door A');

  b.open = false;
  a.open = true;
  a.angle = 0;
  assert.equal(g.nav.isFree(shared[0], shared[1], 0), false, 'shared cell blocked while B is shut');
  assert.equal(g.nav.findPath(from, to, { snap: 0.3 }), null, 'cannot pass through closed door B');

  b.open = true;
  b.angle = 0;
  assert.equal(g.nav.isFree(shared[0], shared[1], 0), true, 'shared cell free once both doors are open');
  assert.ok(g.nav.findPath(from, to, { snap: 0.3 }), 'route exists once both doors are open');
});

test('spreadOrders caps findPath checks per guard and holds position when none passes', () => {
  const events = createEventBus();
  const list: EnemyRecord[] = [];
  const tuning = { ...config.ai.compoundResponse, maxSpreadPathChecks: 3, spreadSamples: 12, spreadRings: 2 };
  const civilians = { list: [{ id: 'hostage', role: 'hostage', alive: true, position: at(100, 3) } as unknown as CivilianRecord] };
  let pathCalls = 0;
  const nav = {
    isFree: () => true,
    findPath: () => { pathCalls += 1; return null; },
  } as unknown as NavGrid;
  const director = createCompoundDirector({ list, events, tuning, civilians, nav });

  const guards = [at(10), at(-10)].map((position, i) => {
    const guard = createEnemy({ id: `guard-${i}`, def: config.enemies.guard, position, yaw: 0 });
    list.push(guard);
    director.guardSpawned(guard);
    return { guard, start: { ...guard.position } };
  });

  events.emit('alert-changed', { level: 'suspicious', previous: 'unaware', cause: 'test', position: at(0) });
  assert.equal(pathCalls, 6, '3 findPath checks per guard, not 24 each');
  for (const { guard, start } of guards) {
    assert.equal(guard.compoundOrder!.kind, 'search');
    assert.deepEqual(guard.compoundOrder!.position, start, 'falls back to holding the current position');
  }
});

test('spreadOrders falls back to unlimited path checks when maxSpreadPathChecks is omitted', () => {
  const events = createEventBus();
  const list: EnemyRecord[] = [];
  const tuning: Partial<CompoundResponseTuning> & Omit<CompoundResponseTuning, 'maxSpreadPathChecks'> = { ...config.ai.compoundResponse };
  delete tuning.maxSpreadPathChecks;
  const civilians = { list: [{ id: 'hostage', role: 'hostage', alive: true, position: at(100, 3) } as unknown as CivilianRecord] };
  let pathCalls = 0;
  const nav = {
    isFree: () => true,
    findPath: () => { pathCalls += 1; return null; },
  } as unknown as NavGrid;
  const director = createCompoundDirector({ list, events, tuning: asInvalid<CompoundResponseTuning>(tuning), civilians, nav });
  const guard = createEnemy({ id: 'guard', def: config.enemies.guard, position: at(10), yaw: 0 });
  list.push(guard);
  director.guardSpawned(guard);
  events.emit('alert-changed', { level: 'suspicious', previous: 'unaware', cause: 'test', position: at(0) });
  assert.equal(pathCalls, tuning.spreadSamples * tuning.spreadRings);
  assert.deepEqual(guard.compoundOrder!.position, at(10));
});
