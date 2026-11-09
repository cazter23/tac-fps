import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.js';
import { loadMission } from '../src/mission/loadMission.js';
import { createScriptedInput, makeHeadlessGame, step } from './helpers/headlessGame.js';

test('a live mission starts from the chosen insertion and resets the attempt there', () => {
  const mission = loadMission('graybox-dev');
  const g = makeHeadlessGame({ mission, insertionId: 'east' });
  assert.deepEqual(g.player.pos, mission.insertionPoints[1].position);
  assert.equal(g.player.yaw, mission.insertionPoints[1].yaw);
  assert.equal(g.missionRunner.phase, 'op');
  assert.ok(g.missionRunner.objectives.every(objective => objective.state === 'active'));
  const oldRunner = g.missionRunner;
  step(g, 10);
  g.restart();
  assert.deepEqual(g.player.pos, mission.insertionPoints[1].position);
  assert.notEqual(g.missionRunner, oldRunner);
  assert.equal(g.missionRunner.stats.timeSeconds, 0);
  assert.throws(() => makeHeadlessGame({ mission, insertionId: 'missing' }), /Unknown insertion/);
  assert.throws(() => makeHeadlessGame({ mission: loadMission('nightingale') }), /Map cannot be built/);
});

test('a real player shot raises Alarm through guard hearing and spawns delayed reinforcements once', () => {
  const mission = loadMission('graybox-dev');
  const input = createScriptedInput();
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0;
  const g = makeHeadlessGame({ config: cfg, mission, input, insertionId: 'east' });
  const reactions = [];
  g.events.on('unsuppressed-shot-reacted', event => reactions.push(event));
  input.hold('move-forward');
  step(g, 120);
  input.release('move-forward');
  input.tap('fire');
  step(g);
  assert.ok(reactions.length > 0);
  assert.equal(g.missionRunner.alertLevel, 'alarm');
  assert.equal(g.missionRunner.stats.peakAlert, 'alarm');

  const originalCount = mission.enemySpawns.length;
  const delayTicks = mission.alertRules[0].delaySeconds / g.dt;
  step(g, delayTicks - 2);
  assert.equal(g.enemies.list.length, originalCount);
  step(g, 3);
  const reinforcements = g.enemies.list.slice(originalCount);
  assert.equal(reinforcements.length, g.world.map.reinforcementSpawns['east-breach'].length);
  assert.ok(reinforcements.every(enemy => enemy.route.length > 0));
  step(g, delayTicks);
  assert.equal(g.enemies.list.length, originalCount + reinforcements.length);
});

test('hostage execution emits a typed death, updates the objective and ends the mission once', () => {
  const mission = loadMission('graybox-dev');
  mission.alertRules = [{ level: 'unaware', effect: 'hostage-execution', target: 'hostage-1' }];
  const g = makeHeadlessGame({ mission });
  const results = [];
  g.events.on('mission-ended', result => {
    assert.equal(g.missionRunner.stats.outcome, 'failed');
    assert.equal(g.missionRunner.objectives[0].state, 'failed');
    results.push(result);
  });
  step(g, 3);
  assert.deepEqual(results, [{ outcome: 'failed' }]);
  assert.equal(g.missionRunner.failureReason, 'hostage-dead');
  assert.deepEqual(g.missionRunner.stats.killedEntities, ['hostage-1']);
  assert.equal(g.missionRunner.stats.civiliansKilled, 0);
});
