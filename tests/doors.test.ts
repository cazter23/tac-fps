// Doors: a leaf that swings. Opening is slow, kicking is fast and loud, the leaf blocks where it
// actually is, swings away from whoever opened it, stops at a body, and guards open doors too.
// Rules only; the times and angles come from config/feel.ts -> doors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/index.ts';
import type { Game, GameConfig } from '../src/game/createGame.ts';
import type { DoorDef, EventMap, WallDef } from '../src/types/index.ts';
import { fitsAt, pushOut, raycast, supportHeight, type CollisionWorld } from '../src/world/collision.ts';
import { leafDirection } from '../src/world/door.ts';
import { makeHeadlessGame, createScriptedInput, run, step, testMap } from './helpers/headlessGame.ts';

const DEG = Math.PI / 180;
const WALL: WallDef = { x1: -8, z1: -2, x2: 8, z2: -2, height: 3, thickness: 0.2, openings: [{ at: 0, width: 1.0, height: 2.1 }] };
const DOOR: DoorDef = { id: 'd1', x: 0, z: -2, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' };

function setup({ door = DOOR, tweak }: { door?: DoorDef; tweak?: (cfg: GameConfig) => void } = {}) {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0.5;
  tweak?.(cfg);
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, input, map: { ...testMap({ walls: [WALL] }), doors: [door] } });
  const sounds: EventMap['sound'][] = [];
  g.events.on('sound', (s) => sounds.push(s));
  const doorRecord = g.doors.byId(door.id);
  assert.ok(doorRecord);
  return { g, input, cfg, sounds, door: doorRecord, t: cfg.feel.doors };
}

// Can a guard-sized body stand in the middle of the doorway right now?
const doorwayClear = (g: Game): boolean => fitsAt(g.world, 0, 0.3, -2, 0.3, 1.5);

test('opening is slow: the leaf takes openSeconds to reach its full angle, and a half-open door is part-way', () => {
  const { g, door, t } = setup();
  g.player.pos.z = 0;
  g.doors.open(door, { from: g.player.pos });
  assert.equal(door.open, true, 'the intent is set at once');
  assert.equal(door.angle, 0);
  run(g, t.openSeconds / 2);
  assert.ok(Math.abs(door.angle - (t.maxAngleDegrees * DEG) / 2) < 0.05, `half way (${(door.angle / DEG).toFixed(0)}°)`);
  run(g, t.openSeconds / 2 + 0.1);
  assert.ok(Math.abs(door.angle - t.maxAngleDegrees * DEG) < 1e-6, 'fully open');
});

test('the leaf blocks the doorway until it has swung clear, and blocks sight the same way', () => {
  const { g, door, t } = setup();
  g.player.pos.z = 0;
  assert.ok(!doorwayClear(g), 'shut');
  g.doors.open(door, { from: g.player.pos });
  run(g, t.openSeconds * 0.25);
  assert.ok(!doorwayClear(g), 'still in the way early on');
  const ray = (z0: number) => raycast(g.world, { x: 0, y: 1.2, z: z0 }, { x: 0, y: 0, z: -1 }, 6);
  assert.ok(ray(0), 'cannot see through a door that has barely moved');
  run(g, t.openSeconds);
  assert.ok(doorwayClear(g), 'clear when open');
  assert.equal(ray(0), null, 'and you can see through it');
  assert.ok(g.doors.isPassable(door));
});

test('door motion replaces only dynamic geometry and collision matches the combined view', () => {
  const { g, door, t } = setup();
  const { world } = g;
  const staticBoxes = world.staticBoxes;
  const staticSnapshot = structuredClone(staticBoxes);
  const assertGeometry = () => {
    assert.equal(world.staticBoxes, staticBoxes);
    assert.deepEqual(staticBoxes, staticSnapshot);
    assert.deepEqual(world.dynamicBoxes, door.boxes);
    assert.deepEqual(world.boxes, [...staticBoxes, ...door.boxes]);
  };
  g.player.pos.z = 3;
  assert.ok(Object.isFrozen(staticBoxes));
  assertGeometry();
  assert.deepEqual(world.dynamicBoxes, [door.box]);

  g.doors.open(door, { from: g.player.pos });
  run(g, t.openSeconds / 2);
  assertGeometry();
  assert.ok(door.boxes.length > 1);
  const tip = door.boxes.at(-1);
  assert.ok(tip);
  const x = (tip.min.x + tip.max.x) / 2;
  const z = (tip.min.z + tip.max.z) / 2;
  const y = tip.max.y + 0.1;
  const combined: CollisionWorld = { boxes: world.boxes };
  const split: CollisionWorld = {
    staticBoxes,
    dynamicBoxes: world.dynamicBoxes,
    get boxes(): never { throw new Error('collision should use the split lists'); },
  };
  const cast = (w: CollisionWorld) => raycast(w, { x, y, z }, { x: 0, y: -1, z: 0 }, 0.2);
  const splitHit = cast(split);
  assert.ok(splitHit);
  assert.ok(door.boxes.includes(splitHit.box));
  assert.deepEqual(splitHit, cast(combined));
  assert.equal(fitsAt(split, x, 0.3, z, 0.1, 1), false);
  assert.equal(fitsAt(split, x, 0.3, z, 0.1, 1), fitsAt(combined, x, 0.3, z, 0.1, 1));
  assert.equal(supportHeight(split, x, z, 0.1, y), tip.max.y);
  assert.equal(supportHeight(split, x, z, 0.1, y), supportHeight(combined, x, z, 0.1, y));
  const a = { x, z };
  const b = { x, z };
  assert.equal(pushOut(split, a, 0.1, 0.3, 1.3), true);
  assert.equal(pushOut(combined, b, 0.1, 0.3, 1.3), true);
  assert.deepEqual(a, b);

  g.doors.close(door);
  run(g, t.openSeconds);
  assertGeometry();
  assert.deepEqual(world.dynamicBoxes, [door.box]);
  g.doors.open(door, { from: g.player.pos });
  run(g, t.openSeconds / 2);
  assert.ok(door.boxes.length > 1);
  g.doors.reset();
  assertGeometry();
  assert.deepEqual(world.dynamicBoxes, [door.box]);
});

test('the door is passable only once it has swung past passableAngle', () => {
  const { g, door, t } = setup();
  g.doors.open(door, { from: { x: 0, z: 0 } });
  run(g, t.openSeconds * ((t.passableAngleDegrees * 0.9) / t.maxAngleDegrees));
  assert.ok(!g.doors.isPassable(door));
  run(g, t.openSeconds * 0.3);
  assert.ok(g.doors.isPassable(door));
});

test('the leaf swings away from whoever opens it, on either side', () => {
  const south = setup();
  south.g.doors.open(south.door, { from: { x: 0, z: 0 } });     // opener south of the door (z = 0 > −2)
  run(south.g, 2);
  assert.ok(leafDirection(south.door, south.door.angle).z * 1 < 0 || south.door.dir * south.door.normal.z < 0, 'swings north');
  const endSouth = { z: south.door.hinge.z + leafDirection(south.door, south.door.angle * 0.6).z };

  const north = setup();
  north.g.doors.open(north.door, { from: { x: 0, z: -5 } });    // opener north of it
  run(north.g, 2);
  const endNorth = { z: north.door.hinge.z + leafDirection(north.door, north.door.angle * 0.6).z };
  assert.ok(endSouth.z < -2 && endNorth.z > -2, `south opener → leaf goes north (${endSouth.z.toFixed(2)}), north opener → leaf goes south (${endNorth.z.toFixed(2)})`);
});

test('hinge max puts the pivot at the other end of the door', () => {
  const min = setup().door;
  const max = setup({ door: { ...DOOR, hinge: 'max' } }).door;
  assert.ok(Math.abs(min.hinge.x - -0.5) < 1e-9 && Math.abs(max.hinge.x - 0.5) < 1e-9);
  assert.ok(Math.abs(leafDirection(max, 0).x - -1) < 1e-9, 'a max-hinged leaf points toward −x when shut');
});

test('a kick slams it open fast, loudly, and only a shut door can be kicked', () => {
  const { g, input, door, sounds, cfg, t } = setup();
  g.player.pos.z = -0.5;
  input.tap('kick');
  step(g, 1);
  assert.equal(door.open, true);
  const k = sounds.find((s) => s.type === 'door-kick');
  assert.ok(k);
  assert.equal(k.loudness, cfg.audio.loudness['door-kick']);
  assert.equal(k.source, 'player');
  run(g, t.kickSeconds + 0.05);
  assert.ok(Math.abs(door.angle - t.maxAngleDegrees * DEG) < 1e-6, 'fully open after kickSeconds');
  assert.ok(t.kickSeconds < t.openSeconds / 3);
  const n = sounds.length;
  input.tap('kick');
  step(g, 2);
  assert.equal(sounds.length, n, 'kicking an open door does nothing');
});

test('F closes it again: slowly, with a quiet noise, and the doorway is blocked again at the end', () => {
  const { g, input, door, sounds, t } = setup();
  g.player.pos.z = -0.5;
  input.tap('interact');
  run(g, t.openSeconds + 0.2);
  assert.ok(doorwayClear(g));
  input.tap('interact');
  step(g, 1);
  assert.equal(door.open, false);
  assert.equal(sounds.filter((s) => s.type === 'door-open').length, 2, 'one noise opening, one closing');
  run(g, t.openSeconds / 2);
  assert.ok(door.angle > 0 && door.angle < t.maxAngleDegrees * DEG, 'part-way shut');
  g.player.pos.z = 3;                           // out of the way
  run(g, t.openSeconds);
  assert.equal(door.angle, 0);
  assert.ok(!doorwayClear(g));
});

test('a body in the leaf\'s path stops it instead of being pushed', () => {
  const { g, door, t } = setup();
  g.player.pos.x = 0.1;
  g.player.pos.z = -2.9;                        // north of the shut door, where an away-swing from the south sweeps
  g.doors.open(door, { from: { x: 0, z: 0 } });
  run(g, t.openSeconds * 2);
  assert.ok(door.angle < t.maxAngleDegrees * DEG * 0.5, `stopped at the body (${(door.angle / DEG).toFixed(0)}°)`);
  g.player.pos.z = -8;                          // step aside: it carries on
  g.player.pos.x = 5;
  run(g, t.openSeconds * 2);
  assert.ok(Math.abs(door.angle - t.maxAngleDegrees * DEG) < 1e-6);
});

test('a guard heading through a shut door pauses, opens it itself (noisily as that guard), then walks through', () => {
  const { g, door, sounds, t, cfg } = setup();
  g.player.pos.x = 7;                           // out of the way, blind guard anyway
  g.player.pos.z = 20;
  const e = g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -6 }, yaw: Math.PI });
  g.events.emit('sound', { position: { x: 0, y: 1, z: 3 }, loudness: 30, type: 'gunshot', source: 'player' });
  let openedAt: number | null = null;
  let crossedAt: number | null = null;
  for (let i = 0; i < 60 * 15 && crossedAt === null; i++) {
    step(g, 1);
    if (openedAt === null && door.open) openedAt = g.time;
    if (e.position.z > -1) crossedAt = g.time;
  }
  assert.notEqual(openedAt, null, 'it opened the door');
  const s = sounds.find((x) => x.type === 'door-open');
  assert.ok(s);
  assert.equal(s.source, e.id, 'the sound is the guard\'s');
  assert.notEqual(crossedAt, null, 'and walked through');
  assert.ok(openedAt !== null && crossedAt !== null);
  assert.ok(crossedAt - openedAt > t.openSeconds * (t.passableAngleDegrees / t.maxAngleDegrees) - 0.1, 'waited for the door to swing clear');
  assert.ok(cfg.enemies.guard.nav.doorPauseSeconds > 0);
});

test('a guard prefers an open way to opening a door, when the detour is short', () => {
  // Two ways through the wall: a door at x=0 and a gap at x=3. Target straight beyond the door.
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0.5;
  const wall = { ...WALL, openings: [{ at: 0, width: 1.0, height: 2.1 }, { at: 1.6, width: 1.4, height: 2.1 }] };
  const g = makeHeadlessGame({ config: cfg, input: createScriptedInput(), map: { ...testMap({ walls: [wall] }), doors: [DOOR] } });
  const path = g.nav.findPath({ x: 0, z: -6 }, { x: 0, z: 2 }, { snap: 0.3, openDoors: true });
  assert.ok(path);
  assert.ok(path.some((p) => p.x > 0.9), 'routes via the open gap, not through the shut door');
});

test('a wall between the player and a door blocks opening and kicking', () => {
  const input = createScriptedInput();
  const map = testMap({ walls: [{ ...WALL, z1: -1, z2: -1, openings: [] }] });
  map.doors = [{ ...DOOR, z: -1.7 }];
  const g = makeHeadlessGame({ input, map });
  const door = g.doors.byId(DOOR.id);
  assert.ok(door);
  const sounds: EventMap['sound'][] = [];
  g.events.on('sound', (sound) => sounds.push(sound));
  for (const action of ['interact', 'kick']) {
    input.tap(action);
    step(g);
    assert.equal(door.open, false);
    assert.equal(door.angle, 0);
  }
  assert.deepEqual(sounds, []);
});

test('restarting a run silently restores a moving door and its closed collision slab', () => {
  const { g, input, door, sounds } = setup();
  g.doors.open(door, { from: g.player.pos });
  run(g, 0.3);
  const movingBoxes = [...door.boxes];
  assert.ok(door.angle > 0);
  g.state = 'dead';
  input.tap('reload');
  step(g);
  assert.equal(g.state, 'playing');
  assert.equal(door.open, false);
  assert.equal(door.angle, 0);
  assert.equal(door.speed, 0);
  assert.ok(!doorwayClear(g));
  assert.ok(movingBoxes.every((box) => !g.world.boxes.includes(box)));
  assert.equal(g.world.boxes.filter((box) => box === door.box).length, 1);
  assert.equal(sounds.length, 1);
});
