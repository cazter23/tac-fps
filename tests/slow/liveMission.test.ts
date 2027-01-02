import assert from 'node:assert/strict';
import test from 'node:test';
import { damagePlayer } from '../../src/player/health.ts';
import { yawTo } from '../../src/enemies/ai/perception.ts';
import { scoreRun } from '../../src/progression/scoring.ts';
import { config } from '../../src/config/index.ts';
import { loadMission } from '../../src/mission/loadMission.ts';
import { generateContractBoard } from '../../src/progression/contracts.ts';
import { settleContract } from '../../src/progression/economy.ts';
import { grayboxOffer } from '../../src/config/contracts.ts';
import { starterLoadout } from '../../src/config/loadout.ts';
import type { Game } from '../../src/game/createGame.ts';
import type { CivilianRecord, EventMap, Vec3 } from '../../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, step, type ScriptedInput } from '../helpers/headlessGame.ts';

type Point3 = { x: number; y?: number; z: number };
type ScriptedGame = Omit<Game, 'input'> & { input: ScriptedInput };

function runnerOf(g: Game) {
  assert.ok(g.missionRunner);
  return g.missionRunner;
}

const response = config.ai.compoundResponse;
const dist = (a: Point3, b: Point3) => Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0), a.z - b.z);
// The furthest a spread-out spot can be from its centre (outermost ring, a crowd of `count`).
const spreadReach = (count: number) => Math.max(response.searchSpacing, count * response.searchSpacing / (2 * Math.PI))
  + (response.spreadRings - 1) * response.searchSpacing + 0.01;
function assertSpread(points: Point3[]) {
  for (const [i, a] of points.entries()) {
    for (const b of points.slice(i + 1)) assert.ok(dist(a, b) >= response.searchSpacing - 1e-6, 'guards sent to one point spread out');
  }
}

test('a live mission starts from the chosen insertion and resets the attempt there', () => {
  const mission = loadMission('graybox-dev');
  const g = makeHeadlessGame({ mission, insertionId: 'east' });
  assert.deepEqual(g.player.pos, mission.insertionPoints[1].position);
  assert.equal(g.player.yaw, mission.insertionPoints[1].yaw);
  assert.equal(runnerOf(g).phase, 'op');
  assert.ok(runnerOf(g).objectives.every(objective => objective.state === 'active'));
  const oldRunner = runnerOf(g);
  step(g, 10);
  g.restart();
  assert.deepEqual(g.player.pos, mission.insertionPoints[1].position);
  assert.notEqual(runnerOf(g), oldRunner);
  assert.equal(runnerOf(g).stats.timeSeconds, 0);
  assert.throws(() => makeHeadlessGame({ mission, insertionId: 'missing' }), /Unknown insertion/);
  // Nightingale builds since the MapGraph builder (task 004); Proxy's map is still a placeholder.
  assert.throws(() => makeHeadlessGame({ mission: loadMission('proxy') }), /Map cannot be built/);
});

test('a real player shot raises Alarm through guard hearing and spawns delayed reinforcements once', () => {
  const mission = loadMission('graybox-dev');
  const input = createScriptedInput();
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0;
  const g = makeHeadlessGame({ config: cfg, mission, input, insertionId: 'east' });
  const reactions: EventMap['unsuppressed-shot-reacted'][] = [];
  g.events.on('unsuppressed-shot-reacted', event => reactions.push(event));
  input.hold('move-forward');
  step(g, 120);
  input.release('move-forward');
  input.tap('fire');
  step(g);
  assert.ok(reactions.length > 0);
  // Task 006: the guard who heard it calls it in first; Alarm when the call completes.
  assert.notEqual(runnerOf(g).alertLevel, 'alarm');
  step(g, Math.ceil(cfg.enemies.guard.hearing.callinSeconds / g.dt));
  assert.equal(runnerOf(g).alertLevel, 'alarm');
  assert.equal(runnerOf(g).stats.peakAlert, 'alarm');

  const originalCount = mission.enemySpawns.length;
  const delaySeconds = mission.alertRules?.[0]?.delaySeconds;
  assert.ok(typeof delaySeconds === 'number' && delaySeconds > 0);
  const delayTicks = delaySeconds / g.dt;
  step(g, delayTicks - 2);
  assert.equal(g.enemies.list.length, originalCount);
  step(g, 3);
  const reinforcements = g.enemies.list.slice(originalCount);
  assert.equal(reinforcements.length, runnerOf(g).mission.reinforcementSpawns?.['east-breach']?.length);
  // Task 006: reinforcements hunt. Nobody has been seen and the heard shot has gone cold, so
  // the hunt falls back to the objective (the hostage), spread out around it.
  const hostage = g.civilians.list.find(c => c.role === 'hostage');
  assert.ok(hostage);
  assert.ok(reinforcements.every(enemy => enemy.reinforcement && enemy.compoundOrder?.kind === 'hunt'));
  for (const enemy of reinforcements) {
    assert.ok(enemy.compoundOrder);
    assert.ok(dist(enemy.compoundOrder.position, hostage.position) <= spreadReach(g.enemies.list.length));
  }
  assertSpread(g.enemies.list.map(enemy => {
    assert.ok(enemy.compoundOrder);
    return enemy.compoundOrder.position;
  }));
  step(g, delayTicks);
  assert.equal(g.enemies.list.length, originalCount + reinforcements.length);
});

test('hostage execution emits a typed death, updates the objective and ends the mission once', () => {
  const mission = loadMission('graybox-dev');
  mission.alertRules = [{ level: 'unaware', effect: 'hostage-execution', target: 'hostage-1' }];
  const g = makeHeadlessGame({ mission });
  const results: EventMap['mission-ended'][] = [];
  g.events.on('mission-ended', result => {
    assert.equal(runnerOf(g).stats.outcome, 'failed');
    assert.equal(runnerOf(g).objectives[0].state, 'failed');
    results.push(result);
  });
  step(g, 3);
  assert.deepEqual(results, [{ outcome: 'failed' }]);
  assert.equal(runnerOf(g).failureReason, 'hostage-dead');
  assert.deepEqual(runnerOf(g).stats.killedEntities, ['hostage-1']);
  assert.equal(runnerOf(g).stats.civiliansKilled, 0);
});

function walkTo(g: ScriptedGame, x: number, z: number, { stopOnSuccess = false } = {}) {
  const point = { x, z };
  g.input.hold('move-forward');
  for (let tick = 0; tick < 900; tick++) {
    if (stopOnSuccess && runnerOf(g).outcome === 'success') return;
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
  const g = makeHeadlessGame({ config: cfg, mission, input, insertionId }) as ScriptedGame;
  const hostage = g.civilians.list.find(c => c.role === 'hostage');
  assert.ok(hostage);
  return { g, mission, hostage };
}

// South gate -> yard -> south entrance of house B -> west room.
const route: ReadonlyArray<readonly [number, number]> = [[0, 19], [3, 16], [3, -1.5], [12, -1.5], [12, -5.1], [6, -5.1], [6, -7.75]];

function approachHostage(g: ScriptedGame, hostage: CivilianRecord) {
  for (const [x, z] of route) walkTo(g, x, z);
  g.input.release('move-forward');
  g.player.yaw = yawTo(g.player.pos, hostage.position);
}

test('walk into house B, recruit and escort the hostage to the gate for a real debrief', () => {
  const { g, mission, hostage } = grayboxRescue();
  const arrivals: EventMap['entity-reached'][] = [];
  const outcomes: EventMap['mission-ended'][] = [];
  g.events.on('entity-reached', event => arrivals.push(event));
  g.events.on('mission-ended', event => outcomes.push(event));
  assert.deepEqual(g.player.pos, mission.insertionPoints[0].position);
  step(g);
  assert.equal(runnerOf(g).phase, 'op');
  assert.deepEqual(arrivals, [], 'spawning inside extraction cannot bank a player arrival');

  approachHostage(g, hostage);
  g.input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  assert.equal(runnerOf(g).phase, 'extraction');
  for (const [x, z] of route.slice(0, -1).reverse()) walkTo(g, x, z);
  walkTo(g, 0, 31);
  g.input.release('move-forward');
  step(g, 180);
  assert.equal(runnerOf(g).phase, 'extraction');
  assert.deepEqual(arrivals, [], 'the player is in the zone but the hostage is still outside');
  walkTo(g, 0, 34, { stopOnSuccess: true });
  g.input.release('move-forward');
  step(g, 180);

  assert.deepEqual(arrivals, [
    { entity: hostage.id, zone: 'extraction' },
    { entity: 'player', zone: 'extraction' },
  ]);
  assert.deepEqual(outcomes, [{ outcome: 'success' }]);
  assert.equal(runnerOf(g).phase, 'debrief');
  assert.ok(runnerOf(g).objectives.every(objective => objective.state === 'complete'));
  assert.equal(scoreRun(runnerOf(g).stats).outcome, 'success');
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
  assert.equal(runnerOf(g).failureReason, 'hostage-dead');
  assert.equal(runnerOf(g).objectives[0].state, 'failed');
  assert.equal(runnerOf(g).stats.shotsFired, 1);
  assert.equal(runnerOf(g).stats.hits, 1);
  assert.equal(scoreRun(runnerOf(g).stats).outcome, 'failed');
});

test('player death after recruitment ends the run before extraction', () => {
  const { g, hostage } = grayboxRescue();
  approachHostage(g, hostage);
  g.input.tap('interact');
  step(g);
  assert.equal(runnerOf(g).phase, 'extraction');
  damagePlayer(g, g.health.max, 'test');
  step(g);
  assert.equal(runnerOf(g).failureReason, 'player-dead');
  assert.equal(runnerOf(g).objectives.find(o => o.id === 'extract')?.state, 'failed');
  assert.equal(runnerOf(g).stats.outcome, 'failed');
});

test('a guard sighted at the gate kills an idle player with default tuning', () => {
  const mission = loadMission('graybox-dev');
  mission.enemySpawns = [{
    id: 'gate-sentry', archetype: 'guard', position: { x: 0, y: 0, z: 27 }, yaw: Math.PI,
  }];
  const g = makeHeadlessGame({ mission, insertionId: 'gate' });
  for (let tick = 0; tick < 600 && !runnerOf(g).outcome; tick++) step(g);
  assert.deepEqual(g.player.pos, mission.insertionPoints[0].position);
  assert.equal(g.health.hp, 0);
  assert.equal(runnerOf(g).outcome, 'failed');
  assert.equal(runnerOf(g).alertLevel, 'unaware');
  assert.equal(runnerOf(g).stats.peakAlert, 'unaware');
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

  const result = scoreRun(runnerOf(g).stats);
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
  const eastRoute: ReadonlyArray<readonly [number, number]> = [[18, -10], [18, -1.5], ...route.slice(3)];
  for (const [x, z] of eastRoute) walkTo(g, x, z);
  g.input.release('move-forward');
  g.player.yaw = yawTo(g.player.pos, hostage.position);
  g.input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  for (const [x, z] of route.slice(0, -1).reverse()) walkTo(g, x, z);
  walkTo(g, 0, 34, { stopOnSuccess: true });
  assert.equal(runnerOf(g).outcome, 'success');
});

test('hostage death wins on the same tick as both actors would reach extraction', () => {
  const mission = loadMission('graybox-dev');
  const input = createScriptedInput();
  const spawn = mission.civilianSpawns.find(c => c.role === 'hostage');
  assert.ok(spawn);
  spawn.position = { ...mission.extractionPoint.position, z: mission.extractionPoint.position.z - 1 };
  const g = makeHeadlessGame({ mission, input });
  const arrivals: EventMap['entity-reached'][] = [];
  g.events.on('entity-reached', event => arrivals.push(event));
  g.systems.push({
    update() {
      const hostage = g.civilians.list.find(c => c.id === spawn.id);
      assert.ok(hostage);
      assert.equal(hostage.state, 'escort');
      g.civilians.damage(hostage, hostage.health, hostage.position);
    },
  });
  input.tap('interact');
  step(g);
  assert.deepEqual(arrivals, []);
  assert.equal(runnerOf(g).outcome, 'failed');
  assert.equal(runnerOf(g).failureReason, 'hostage-dead');
});

// Task 006 (owner decision, replaces "every guard investigates"): only guards near the cause
// search there, spread out; the far ones stay at their posts but count as alerted; afterwards
// everyone goes back to his route or post.
test('Suspicious sends only nearby guards to search around the cause, then everyone returns to duty', () => {
  const { g } = grayboxRescue();
  const patroller = g.enemies.list.find(enemy => enemy.route);
  assert.ok(patroller);
  const position = { ...patroller.position };
  const before = new Map(g.enemies.list.map(enemy => [enemy.id, enemy.state]));
  g.events.emit('player-sight-lost', { entity: patroller.id, position });
  assert.equal(runnerOf(g).alertLevel, 'suspicious');
  const near = g.enemies.list.filter(enemy => dist(enemy.position, position) <= response.suspiciousRadius);
  const far = g.enemies.list.filter(enemy => !near.includes(enemy));
  assert.ok(near.includes(patroller) && far.length > 0, 'the mission has guards on both sides of the radius');
  for (const enemy of g.enemies.list) assert.equal(enemy.compoundAlerted, true);
  for (const enemy of near) {
    assert.equal(enemy.state, 'investigate');
    assert.equal(enemy.compoundOrder?.kind, 'search');
    assert.ok(enemy.heardAt);
    assert.ok(dist(enemy.heardAt, position) <= spreadReach(near.length));
  }
  assertSpread(near.map(enemy => {
    assert.ok(enemy.heardAt);
    return enemy.heardAt;
  }));
  for (const enemy of far) {
    assert.equal(enemy.compoundOrder, null);
    assert.equal(enemy.state, before.get(enemy.id), `${enemy.id} stays on duty`);
  }
  step(g, 1200);
  assert.equal(runnerOf(g).alertLevel, 'unaware');
  assert.equal(patroller.state, 'patrol');
  step(g, 1800);
  for (const enemy of g.enemies.list.filter(guard => !guard.route)) {
    assert.equal(enemy.state, 'idle', `${enemy.id} is back on watch`);
    assert.ok(dist(enemy.position, enemy.post) < 0.5, `${enemy.id} walked back to his post`);
  }
});

test('Alarm uses confirmed position updates for guards and newly spawned reinforcements', () => {
  const mission = loadMission('graybox-dev');
  const g = makeHeadlessGame({ mission, insertionId: 'east' });
  const observer = g.debug.spawnEnemy({ distance: 4, facing: 'player' });
  assert.ok(observer);
  step(g);
  assert.ok(observer.lastSeen);
  const lastSeen: Vec3 = { ...observer.lastSeen };
  assert.ok(Number.isFinite(lastSeen.x));
  g.events.emit('callin-started', { entity: observer.id });
  g.events.emit('callin-completed', { entity: observer.id, position: { x: 0, y: 0, z: 0 } });
  // Task 006: the nearest guards hunt the confirmed sighting (a call-in's vaguer position does
  // not override it); the rest hold around the hostage; a reinforcement joins the hunt.
  const hostage = g.civilians.list.find(c => c.role === 'hostage');
  assert.ok(hostage);
  const count = g.enemies.list.length + 1;
  const hunters = g.enemies.list.filter(guard => guard.compoundOrder?.kind === 'hunt');
  const holders = g.enemies.list.filter(guard => guard.compoundOrder?.kind === 'hold');
  assert.equal(hunters.length, response.alarmResponders);
  assert.ok(hunters.includes(observer), 'the guard who saw the player is among the nearest');
  assert.equal(hunters.length + holders.length, g.enemies.list.length);
  for (const guard of hunters) {
    assert.ok(guard.compoundOrder);
    assert.ok(dist(guard.compoundOrder.position, lastSeen) <= spreadReach(count));
  }
  for (const guard of holders) {
    assert.ok(guard.compoundOrder);
    assert.ok(dist(guard.compoundOrder.position, hostage.position) <= spreadReach(count));
  }
  const reinforcement = g.enemies.spawn({ position: { x: 25, y: 0, z: -10 } }, { reinforcement: true });
  step(g);
  assert.equal(reinforcement.state, 'investigate');
  assert.equal(reinforcement.compoundOrder?.kind, 'hunt');
  assert.ok(reinforcement.heardAt);
  assert.ok(dist(reinforcement.heardAt, lastSeen) <= spreadReach(count));
  assertSpread(g.enemies.list.map(guard => {
    assert.ok(guard.compoundOrder);
    return guard.compoundOrder.position;
  }));
});
