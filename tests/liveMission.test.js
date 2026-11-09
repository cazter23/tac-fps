import assert from 'node:assert/strict';
import test from 'node:test';
import { damagePlayer } from '../src/player/health.js';
import { yawTo } from '../src/enemies/ai/perception.js';
import { scoreRun } from '../src/progression/scoring.js';
import { config } from '../src/config/index.js';
import { loadMission } from '../src/mission/loadMission.js';
import { generateContractBoard } from '../src/progression/contracts.js';
import { settleContract } from '../src/progression/economy.js';
import { grayboxOffer } from '../src/config/contracts.js';
import { starterLoadout } from '../src/config/loadout.js';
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

test('a heard player shot raises Alarm after a call-in and spawns delayed reinforcements once', () => {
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
  assert.equal(g.missionRunner.alertLevel, 'unaware');
  step(g, Math.round(cfg.enemies.guard.hearing.callinSeconds / g.dt) - 2);
  assert.equal(g.missionRunner.alertLevel, 'unaware');
  step(g);
  assert.equal(g.missionRunner.alertLevel, 'alarm');
  assert.equal(g.missionRunner.stats.peakAlert, 'alarm');

  const originalCount = mission.enemySpawns.length;
  const delayTicks = mission.alertRules[0].delaySeconds / g.dt;
  step(g, delayTicks - 2);
  assert.equal(g.enemies.list.length, originalCount);
  step(g, 3);
  const reinforcements = g.enemies.list.slice(originalCount);
  assert.equal(reinforcements.length, g.missionRunner.mission.reinforcementSpawns['east-breach'].length);
  assert.ok(reinforcements.every(enemy => enemy.reinforcement && enemy.compoundOrder.kind === 'hunt'));
  const hostage = g.civilians.list.find(c => c.role === 'hostage');
  const spread = cfg.enemies.compoundResponse;
  for (const { compoundOrder: { position } } of reinforcements) {
    assert.ok(Math.hypot(position.x - hostage.position.x, position.z - hostage.position.z) <= spread.searchSpacing * spread.spreadRings + 0.01);
  }
  assert.notDeepEqual(reinforcements[0].compoundOrder.position, reinforcements[1].compoundOrder.position);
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

function walkTo(g, x, z, { stopOnSuccess = false } = {}) {
  const point = { x, z };
  g.input.hold('move-forward');
  for (let tick = 0; tick < 900; tick++) {
    if (stopOnSuccess && g.missionRunner.outcome === 'success') return;
    if (Math.hypot(x - g.player.pos.x, z - g.player.pos.z) < 0.16) return;
    g.player.yaw = yawTo(g.player.pos, point);
    step(g);
  }
  assert.fail('Could not walk to ' + [x, z] + ' from ' + JSON.stringify(g.player.pos));
}

function grayboxRescue(insertionId = 'gate') {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0; // isolate escort and objectives while retaining actual guard navigation and hearing
  const mission = loadMission('graybox-dev');
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, mission, input, insertionId });
  return { g, mission, hostage: g.civilians.list.find(c => c.role === 'hostage') };
}

// South gate -> yard -> south entrance of house B -> west room.
const route = [[0, 19], [3, 16], [3, -1.5], [12, -1.5], [12, -5.1], [6, -5.1], [6, -7.75]];

function approachHostage(g, hostage) {
  for (const [x, z] of route) walkTo(g, x, z);
  g.input.release('move-forward');
  g.player.yaw = yawTo(g.player.pos, hostage.position);
}

test('walk into house B, recruit and escort the hostage to the gate for a real debrief', () => {
  const { g, mission, hostage } = grayboxRescue();
  const arrivals = [];
  const outcomes = [];
  g.events.on('entity-reached', event => arrivals.push(event));
  g.events.on('mission-ended', event => outcomes.push(event));
  assert.deepEqual(g.player.pos, mission.insertionPoints[0].position);
  step(g);
  assert.equal(g.missionRunner.phase, 'op');
  assert.deepEqual(arrivals, [], 'spawning inside extraction cannot bank a player arrival');

  approachHostage(g, hostage);
  g.input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  assert.equal(g.missionRunner.phase, 'extraction');
  for (const [x, z] of route.slice(0, -1).reverse()) walkTo(g, x, z);
  walkTo(g, 0, 31);
  g.input.release('move-forward');
  step(g, 180);
  assert.equal(g.missionRunner.phase, 'extraction');
  assert.deepEqual(arrivals, [], 'the player is in the zone but the hostage is still outside');
  walkTo(g, 0, 34, { stopOnSuccess: true });
  g.input.release('move-forward');
  step(g, 180);

  assert.deepEqual(arrivals, [
    { entity: hostage.id, zone: 'extraction' },
    { entity: 'player', zone: 'extraction' },
  ]);
  assert.deepEqual(outcomes, [{ outcome: 'success' }]);
  assert.equal(g.missionRunner.phase, 'debrief');
  assert.ok(g.missionRunner.objectives.every(objective => objective.state === 'complete'));
  assert.equal(scoreRun(g.missionRunner.stats).outcome, 'success');
});

test('a real player shot can fail the graybox run by killing the hostage', () => {
  const { g, hostage } = grayboxRescue();
  approachHostage(g, hostage);
  const eye = g.viewPose();
  g.player.pitch = Math.atan2(hostage.position.y + hostage.height / 2 - eye.y,
    Math.hypot(hostage.position.x - eye.x, hostage.position.z - eye.z));
  g.input.tap('fire');
  step(g);

  assert.equal(hostage.alive, false);
  assert.equal(g.missionRunner.failureReason, 'hostage-dead');
  assert.equal(g.missionRunner.objectives[0].state, 'failed');
  assert.equal(g.missionRunner.stats.shotsFired, 1);
  assert.equal(g.missionRunner.stats.hits, 1);
  assert.equal(scoreRun(g.missionRunner.stats).outcome, 'failed');
});

test('player death after recruitment ends the run before extraction', () => {
  const { g, hostage } = grayboxRescue();
  approachHostage(g, hostage);
  g.input.tap('interact');
  step(g);
  assert.equal(g.missionRunner.phase, 'extraction');
  damagePlayer(g, g.health.max, 'test');
  step(g);
  assert.equal(g.missionRunner.failureReason, 'player-dead');
  assert.equal(g.missionRunner.objectives.find(o => o.id === 'extract').state, 'failed');
  assert.equal(g.missionRunner.stats.outcome, 'failed');
});

test('a guard sighted at the gate kills an idle player with default tuning', () => {
  const mission = loadMission('graybox-dev');
  mission.enemySpawns = [{
    id: 'gate-sentry', archetype: 'guard', position: { x: 0, y: 0, z: 27 }, yaw: Math.PI,
  }];
  const g = makeHeadlessGame({ mission, insertionId: 'gate' });
  for (let tick = 0; tick < 600 && !g.missionRunner.outcome; tick++) step(g);
  assert.deepEqual(g.player.pos, mission.insertionPoints[0].position);
  assert.equal(g.health.hp, 0);
  assert.equal(g.missionRunner.outcome, 'failed');
  assert.equal(g.missionRunner.alertLevel, 'unaware');
  assert.equal(g.missionRunner.stats.peakAlert, 'unaware');
});

test('a live rescue pays the base, performance and stealth lines of its contract invoice', () => {
  const { g, mission, hostage } = grayboxRescue();
  const profile = structuredClone(config.progression.startingProfile);
  const [contract] = generateContractBoard([grayboxOffer], { [mission.id]: mission }, profile, () => 0);
  approachHostage(g, hostage);
  g.input.tap('interact');
  step(g);
  for (const [x, z] of route.slice(0, -1).reverse()) walkTo(g, x, z);
  walkTo(g, 0, 34, { stopOnSuccess: true });
  g.input.release('move-forward');
  step(g, 180);

  const result = scoreRun(g.missionRunner.stats);
  assert.equal(result.outcome, 'success');
  assert.equal(result.strictGhost, true);
  const settlement = settleContract(profile, result, contract, starterLoadout);
  const { invoice } = settlement;
  assert.equal(invoice.basePay, 500);
  assert.equal(invoice.stealthBonus, 200);
  assert.equal(invoice.performanceAward, result.currencyEarned);
  assert.equal(invoice.total, 700 + result.currencyEarned);
  assert.equal(settlement.profile.currency, profile.currency + invoice.total);
});

test('the east breach insertion gives a second walkable approach and extraction', () => {
  const { g, hostage } = grayboxRescue('east');
  const eastRoute = [[18, -10], [18, -1.5], ...route.slice(3)];
  for (const [x, z] of eastRoute) walkTo(g, x, z);
  g.input.release('move-forward');
  g.player.yaw = yawTo(g.player.pos, hostage.position);
  g.input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  for (const [x, z] of route.slice(0, -1).reverse()) walkTo(g, x, z);
  walkTo(g, 0, 34, { stopOnSuccess: true });
  assert.equal(g.missionRunner.outcome, 'success');
});

test('hostage death wins on the same tick as both actors would reach extraction', () => {
  const mission = loadMission('graybox-dev');
  const input = createScriptedInput();
  const spawn = mission.civilianSpawns.find(c => c.role === 'hostage');
  spawn.position = { ...mission.extractionPoint.position, z: mission.extractionPoint.position.z - 1 };
  const g = makeHeadlessGame({ mission, input });
  const arrivals = [];
  g.events.on('entity-reached', event => arrivals.push(event));
  g.systems.push({
    update() {
      const hostage = g.civilians.list.find(c => c.id === spawn.id);
      assert.equal(hostage.state, 'escort');
      g.civilians.damage(hostage, hostage.health, hostage.position);
    },
  });
  input.tap('interact');
  step(g);
  assert.deepEqual(arrivals, []);
  assert.equal(g.missionRunner.outcome, 'failed');
  assert.equal(g.missionRunner.failureReason, 'hostage-dead');
});

test('Suspicious only assigns nearby guards and releases their patrols after cooldown', () => {
  const { g } = grayboxRescue();
  const patroller = g.enemies.list.find(enemy => enemy.route);
  const position = { ...patroller.position };
  g.events.emit('player-sight-lost', { entity: patroller.id, position });
  assert.equal(g.missionRunner.alertLevel, 'suspicious');
  const { suspiciousRadius } = g.config.enemies.compoundResponse;
  for (const enemy of g.enemies.list) {
    const nearby = Math.hypot(enemy.position.x - position.x, enemy.position.z - position.z) <= suspiciousRadius;
    assert.equal(enemy.compoundAlerted, true);
    assert.equal(enemy.state, nearby ? 'investigate' : enemy.route ? 'patrol' : 'idle');
    assert.equal(!!enemy.compoundOrder, nearby);
  }
  step(g, 180);
  assert.equal(patroller.state, 'search');
  step(g, 1200);
  assert.equal(g.missionRunner.alertLevel, 'unaware');
  assert.equal(patroller.state, 'patrol');
  assert.ok(g.enemies.list.every(enemy => !enemy.compoundAlerted));
});

test('Alarm uses confirmed position updates for guards and newly spawned reinforcements', () => {
  const mission = loadMission('graybox-dev');
  const g = makeHeadlessGame({ mission, insertionId: 'east' });
  const observer = g.debug.spawnEnemy({ distance: 4, facing: 'player' });
  assert.ok(observer);
  step(g);
  const lastSeen = { ...observer.lastSeen };
  assert.ok(Number.isFinite(lastSeen.x));
  g.events.emit('callin-started', { entity: observer.id });
  g.events.emit('callin-completed', { entity: observer.id, position: { x: 0, y: 0, z: 0 } });
  const hunters = g.enemies.list.filter(guard => guard.compoundOrder.kind === 'hunt');
  assert.equal(hunters.length, g.config.enemies.compoundResponse.alarmResponders);
  assert.ok(hunters.includes(observer));
  const reinforcement = g.enemies.spawn({ position: { x: 25, y: 0, z: -10 } }, { reinforcement: true });
  assert.equal(reinforcement.state, 'investigate');
  assert.equal(reinforcement.compoundOrder.kind, 'hunt');
  for (const guard of [...hunters, reinforcement]) {
    const { x, z } = guard.compoundOrder.position;
    assert.ok(Math.hypot(x - lastSeen.x, z - lastSeen.z) <= g.config.enemies.compoundResponse.searchSpacing * 2 + 0.01);
  }
});
