import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { createEnemy } from '../src/enemies/enemy.ts';
import { createGuardLocomotion, doorBlocksStep, moveOnGround, nextPathWaypoint, walkTo } from '../src/enemies/ai/locomotion.ts';
import type { GuardLocomotion } from '../src/enemies/ai/locomotion.ts';
import type { Box, DoorActionOptions, DoorRecord, DoorSystem, Vec3 } from '../src/types/index.ts';

const point = (x: number, y = 0, z = 0): Vec3 => ({ x, y, z });
const box = (min: Vec3, max: Vec3): Box => ({ min, max, kind: 'wall' });

test('waypoint advancement keeps a nearby waypoint on another level', () => {
  const origin = point(0);
  const upstairs = point(0, 3);
  const path = [origin, upstairs, point(5, 3)];
  assert.equal(nextPathWaypoint(path, origin, 0.1, p => p.y === origin.y), upstairs);
  assert.deepEqual(path, [upstairs, point(5, 3)]);
});

test('ground movement climbs a step and reports the distance after wall collision', () => {
  const world = { boxes: [
    box(point(-5, -1, -5), point(5, 0, 5)),
    box(point(0.5, 0, -1), point(2, 0.25, 1)),
    box(point(1.5, 0.25, -1), point(2, 3, 1)),
  ] };
  const body = { position: point(0), radius: 0.25, height: 1.8 };
  assert.equal(moveOnGround(world, body, 0.75, 0, 0.3), 0.75);
  assert.deepEqual(body.position, point(0.75, 0.25));
  const distance = moveOnGround(world, body, 0.625, 0, 0.3);
  assert.ok(distance > 0 && distance < 0.625);
  assert.ok(body.position.x <= 1.25);
  assert.equal(body.position.y, 0.25);
});

test('guards wait before opening a door and resume once it is passable', () => {
  const guard = createEnemy({ id: 'guard', def: config.enemies.guard, position: point(-0.5), yaw: -Math.PI / 2 });
  const door = {
    x: 0, z: 0, normal: { x: 1, z: 0 },
    box: box(point(-0.05, 0, -0.5), point(0.05, 2, 0.5)),
  } as unknown as DoorRecord;
  const opened: Array<[DoorRecord, DoorActionOptions | undefined]> = [];
  let passable = false;
  const doors = {
    list: [door],
    open: (d: DoorRecord, opts?: DoorActionOptions) => { opened.push([d, opts]); },
    isPassable: () => passable,
  } as unknown as DoorSystem;
  const actions = createGuardLocomotion({ boxes: [] }, null, doors);
  const goal = point(2);
  const opts = { speed: 1, snap: 0, arrive: 0.1 };
  const pause = guard.def.nav.doorPauseSeconds;
  assert.equal(actions.doorAhead!(guard, 0, 1, point(-0.5, 0, 2)), null);
  walkTo(guard, goal, opts, actions, pause / 2);
  assert.equal(opened.length, 0);
  walkTo(guard, goal, opts, actions, pause / 2);
  assert.deepEqual(opened, [[door, { by: guard.id, from: point(-0.5) }]]);
  assert.deepEqual(guard.position, point(-0.5));
  passable = true;
  walkTo(guard, goal, opts, actions, pause / 2);
  assert.ok(guard.position.x > -0.5);
  assert.equal(guard.doorWait, 0);
});

test('a door swing blocks a step toward it and allows a parallel step or one on another floor', () => {
  const body = { position: point(-0.5), radius: 0.25, height: 1.8 };
  const door = {
    x: 0, z: 0, normal: { x: 1, z: 0 }, along: { x: 0, z: 1 },
    hinge: point(0, 0, -0.5), width: 1, thickness: 0.1,
    box: box(point(-0.05, 0, -0.5), point(0.05, 2, 0.5)),
  } as unknown as DoorRecord;
  const doors = { list: [door], isPassable: () => false } as unknown as DoorSystem;
  const fraction = config.ai.hostageEscort.doorApproachFraction;
  assert.equal(doorBlocksStep(doors, body, point(-0.375), 0.125, fraction), true);
  assert.equal(doorBlocksStep(doors, body, point(-0.5, 0, 0.125), 0.125, fraction), false);
  body.position.y = 3;
  assert.equal(doorBlocksStep(doors, body, point(-0.375, 3), 0.125, fraction), false);
});

test('walkTo does not produce NaN when a waypoint is directly above on another level', () => {
  const guard = createEnemy({ id: 'guard', def: config.enemies.guard, position: point(0, 0, 0), yaw: 0 });
  const actions: GuardLocomotion = {
    path: () => [point(0, 3, 0)],
    sameLevel: (_e, p) => p.y === 0,
    openDoor: () => {},
    move: () => { throw new Error('should not move when horizontal distance is zero'); },
  };
  assert.equal(walkTo(guard, point(0, 3, 0), { speed: 2, snap: 0, arrive: 0.1 }, actions, 0.1), 'moving');
  assert.ok(Number.isFinite(guard.position.x) && Number.isFinite(guard.position.z));
});
