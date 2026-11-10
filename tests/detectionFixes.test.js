import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { createCivilianView } from '../src/enemies/civilianView.js';
import { createEnemyView } from '../src/enemies/enemyView.js';
import { config } from '../src/config/index.js';
import { grayboxOffer } from '../src/config/contracts.js';
import { starterLoadout } from '../src/config/loadout.js';
import { generateContractBoard } from '../src/progression/contracts.js';
import { settleContract } from '../src/progression/economy.js';
import { scoreRun } from '../src/progression/scoring.js';
import { loadMission } from '../src/mission/loadMission.js';
import { createScriptedInput, makeHeadlessGame, run, step, testMap } from './helpers/headlessGame.js';

function scenario(enemySpawns, { cfg = structuredClone(config), configure = () => {}, map = testMap() } = {}) {
  const mission = loadMission('graybox-dev');
  mission.insertionPoints = [{ id: 'test', position: { x: 0, y: 0, z: 0 }, yaw: 0 }];
  mission.extractionPoint = { position: { x: 20, y: 0, z: 20 } };
  mission.alertRules = [];
  mission.civilianSpawns = [];
  mission.enemySpawns = enemySpawns;
  configure(mission);
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, mission, map, input });
  g.health.god = true;
  return g;
}

const guard = (id, x, z, yaw = 0) => ({ id, position: { x, y: 0, z }, yaw });
function fire(g) {
  g.input.tap('fire');
  step(g);
}

test('an isolated guard killed from behind at 10 m cannot report the shot', () => {
  const g = scenario([guard('sentry', 0, -10)]);
  const calls = [];
  g.events.on('callin-started', call => calls.push(call));
  fire(g);
  assert.equal(g.enemies.list[0].alive, false);
  run(g, 2);
  assert.equal(g.missionRunner.alertLevel, 'unaware');
  assert.deepEqual(calls, []);
});

for (const { label, health, alive } of [
  { label: 'killing', health: 100, alive: false },
  { label: 'wounding', health: 150, alive: true },
]) {
  test(`${label} a guard mid-call interrupts it without starting another call from the same shot`, () => {
    const cfg = structuredClone(config);
    cfg.enemies.guard.health = health;
    cfg.enemies.guard.vision.range = 0;
    cfg.enemies.guard.hearing.alertSeconds = 10; // keep the caller still while aiming
    const g = scenario([guard('caller', 0, -10)], { cfg });
    const calls = [];
    for (const name of ['callin-started', 'callin-interrupted', 'callin-completed']) {
      g.events.on(name, () => calls.push(name));
    }
    g.player.yaw = Math.PI / 2;
    fire(g);
    run(g, 0.5);
    g.player.yaw = 0;
    g.player.pitch = 0;
    fire(g);
    run(g, 2);
    assert.equal(g.enemies.list[0].alive, alive);
    assert.equal(g.missionRunner.alertLevel, 'unaware');
    assert.deepEqual(calls, ['callin-started', 'callin-interrupted']);
  });
}

test('a surviving guard can start his first call after a nonlethal shot', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.health = 150;
  cfg.enemies.guard.vision.range = 0;
  const g = scenario([guard('sentry', 0, -10)], { cfg });
  fire(g);
  assert.equal(g.enemies.list[0].health, 50);
  assert.equal(g.missionRunner.alertLevel, 'unaware');
  run(g, cfg.enemies.guard.hearing.callinSeconds);
  assert.equal(g.missionRunner.alertLevel, 'alarm');
});

test('a suppressed impact nearby turns an out-of-earshot guard toward the muzzle', () => {
  const map = testMap({ walls: [{ x1: -1, z1: -15, x2: 1, z2: -15, height: 3, thickness: 0.2 }] });
  const cfg = structuredClone(config);
  cfg.weapons[cfg.defaultWeaponId].suppressed = true;
  const g = scenario([guard('near', 2, -15), guard('far', 6, -15)], { cfg, map });
  const origin = g.aim().origin;
  fire(g);
  assert.equal(g.enemies.list[0].state, 'alert');
  assert.deepEqual(g.enemies.list[0].heardAt, origin);
  assert.notEqual(g.enemies.list[0].yaw, 0);
  assert.equal(g.enemies.list[1].state, 'idle');
  assert.equal(g.missionRunner.alertLevel, 'unaware');
});

test('seeing an ally fall triggers a reaction beyond impact and suppressed hearing range', () => {
  const cfg = structuredClone(config);
  cfg.weapons[cfg.defaultWeaponId].suppressed = true;
  const g = scenario([
    guard('victim', 0, -15), guard('witness', 5, -15, Math.PI / 2), guard('looking-away', -5, -15, Math.PI / 2),
  ], { cfg });
  const origin = g.aim().origin;
  fire(g);
  const [victim, witness, lookingAway] = g.enemies.list;
  assert.equal(victim.alive, false);
  assert.equal(witness.state, 'alert');
  assert.deepEqual(witness.heardAt, origin);
  assert.equal(lookingAway.state, 'idle');
});

test('an unsuppressed shot at 40 m kills the target and a surviving guard beyond sight calls it in', () => {
  const g = scenario([
    guard('target', 0, -40), guard('caller', 6, -40), guard('too-far', 0, -65),
  ], { map: { ...testMap(), size: 160 } });
  const origin = g.aim().origin;
  const calls = [];
  g.events.on('callin-started', ({ entity }) => calls.push(entity));
  fire(g);
  assert.equal(g.enemies.list[0].alive, false);
  assert.deepEqual(g.enemies.list[1].heardAt, origin);
  assert.deepEqual(calls, ['caller']);
  assert.equal(g.enemies.list[2].state, 'idle');
  run(g, config.enemies.guard.hearing.callinSeconds);
  assert.equal(g.missionRunner.alertLevel, 'alarm');
});

test('a guard hearing a footstep while under orders returns to his original post and facing', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0;
  const g = scenario([guard('near', 1, -2), guard('far', 21, -2, 1)], { cfg });
  const [near, far] = g.enemies.list;
  g.events.emit('checkin-missed', { entity: near.id, position: { ...near.position } });
  assert.equal(near.followingOrder, true);
  assert.equal(far.compoundAlerted, true);
  assert.equal(far.compoundOrder, null);
  const stepSounds = [];
  g.events.on('sound', event => { if (event.type === 'footstep') stepSounds.push(event); });
  g.input.hold('move-forward');
  for (let tick = 0; tick < 60 && !stepSounds.length; tick++) step(g);
  g.input.release('move-forward');
  assert.equal(stepSounds.length, 1);
  assert.deepEqual(near.heardAt, stepSounds[0].position);
  assert.equal(near.followingOrder, false);
  assert.equal(far.state, 'idle');
  run(g, cfg.stealth.suspiciousCooldownSeconds + 15);
  assert.equal(g.missionRunner.alertLevel, 'unaware');
  assert.equal(near.state, 'idle');
  assert.ok(Math.hypot(near.position.x - near.post.x, near.position.z - near.post.z) <= near.def.nav.waypointRadius + 0.01);
  assert.ok(Math.abs(Math.cos(near.yaw - near.post.yaw) - 1) < 1e-6);
  assert.deepEqual(far.position, { x: 21, y: 0, z: -2 });
});

test('Alarm spreads guards across hunt and hold positions, and a stale report expires', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0;
  const hostagePosition = { x: 15, y: 0, z: -20 };
  const g = scenario([
    guard('near-1', 2, -4), guard('near-2', -2, -6), guard('far-1', 12, -14), guard('far-2', 19, -18),
  ], { cfg, configure: mission => {
    mission.civilianSpawns = [{ id: 'hostage-1', role: 'hostage', position: hostagePosition }];
  } });
  fire(g);
  run(g, cfg.enemies.guard.hearing.callinSeconds);
  assert.equal(g.missionRunner.alertLevel, 'alarm');
  const [near1, near2, far1, far2] = g.enemies.list;
  assert.deepEqual(g.enemies.list.map(e => e.compoundOrder.kind), ['hunt', 'hunt', 'hold', 'hold']);
  assert.notDeepEqual(near1.compoundOrder.position, near2.compoundOrder.position);
  assert.notDeepEqual(far1.compoundOrder.position, far2.compoundOrder.position);
  const planarDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(planarDistance(near1.compoundOrder.position, g.player.pos) < 4);
  assert.ok(planarDistance(far1.compoundOrder.position, hostagePosition) < 4);
  const nearbyFootstep = { ...near1.position };
  g.events.emit('sound', { type: 'footstep', position: nearbyFootstep, loudness: 1, source: 'player' });
  assert.equal(near1.followingOrder, false);
  assert.deepEqual(near1.heardAt, nearbyFootstep);
  run(g, cfg.enemies.compoundResponse.lastKnownSeconds + 1);
  assert.equal(g.missionRunner.alertLevel, 'alarm');
  assert.ok(g.enemies.list.every(e => planarDistance(e.compoundOrder.position, hostagePosition) < 4));
});

test('actual footsteps report walk, crouch-walk, and slow-walk in loudness order', () => {
  const sounds = [];
  for (const [index, action] of [null, 'crouch', 'slow-walk'].entries()) {
    const g = scenario([]);
    g.events.on('sound', sound => sounds.push(sound));
    g.input.hold('move-forward');
    if (action) g.input.hold(action);
    for (let tick = 0; tick < 180 && sounds.length === index; tick++) step(g);
  }
  assert.deepEqual(sounds.map(sound => sound.pace), ['walk', 'crouch-walk', 'slow-walk']);
  assert.ok(sounds[0].loudness > sounds[1].loudness);
  assert.ok(sounds[1].loudness > sounds[2].loudness);
});

test('the escort matches measured crouch pace, then closes the gap after the player stops', () => {
  const g = scenario([], { configure: mission => {
    mission.civilianSpawns = [{ id: 'hostage-1', role: 'hostage', position: { x: 0, y: 0, z: -1 } }];
  } });
  const [hostage] = g.civilians.list;
  g.input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  g.input.hold('move-back');
  g.input.hold('crouch');
  const sounds = [];
  g.events.on('sound', sound => { if (sound.source === hostage.id) sounds.push(sound); });
  for (let tick = 0; tick < 180 && !sounds.length; tick++) step(g);
  assert.equal(sounds[0]?.pace, 'crouch-walk');
  const before = hostage.position.z;
  step(g, 20);
  assert.ok(Math.abs(hostage.position.z - before - g.player.speed * g.dt * 20) < 1e-6);
  g.input.releaseAll();
  g.player.pos.z += 0.5;
  step(g);
  const gap = g.player.pos.z - hostage.position.z;
  run(g, 1);
  assert.ok(g.player.pos.z - hostage.position.z < gap);
  assert.ok(Math.abs(g.player.pos.z - hostage.position.z - g.config.enemies.hostageEscort.followDistance) < 0.01);
});

test('a guard-caused civilian death appears as collateral and leaves settlement intact', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.fire.aimError = 0;
  const g = scenario([guard('shooter', 0, -12, Math.PI)], { cfg, configure: mission => {
    mission.objectives = [mission.objectives[1]];
    mission.civilianSpawns = [{ id: 'civilian', position: { x: 0, y: 0, z: -4 } }];
  } });
  const hits = [];
  g.events.on('player-hit', event => hits.push(event));
  run(g, 0.45);
  assert.equal(g.civilians.list[0].alive, false);
  assert.deepEqual(hits, []);
  assert.equal(g.missionRunner.stats.collateralCivilians, 1);
  assert.equal(g.missionRunner.stats.civiliansKilled, 0);
  assert.deepEqual(g.missionRunner.stats.killedEntities, []);
  Object.assign(g.player.pos, g.missionRunner.mission.extractionPoint.position);
  step(g);
  const result = scoreRun(g.missionRunner.stats);
  assert.equal(result.collateralCivilians, 1);
  assert.equal(result.objectiveClean, true);
  assert.equal(result.nonTargetKills, 0);
  const profile = structuredClone(cfg.progression.startingProfile);
  const [contract] = generateContractBoard([grayboxOffer], { [result.missionId]: g.missionRunner.mission }, profile, () => 0);
  const settlement = settleContract(profile, result, contract, starterLoadout);
  assert.equal(settlement.invoice.civilianPenalty, 0);
  assert.deepEqual(settlement, settleContract(profile, { ...result, collateralCivilians: 0 }, contract, starterLoadout));
});

test('the live mission uses the injected Suspicious cooldown', () => {
  const cfg = structuredClone(config);
  cfg.stealth.suspiciousCooldownSeconds = 0.5;
  const g = scenario([], { cfg });
  g.events.emit('checkin-missed', { entity: 'sentry', position: { x: 0, y: 0, z: -10 } });
  assert.equal(g.missionRunner.alertLevel, 'suspicious');
  run(g, 0.4);
  assert.equal(g.missionRunner.alertLevel, 'suspicious');
  run(g, 0.2);
  assert.equal(g.missionRunner.alertLevel, 'unaware');
});

test('the handler names the arrival site three seconds before reinforcements spawn', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0;
  const g = scenario([guard('caller', 3, -8)], { cfg, configure: mission => {
    mission.alertRules[0] = { level: 'alarm', effect: 'reinforcements', target: 'east-breach', delaySeconds: 6 };
  } });
  const { handlerRadio } = g.missionRunner.mission;
  g.events.emit('checkin-missed', { entity: 'caller', position: { x: 3, y: 0, z: -8 } });
  assert.equal(g.missionRunner.radioLine, handlerRadio.suspicious);
  const arrivals = [];
  g.events.on('enemy-spawned', ({ enemy }) => {
    if (enemy.reinforcement) arrivals.push({ enemy, time: g.time });
  });
  g.player.yaw = Math.PI / 2;
  fire(g);
  run(g, cfg.enemies.guard.hearing.callinSeconds);
  assert.equal(g.missionRunner.radioLine, handlerRadio.alarm);
  const line = handlerRadio.reinforcements['east-breach'];
  for (let i = 0; i < 300 && g.missionRunner.radioLine !== line; i++) step(g);
  assert.equal(g.missionRunner.radioLine, line);
  const warnedAt = g.time;
  assert.deepEqual(arrivals, []);
  run(g, cfg.stealth.reinforcementWarningLeadSeconds - 0.1);
  assert.deepEqual(arrivals, []);
  run(g, 0.2);
  assert.equal(arrivals.length, 2);
  assert.ok(arrivals.every(({ enemy, time }) => enemy.reinforcement
    && Math.abs(time - warnedAt - cfg.stealth.reinforcementWarningLeadSeconds) <= g.dt + 1e-8));
  run(g, cfg.stealth.handlerLineSeconds);
  assert.equal(g.missionRunner.radioLine, '');
  g.restart();
  assert.equal(g.enemies.list.length, 1);
  assert.equal(g.missionRunner.radioLine, '');
  run(g, 7);
  assert.equal(arrivals.length, 2);
});

test('restarting during a call or after its warning cancels pending events from that attempt', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0;
  const g = scenario([guard('caller', 3, -8)], { cfg, configure: mission => {
    mission.alertRules[0] = { level: 'alarm', effect: 'reinforcements', target: 'east-breach', delaySeconds: 6 };
  } });
  fire(g);
  g.restart();
  run(g, 7);
  assert.equal(g.missionRunner.alertLevel, 'unaware');
  fire(g);
  run(g, 5);
  assert.match(g.missionRunner.radioLine, /east breach/);
  assert.equal(g.enemies.list.length, 1);
  g.restart();
  run(g, 7);
  assert.equal(g.missionRunner.radioLine, '');
  assert.equal(g.enemies.list.length, 1);
});

test('the death recap identifies the guard or reinforcement whose real shot killed the player', () => {
  for (const reinforcement of [false, true]) {
    const cfg = structuredClone(config);
    cfg.enemies.guard.fire.aimError = 0;
    const g = scenario([], { cfg });
    g.health.god = false;
    g.enemies.spawn(guard('shooter', 0, -12, Math.PI), { reinforcement });
    run(g, 1);
    assert.equal(g.missionRunner.failureReason, 'player-dead');
    assert.equal(g.missionRunner.deathSource, reinforcement ? 'reinforcement' : 'guard');
    assert.equal(g.missionRunner.radioLine, '');
    g.restart();
    assert.equal(g.missionRunner.deathSource, null);
  }
});

test('the death recap identifies a fall out of bounds', () => {
  const g = scenario([]);
  g.player.pos.y = g.config.game.killPlaneY - 1;
  step(g);
  assert.equal(g.missionRunner.failureReason, 'player-dead');
  assert.equal(g.missionRunner.deathSource, 'out-of-bounds');
});

test('the live views show a guard rifle and raised hands only on cowering civilians', () => {
  const g = scenario([guard('sentry', 4, -8)], { configure: mission => {
    mission.civilianSpawns = [
      { id: 'civilian', position: { x: 2, y: 0, z: -8 } },
      { id: 'hostage-1', role: 'hostage', position: { x: -2, y: 0, z: -8 } },
    ];
  } });
  const scene = new Scene();
  const guardView = createEnemyView(scene, g);
  const civilianView = createCivilianView(scene, g);
  const [, civilianModel, hostageModel] = scene.children;
  const arms = civilianModel.getObjectByName('raised-hands');
  assert.ok(scene.children[0].getObjectByName('guard-rifle'));
  assert.equal(civilianModel.getObjectByName('guard-rifle'), undefined);
  civilianView.update(g.dt);
  assert.equal(arms.visible, false);
  fire(g);
  civilianView.update(g.dt);
  assert.equal(arms.visible, true);
  assert.equal(hostageModel.children[0].material.color.getHex(), g.config.render.colors.hostage);
  assert.notEqual(civilianModel.children[0].material.color.getHex(), g.config.render.colors.hostage);
  guardView.dispose();
  civilianView.dispose();
  assert.equal(scene.children.length, 0);
});
