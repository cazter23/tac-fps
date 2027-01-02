import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { createCompoundDirector } from '../src/enemies/ai/compoundDirector.ts';
import { createEnemy } from '../src/enemies/enemy.ts';
import { createEventBus } from '../src/game/events.ts';
import type { CivilianRecord, EnemyRecord, Vec3 } from '../src/types/index.ts';

const at = (x: number, y = 0): Vec3 => ({ x, y, z: 0 });

type HostageStub = Pick<CivilianRecord, 'id' | 'role' | 'alive' | 'position'>;

function setup() {
  const events = createEventBus();
  const list: EnemyRecord[] = [];
  const tuning = { ...config.ai.compoundResponse, alarmResponders: 1 };
  const hostage: HostageStub = { id: 'hostage', role: 'hostage', alive: true, position: at(100, 3) };
  const civilians = { list: [hostage as unknown as CivilianRecord] };
  const director = createCompoundDirector({ list, events, tuning, civilians });
  function spawn(id: string, position: Vec3, reinforcement = false): EnemyRecord {
    const guard = createEnemy({ id, def: config.enemies.guard, position, yaw: 0 });
    guard.reinforcement = reinforcement;
    list.push(guard);
    director.guardSpawned(guard);
    return guard;
  }
  return { director, events, spawn, tuning };
}

test('Suspicious orders follow the cause and are withdrawn on stand down', () => {
  const { director, events, spawn } = setup();
  const first = spawn('first', at(1));
  const second = spawn('second', at(100));
  events.emit('alert-changed', { level: 'suspicious', previous: 'unaware', cause: 'test', position: at(0) });
  assert.equal(director.alertLevel, 'suspicious');
  assert.equal(first.compoundOrder?.kind, 'search');
  assert.equal(second.compoundOrder, null);
  assert.equal(second.compoundAlerted, true);

  events.emit('alert-cause-updated', { cause: 'test', position: at(100) });
  assert.equal(first.compoundOrder, null);
  assert.equal((second as EnemyRecord).compoundOrder?.kind, 'search');

  events.emit('alert-changed', { level: 'unaware', previous: 'suspicious', cause: 'test' });
  assert.equal((second as EnemyRecord).compoundOrder, null);
  assert.equal(second.compoundAlerted, false);
});

test('Alarm hunts a fresh sighting and falls back to the objective as it expires', () => {
  const { director, events, spawn, tuning } = setup();
  const first = spawn('first', at(1));
  const second = spawn('second', at(99, 3));
  const sighting = at(0);
  director.recordSighting(sighting);
  sighting.x = 100;
  events.emit('alert-changed', { level: 'alarm', previous: 'unaware', cause: 'test', position: at(100, 3) });
  assert.equal(first.compoundOrder?.kind, 'hunt');
  assert.equal(second.compoundOrder?.kind, 'hold');
  assert.equal(second.compoundOrder?.position.y, 3);

  const reinforcement = spawn('reinforcement', at(110), true);
  director.beginTick(0);
  assert.equal(reinforcement.compoundOrder?.kind, 'hunt');
  director.beginTick(tuning.lastKnownSeconds);
  director.endTick();
  assert.equal(first.compoundOrder?.kind, 'hold');
  assert.equal(second.compoundOrder?.kind, 'hunt');
  assert.equal(reinforcement.compoundOrder?.position.y, 3);
  director.resetAlert();
  assert.equal(director.alertLevel, 'unaware');
});
