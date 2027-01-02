import assert from 'node:assert/strict';
import test from 'node:test';
import { createEventBus } from '../src/game/events.ts';
import { createObjectives } from '../src/mission/objectives.ts';
import { createRunStats } from '../src/mission/runStats.ts';
import type { ObjectiveDef } from '../src/types/index.ts';

const zero = { x: 0, y: 0, z: 0 };

const rescue: ObjectiveDef = {
  id: 'rescue',
  type: 'rescue',
  target: 'hostage-1',
  optional: false,
  state: 'pending',
  completeOn: { event: 'entity-reached', entity: 'hostage-1', zone: 'extraction' },
  failOn: { event: 'entity-died', entity: 'hostage-1' },
};

test('collects player shots, actor hits, distinct civilian deaths, and elapsed simulation time', () => {
  const bus = createEventBus();
  let time = 10;
  const stats = createRunStats(bus, { missionId: 'rescue-01', objectives: [rescue], now: () => time });

  bus.emit('shot-fired', { weaponId: 'rifle-basic', origin: zero, dir: zero, ammo: 29 });
  bus.emit('actor-hit', { actorId: 'guard-1', damage: 25, point: zero });
  bus.emit('shot-fired', { weaponId: 'rifle-basic', origin: zero, dir: zero, ammo: 28 });
  bus.emit('shot-hit', { weaponId: 'rifle-basic', point: zero, normal: zero, distance: 1, kind: 'wall' });
  bus.emit('enemy-shot', { enemyId: 'guard-2', origin: zero, dir: zero, end: zero, hitPlayer: true });
  bus.emit('player-hit', { enemyId: 'guard-2', damage: 10 });
  bus.emit('entity-died', { entity: 'guard-1', kind: 'enemy' });
  bus.emit('entity-died', { entity: 'hostage-1', kind: 'hostage' });
  bus.emit('entity-died', { entity: 'civilian-1', kind: 'civilian' });
  bus.emit('entity-died', { entity: 'civilian-1', kind: 'civilian' });
  bus.emit('entity-died', { entity: 'civilian-2', kind: 'civilian' });
  time += 12.5;

  assert.deepEqual(stats.snapshot, {
    missionId: 'rescue-01', timeSeconds: 12.5, shotsFired: 2, hits: 1,
    civiliansKilled: 2, collateralCivilians: 0, kills: 1,
    killedEntities: ['guard-1', 'hostage-1', 'civilian-1', 'civilian-2'], nonLethalTakedowns: 0, peakAlert: 'unaware',
    ghost: false, strictGhost: false, objectives: [rescue], outcome: undefined,
  });
});

test('captures objective changes and seals the final snapshot at mission end', () => {
  const bus = createEventBus();
  let time = 0;
  const stats = createRunStats(bus, { missionId: 'rescue-01', objectives: [rescue], now: () => time });
  const tracker = createObjectives([rescue], bus);
  bus.on('entity-died', payload => tracker.handleEvent('entity-died', payload));

  tracker.activate();
  assert.equal(stats.snapshot.objectives[0].state, 'active');
  bus.emit('entity-died', { entity: 'hostage-1', kind: 'hostage' });
  assert.equal(stats.snapshot.objectives[0].state, 'failed');

  time = 20;
  bus.emit('mission-ended', { outcome: 'failed' });
  const finalStats = stats.snapshot;
  assert.equal(finalStats.timeSeconds, 20);
  assert.equal(finalStats.outcome, 'failed');
  assert.equal(finalStats.objectives[0].state, 'failed');

  time = 30;
  bus.emit('shot-fired', { weaponId: 'rifle-basic', origin: zero, dir: zero, ammo: 0 });
  bus.emit('takedown', { entity: 'late-guard', lethal: false });
  bus.emit('entity-died', { entity: 'late-guard', kind: 'enemy' });
  bus.emit('alert-changed', { level: 'alarm', previous: 'unaware', cause: 'callin-completed' });
  bus.emit('objective-changed', { id: 'rescue', state: 'complete' });
  bus.emit('mission-ended', { outcome: 'success' });
  stats.snapshot.objectives[0].state = 'complete';
  assert.deepEqual(stats.snapshot, finalStats);
  assert.equal(rescue.state, 'pending');
});

test('disposing an abandoned run detaches it before the next run on the same bus', () => {
  const bus = createEventBus();
  let time = 0;
  const options = { missionId: 'rescue-01', objectives: [rescue], now: () => time };
  const first = createRunStats(bus, options);

  time = 3;
  first.dispose();
  first.dispose();
  const second = createRunStats(bus, options);
  bus.emit('shot-fired', { weaponId: 'rifle-basic', origin: zero, dir: zero, ammo: 0 });
  time = 5;
  bus.emit('mission-ended', { outcome: 'failed' });

  assert.equal(first.snapshot.timeSeconds, 3);
  assert.equal(first.snapshot.shotsFired, 0);
  assert.equal(first.snapshot.outcome, undefined);
  assert.equal(second.snapshot.timeSeconds, 2);
  assert.equal(second.snapshot.shotsFired, 1);
  assert.equal(second.snapshot.outcome, 'failed');
});
