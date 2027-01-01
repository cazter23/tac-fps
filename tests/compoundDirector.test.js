import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { createCompoundDirector } from '../src/enemies/ai/compoundDirector.ts';
import { createEnemy } from '../src/enemies/enemy.ts';
import { createEventBus } from '../src/game/events.ts';

const at = (x, y = 0) => ({ x, y, z: 0 });

function setup() {
  const events = createEventBus();
  const list = [];
  const tuning = { ...config.ai.compoundResponse, alarmResponders: 1 };
  const civilians = { list: [{ id: 'hostage', role: 'hostage', alive: true, position: at(100, 3) }] };
  const director = createCompoundDirector({ list, events, tuning, civilians });
  function spawn(id, position, reinforcement = false) {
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
  events.emit('alert-changed', { level: 'suspicious', position: at(0) });
  assert.equal(director.alertLevel, 'suspicious');
  assert.equal(first.compoundOrder.kind, 'search');
  assert.equal(second.compoundOrder, null);
  assert.equal(second.compoundAlerted, true);

  events.emit('alert-cause-updated', { position: at(100) });
  assert.equal(first.compoundOrder, null);
  assert.equal(second.compoundOrder.kind, 'search');

  events.emit('alert-changed', { level: 'unaware' });
  assert.equal(second.compoundOrder, null);
  assert.equal(second.compoundAlerted, false);
});

test('Alarm hunts a fresh sighting and falls back to the objective as it expires', () => {
  const { director, events, spawn, tuning } = setup();
  const first = spawn('first', at(1));
  const second = spawn('second', at(99, 3));
  const sighting = at(0);
  director.recordSighting(sighting);
  sighting.x = 100;
  events.emit('alert-changed', { level: 'alarm', position: at(100, 3) });
  assert.equal(first.compoundOrder.kind, 'hunt');
  assert.equal(second.compoundOrder.kind, 'hold');
  assert.equal(second.compoundOrder.position.y, 3);

  const reinforcement = spawn('reinforcement', at(110), true);
  director.beginTick(0);
  assert.equal(reinforcement.compoundOrder.kind, 'hunt');
  director.beginTick(tuning.lastKnownSeconds);
  director.endTick();
  assert.equal(first.compoundOrder.kind, 'hold');
  assert.equal(second.compoundOrder.kind, 'hunt');
  assert.equal(reinforcement.compoundOrder.position.y, 3);
  director.resetAlert();
  assert.equal(director.alertLevel, 'unaware');
});
