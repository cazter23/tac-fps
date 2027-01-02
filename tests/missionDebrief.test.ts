import assert from 'node:assert/strict';
import test from 'node:test';
import { stealth } from '../src/config/stealth.ts';
import { createEventBus } from '../src/game/events.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import { createObjectives } from '../src/mission/objectives.ts';
import { createPhases } from '../src/mission/phases.ts';
import { createRunStats } from '../src/mission/runStats.ts';
import { scoreRun, stealthBonusFraction } from '../src/progression/scoring.ts';
import { createAlertSystem } from '../src/stealth/alert.ts';
import type { AlertLevel, MissionOutcome } from '../src/types/index.ts';

function playRescue({ playerDies = false, peakAlert = 'unaware' }: { playerDies?: boolean; peakAlert?: AlertLevel } = {}) {
  const mission = loadMission('rescue-01');
  const bus = createEventBus();
  let time = 0;
  const stats = createRunStats(bus, {
    missionId: mission.id,
    objectives: mission.objectives,
    now: () => time,
  });
  const alert = createAlertSystem(bus, mission.alertRules);
  const objectives = createObjectives(mission.objectives, bus);
  const phases = createPhases(bus);
  bus.on('entity-reached', payload => objectives.handleEvent('entity-reached', payload));
  bus.on('entity-died', payload => objectives.handleEvent('entity-died', payload));
  bus.on('entity-died', phases.handleDeath);
  let outcome: MissionOutcome | undefined;
  bus.on('phase-changed', change => {
    if (change.to === 'debrief') outcome = change.outcome;
  });

  for (const next of ['recon', 'insertion', 'op'] as const) phases.transition(next);
  objectives.activate();

  const origin = { x: 0, y: 1, z: 0 };
  const dir = { x: 0, y: 0, z: -1 };
  bus.emit('shot-fired', { weaponId: 'rifle-basic', origin, dir, ammo: 29 });
  bus.emit('actor-hit', {
    weaponId: 'rifle-basic', actorId: 'guard-1', damage: 100, point: { x: 0, y: 1, z: -10 }, distance: 10,
  });
  bus.emit('entity-died', { entity: 'guard-1', kind: 'enemy' });
  bus.emit('shot-fired', { weaponId: 'rifle-basic', origin, dir, ammo: 28 });
  bus.emit('takedown', { entity: 'guard-2', lethal: true });
  bus.emit('entity-died', { entity: 'guard-2', kind: 'enemy' });
  bus.emit('takedown', { entity: 'guard-3', lethal: false });
  bus.emit('takedown', { entity: 'guard-3', lethal: false }); // subdued again after waking

  if (peakAlert === 'suspicious') {
    bus.emit('body-found', { entity: 'guard-1', foundBy: 'guard-4' });
    time += stealth.suspiciousCooldownSeconds;
    alert.update(stealth.suspiciousCooldownSeconds);
    assert.equal(alert.level, 'unaware');
  }
  if (peakAlert === 'alarm') {
    bus.emit('callin-started', { entity: 'guard-4' });
    bus.emit('callin-completed', { entity: 'guard-4' });
    assert.equal(alert.level, 'alarm');
  }

  time = 150;
  phases.transition('extraction');
  bus.emit('entity-reached', { entity: 'hostage-1', zone: 'extraction' });
  assert.equal(stats.snapshot.objectives[0].state, 'complete');

  if (playerDies) bus.emit('entity-died', { entity: 'player', kind: 'player' });
  else phases.transition('debrief');
  assert.ok(outcome);
  bus.emit('mission-ended', { outcome });
  return scoreRun(stats.snapshot);
}

test('scores a full successful debrief from the mission event sequence', () => {
  assert.deepEqual(playRescue({ playerDies: false }), {
    missionId: 'rescue-01', outcome: 'success', timeSeconds: 150,
    shotsFired: 2, hits: 1, accuracy: 0.5, civiliansKilled: 0, collateralCivilians: 0,
    objectiveClean: true, currencyEarned: 300,
    kills: 2, killedEntities: ['guard-1', 'guard-2'], nonTargetKills: 2, nonLethalTakedowns: 2, peakAlert: 'unaware', ghost: true, strictGhost: true,
  });
});

test('scores a full failed debrief when the player dies after the objective is complete', () => {
  assert.deepEqual(playRescue({ playerDies: true }), {
    missionId: 'rescue-01', outcome: 'failed', timeSeconds: 150,
    shotsFired: 2, hits: 1, accuracy: 0.5, civiliansKilled: 0, collateralCivilians: 0,
    objectiveClean: false, currencyEarned: 0,
    kills: 2, killedEntities: ['guard-1', 'guard-2'], nonTargetKills: 2, nonLethalTakedowns: 2, peakAlert: 'unaware', ghost: false, strictGhost: false,
  });
});

test('a success that recovers from Suspicious earns ordinary ghost', () => {
  const result = playRescue({ peakAlert: 'suspicious' });
  assert.equal(result.outcome, 'success');
  assert.equal(result.peakAlert, 'suspicious');
  assert.equal(result.ghost, true);
  assert.equal(result.strictGhost, false);
  assert.equal(stealthBonusFraction(result), 0.25);
});

test('a success that reached Alarm earns neither ghost tier', () => {
  const result = playRescue({ peakAlert: 'alarm' });
  assert.equal(result.outcome, 'success');
  assert.equal(result.peakAlert, 'alarm');
  assert.equal(result.ghost, false);
  assert.equal(result.strictGhost, false);
});
