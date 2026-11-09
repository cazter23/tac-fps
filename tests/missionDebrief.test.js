import assert from 'node:assert/strict';
import test from 'node:test';
import { createEventBus } from '../src/game/events.js';
import { loadMission } from '../src/mission/loadMission.js';
import { createObjectives } from '../src/mission/objectives.js';
import { createPhases } from '../src/mission/phases.js';
import { createRunStats } from '../src/mission/runStats.js';
import { scoreRun } from '../src/progression/scoring.js';

function playRescue({ playerDies }) {
  const mission = loadMission('rescue-01');
  const bus = createEventBus();
  let time = 0;
  const stats = createRunStats(bus, {
    missionId: mission.id,
    objectives: mission.objectives,
    now: () => time,
  });
  const objectives = createObjectives(mission.objectives, bus);
  const phases = createPhases(bus);
  for (const name of ['entity-reached', 'entity-died']) {
    bus.on(name, payload => objectives.handleEvent(name, payload));
  }
  bus.on('entity-died', phases.handleDeath);
  let outcome;
  bus.on('phase-changed', change => {
    if (change.to === 'debrief') outcome = change.outcome;
  });

  for (const next of ['recon', 'insertion', 'op']) phases.transition(next);
  objectives.activate();

  const origin = { x: 0, y: 1, z: 0 };
  const dir = { x: 0, y: 0, z: -1 };
  bus.emit('shot-fired', { weaponId: 'rifle-basic', origin, dir, ammo: 29 });
  bus.emit('actor-hit', {
    weaponId: 'rifle-basic', actorId: 'guard-1', damage: 100, point: { x: 0, y: 1, z: -10 }, distance: 10,
  });
  bus.emit('entity-died', { entity: 'guard-1', kind: 'enemy' });
  bus.emit('shot-fired', { weaponId: 'rifle-basic', origin, dir, ammo: 28 });

  time = 150;
  phases.transition('extraction');
  bus.emit('entity-reached', { entity: 'hostage-1', zone: 'extraction' });
  assert.equal(stats.snapshot.objectives[0].state, 'complete');

  if (playerDies) bus.emit('entity-died', { entity: 'player', kind: 'player' });
  else phases.transition('debrief');
  bus.emit('mission-ended', { outcome });
  return scoreRun(stats.snapshot);
}

test('scores a full successful debrief from the mission event sequence', () => {
  assert.deepEqual(playRescue({ playerDies: false }), {
    missionId: 'rescue-01', outcome: 'success', timeSeconds: 150,
    shotsFired: 2, hits: 1, accuracy: 0.5, civiliansKilled: 0,
    objectiveClean: true, currencyEarned: 350,
  });
});

test('scores a full failed debrief when the player dies after the objective is complete', () => {
  assert.deepEqual(playRescue({ playerDies: true }), {
    missionId: 'rescue-01', outcome: 'failed', timeSeconds: 150,
    shotsFired: 2, hits: 1, accuracy: 0.5, civiliansKilled: 0,
    objectiveClean: false, currencyEarned: 0,
  });
});
