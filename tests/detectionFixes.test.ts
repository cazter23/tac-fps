// Task 006: detection and alert fixes, through the real game (createGame) on a live mission.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { yawTo } from '../src/enemies/ai/perception.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import type { Game, GameConfig } from '../src/game/createGame.ts';
import type { EnemyRecord, SoundEvent, Vec3 } from '../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, run, step, type ScriptedInput } from './helpers/headlessGame.ts';

// The open yard of Graybox Rescue, well away from walls and the other guards.
const YARD = { x: 0, y: 0, z: 8 };

// A live Graybox Rescue attempt with no guards, the player standing in the yard (in god mode,
// so a guard who turns and shoots doesn't end the attempt).
export function yardGame({ cfg = config }: { cfg?: GameConfig } = {}) {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, mission: loadMission('graybox-dev'), input });
  g.debug.toggleGod();
  g.enemies.clear();
  g.player.respawn({ ...YARD, yaw: 0 });
  return { g, input };
}

// A guard `metres` straight ahead of the player along −Z, facing `facing` (radians).
export function guardAhead(
  g: Game,
  id: string,
  metres: number,
  { facing = 0, dx = 0 }: { facing?: number; dx?: number } = {},
): EnemyRecord {
  return g.enemies.spawn({ id, position: { x: YARD.x + dx, y: 0, z: YARD.z - metres }, yaw: facing });
}

// Face `target` and pull the trigger once.
export function shootAt(g: Game, input: ScriptedInput, target: { position: Vec3 }): void {
  g.player.yaw = yawTo(g.player.pos, target.position);
  g.player.pitch = 0;
  input.tap('fire');
  step(g);
}

test('H1: a lone guard shot dead from 10 m behind does not raise Alarm', () => {
  const { g, input } = yardGame();
  const guard = guardAhead(g, 'lone', 10);   // facing −Z: his back is to the player
  shootAt(g, input, guard);
  assert.equal(guard.alive, false, 'the rifle kills in one hit');
  run(g, 5);
  assert.notEqual(g.missionRunner!.alertLevel, 'alarm');
});

function suppressedConfig(): GameConfig {
  const cfg = structuredClone(config);
  (cfg.weapons['rifle-basic'] as { suppressed: boolean }).suppressed = true;   // only the impact and the sight can warn them
  return cfg;
}

test('being shot at gets a reaction: a round landing close, or an ally dropping in view, turns guards to the shooter', () => {
  const { g, input } = yardGame({ cfg: suppressedConfig() });
  const victim = guardAhead(g, 'victim', 10);
  const neighbour = guardAhead(g, 'neighbour', 10, { dx: 1.5 });              // back turned, 1.5 m from the round
  const witness = guardAhead(g, 'witness', 10, { dx: 5, facing: Math.PI / 2 }); // looking at the victim, not the player
  const far = guardAhead(g, 'far', 10, { dx: -9 });                             // back turned, too far from it
  const { x, y, z } = g.viewPose(1);
  const origin = { x, y, z };
  shootAt(g, input, victim);
  assert.equal(victim.alive, false);
  for (const guard of [neighbour, witness]) {
    assert.equal(guard.state, 'alert', guard.id);
    assert.ok(Math.hypot(guard.heardAt!.x - origin.x, guard.heardAt!.z - origin.z) < 0.5, `${guard.id} goes toward the shot's origin`);
  }
  assert.equal(far.state, 'idle');
  run(g, 1.5);
  const facing = (guard: EnemyRecord): number =>
    Math.abs(Math.atan2(Math.sin(guard.yaw - yawTo(guard.position, origin)), Math.cos(guard.yaw - yawTo(guard.position, origin))));
  assert.ok(facing(neighbour) < 0.2 && facing(witness) < 0.2, 'they turn toward the shooter');
});

// Fire one round high into the sky, so no impact lands near anyone: only hearing is tested.
function fireIntoSky(g: Game, input: ScriptedInput): void {
  g.player.pitch = 1.2;
  input.tap('fire');
  step(g);
}

test('gunshots carry beyond sight: guards past vision range hear an unsuppressed shot, a suppressed one stays local', () => {
  const { loudness } = config.audio;
  assert.ok(loudness.gunshot > config.enemies.guard.vision.range + 15, 'well beyond sight');
  const loud = yardGame();
  const near = guardAhead(loud.g, 'near', 40);
  const across = guardAhead(loud.g, 'across', loudness.gunshot - 5);
  const beyond = guardAhead(loud.g, 'beyond', loudness.gunshot + 5);
  const calls: string[] = [];
  loud.g.events.on('callin-started', ({ entity }) => calls.push(entity));
  fireIntoSky(loud.g, loud.input);
  assert.deepEqual([near.state, across.state, beyond.state], ['alert', 'alert', 'idle']);
  assert.deepEqual(calls.sort(), ['across', 'near']);

  const quiet = yardGame({ cfg: suppressedConfig() });
  const close = guardAhead(quiet.g, 'close', loudness['suppressed-shot'] + 3);
  fireIntoSky(quiet.g, quiet.input);
  assert.equal(close.state, 'idle', 'a suppressed shot is not heard a few metres past its radius');
});

test('a guard who hears the shot calls it in: Alarm after the call-in time, unless he is dropped first', () => {
  const { callinSeconds } = config.enemies.guard.hearing;
  for (const dropHim of [false, true]) {
    const { g, input } = yardGame();
    const target = guardAhead(g, 'target', 10);
    const witness = guardAhead(g, 'witness', 10, { dx: 6 });
    const calls: Array<[string, string]> = [];
    for (const name of ['callin-started', 'callin-interrupted', 'callin-completed'] as const) {
      g.events.on(name, ({ entity }) => calls.push([name, entity]));
    }
    shootAt(g, input, target);
    assert.deepEqual(calls, [['callin-started', 'witness']]);
    run(g, callinSeconds - 0.3);
    assert.notEqual(g.missionRunner!.alertLevel, 'alarm', 'still calling it in');
    if (dropHim) {
      shootAt(g, input, witness);
      assert.equal(witness.alive, false);
    }
    run(g, 0.5);
    if (dropHim) {
      assert.deepEqual(calls.at(-1), ['callin-interrupted', 'witness']);
      run(g, 5);
      assert.notEqual(g.missionRunner!.alertLevel, 'alarm');
    } else {
      assert.deepEqual(calls.at(-1), ['callin-completed', 'witness']);
      assert.equal(g.missionRunner!.alertLevel, 'alarm');
    }
  }
});

// Walk the player south (+Z) from the yard and collect his footstep sounds.
function stepsWhile(actions: string[], { seconds = 3 }: { seconds?: number } = {}): SoundEvent[] {
  const { g, input } = yardGame();
  const heard: SoundEvent[] = [];
  g.events.on('sound', sound => { if (sound.type === 'footstep' && sound.source === 'player') heard.push(sound); });
  for (const action of actions) input.hold(action);
  run(g, seconds);
  return heard;
}

test('crouch-walking is quieter than walking and louder than slow-walking; footsteps carry their pace', () => {
  const { audio } = config;
  const [walk] = stepsWhile(['move-back']);
  const [crouch] = stepsWhile(['move-back', 'crouch']);
  const [slow] = stepsWhile(['move-back', 'slow-walk']);
  assert.deepEqual([walk.pace, crouch.pace, slow.pace], ['walk', 'crouch-walk', 'slow-walk']);
  assert.equal(crouch.loudness, audio.loudness.footstep * audio.crouchWalkFootstepScale);
  assert.ok(slow.loudness < crouch.loudness && crouch.loudness < walk.loudness);
});

test('the escorted hostage keeps the player\'s actual pace and stance', () => {
  const { g, input } = yardGame();
  const hostage = g.civilians.list.find(c => c.role === 'hostage')!;
  hostage.position.x = g.player.pos.x;
  hostage.position.z = g.player.pos.z - 1;
  hostage.position.y = 0;
  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  const heard: SoundEvent[] = [];
  g.events.on('sound', sound => { if (sound.type === 'footstep' && sound.source === hostage.id) heard.push(sound); });
  input.hold('move-back');
  input.hold('crouch');
  run(g, 1.5);
  const before = hostage.position.z;
  const speed = g.player.speed;
  step(g, 20);
  assert.ok(Math.abs((hostage.position.z - before) / (20 * g.dt) - speed) < 0.05, 'same speed as the player');
  run(g, 2);
  assert.ok(heard.length > 0);
  const { audio } = config;
  assert.equal(heard.at(-1)!.pace, 'crouch-walk');
  assert.equal(heard.at(-1)!.loudness, audio.loudness.footstep * audio.hostageFootstepLoudnessScale * audio.crouchWalkFootstepScale);
});

test('a guard\'s stray bullet can kill any civilian: collateral on the debrief, no cost to the player', async () => {
  const { scoreRun } = await import('../src/progression/scoring.ts');
  const cfg = structuredClone(config);
  cfg.enemies.guard.fire.aimError = 0;
  const { g, input } = yardGame({ cfg });
  const bystander = g.civilians.spawn({ id: 'bystander', position: { x: 0, y: 0, z: 4 } });   // between guard and player
  guardAhead(g, 'shooter', 10, { facing: Math.PI });                                          // facing the player
  run(g, 1);
  assert.equal(bystander.alive, false, 'the guard\'s round hit the civilian in the way');
  let stats = g.missionRunner!.stats;
  assert.equal(stats.collateralCivilians, 1);
  assert.equal(stats.civiliansKilled, 0);
  assert.ok(Array.isArray(stats.killedEntities));
  assert.ok(!stats.killedEntities.includes('bystander'));
  const scored = scoreRun({
    ...stats,
    outcome: 'success',
    objectives: stats.objectives.map(o => ({ ...o, state: 'complete' as const })),
  });
  assert.equal(scored.collateralCivilians, 1);
  assert.equal(scored.objectiveClean, true, 'a guard\'s kill does not spoil the clean result');

  // The player's own kill still counts against him.
  const victim = g.civilians.spawn({ id: 'victim', position: { x: 6, y: 0, z: 2 } });
  shootAt(g, input, victim);
  stats = g.missionRunner!.stats;
  assert.equal(victim.alive, false);
  assert.equal(stats.civiliansKilled, 1);
  assert.equal(stats.collateralCivilians, 1);
});

test('R4: stealth tuning comes from the game config (config.stealth reaches the alert system)', () => {
  assert.ok(config.stealth, 'stealth is in the config index');
  const cfg = structuredClone(config);
  cfg.stealth.suspiciousCooldownSeconds = 2;
  const { g } = yardGame({ cfg });
  g.events.emit('player-sight-lost', { entity: 'nobody', position: { x: 0, y: 0, z: 0 } });
  assert.equal(g.missionRunner!.alertLevel, 'suspicious');
  run(g, 2.1);
  assert.equal(g.missionRunner!.alertLevel, 'unaware', 'the injected 2 s cooldown, not the default');
});

test('the handler radio tells the player what the compound is doing, and warns before reinforcements arrive', async () => {
  const { validateMission } = await import('../src/mission/validateMission.ts');
  const { stealth } = config;
  const { g } = yardGame();
  const mission = g.missionRunner!.mission;
  const said: Array<[number, string]> = [];
  g.events.on('handler-radio', ({ line }) => said.push([g.time, line]));
  const spawnedAt: number[] = [];
  g.events.on('enemy-spawned', () => spawnedAt.push(g.time));

  g.events.emit('player-sight-lost', { entity: 'nobody', position: { x: 0, y: 0, z: 0 } });
  assert.equal(g.missionRunner!.radioLine, mission.handlerRadio!.suspicious);
  run(g, stealth.handlerLineSeconds + 0.1);
  assert.equal(g.missionRunner!.radioLine, '', 'a line is short and timed');

  g.events.emit('callin-started', { entity: 'nobody' });
  g.events.emit('callin-completed', { entity: 'nobody', position: { x: 0, y: 0, z: 0 } });
  const alarmAt = g.time;
  assert.equal(g.missionRunner!.radioLine, mission.handlerRadio!.alarm);
  const { delaySeconds, target } = mission.alertRules![0];
  run(g, delaySeconds! + 1);
  const warning = said.find(([, line]) => line === mission.handlerRadio!.reinforcements![target!]);
  assert.ok(warning, 'the reinforcement line names where they come from');
  assert.equal(spawnedAt.length, mission.reinforcementSpawns![target!].length);
  assert.ok(Math.abs(spawnedAt[0] - warning[0] - stealth.reinforcementWarningLeadSeconds) < 0.05, 'said ahead of their arrival');
  assert.ok(warning[0] > alarmAt);

  // Lines are mission data, checked like the rest of it.
  const bad = structuredClone(mission);
  bad.handlerRadio!.reinforcements = { 'north-gate': 'Nobody is coming from here.' };
  assert.ok(validateMission(bad).some(problem => problem.startsWith('handlerRadio.reinforcements.north-gate:')));
  assert.deepEqual(validateMission(mission), []);
});

test('the death recap names what killed you, and repeats the handler\'s warning for reinforcements', () => {
  const kill = (g: Game, enemyId: string): void =>
    g.events.emit('player-hit', { enemyId, damage: g.health.max * 2, point: { ...g.player.pos } });

  const byGuard = yardGame();
  byGuard.g.health.god = false;
  const guard = guardAhead(byGuard.g, 'shooter', 10);
  kill(byGuard.g, guard.id);
  step(byGuard.g, 2);
  assert.equal(byGuard.g.missionRunner!.outcome, 'failed');
  assert.deepEqual(byGuard.g.missionRunner!.deathRecap, { by: 'guard', text: 'Killed by a guard.' });

  const { g } = yardGame();
  g.health.god = false;
  const mission = g.missionRunner!.mission;
  g.events.emit('callin-started', { entity: 'nobody' });
  g.events.emit('callin-completed', { entity: 'nobody', position: { x: 0, y: 0, z: 0 } });
  run(g, mission.alertRules![0].delaySeconds! + 0.5);
  const reinforcement = g.enemies.list.find(enemy => enemy.reinforcement);
  assert.ok(reinforcement);
  kill(g, reinforcement.id);
  step(g, 2);
  const recap = g.missionRunner!.deathRecap!;
  assert.equal(recap.by, 'reinforcement');
  assert.equal(recap.site, 'east-breach');
  assert.ok(recap.text.includes(mission.handlerRadio!.reinforcements!['east-breach']), recap.text);
});

const blind = (): GameConfig => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0;   // hearing only
  return cfg;
};
const response = config.ai.compoundResponse;
const dist = (a: { x: number; y?: number; z: number }, b: { x: number; y?: number; z: number }): number =>
  Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0), a.z - b.z);

test('nobody goes deaf: a guard on a Suspicious search order still hears, checks it, then takes the order up again', () => {
  const { g } = yardGame({ cfg: blind() });
  const guard = guardAhead(g, 'searcher', 6);
  g.events.emit('player-sight-lost', { entity: guard.id, position: { x: 0, y: 0, z: -4 } });
  assert.equal(guard.compoundOrder?.kind, 'search');
  assert.equal(guard.followingOrder, true);
  const noise = { x: 3, y: 0, z: 1 };
  g.events.emit('sound', { position: noise, loudness: 10, type: 'footstep', source: 'player' });
  assert.equal(guard.state, 'alert', 'he heard it');
  assert.equal(guard.followingOrder, false, 'his own lead now');
  assert.deepEqual(guard.heardAt, noise);
  for (let i = 0; i < 60 * 30 && !guard.followingOrder; i++) step(g);
  assert.equal(guard.followingOrder, true, 'back on his order once he had looked');
  assert.equal(g.missionRunner!.alertLevel, 'suspicious');
});

test('steady gunfire does not pin a guard turning toward it: he still moves off to investigate', () => {
  const { g } = yardGame({ cfg: blind() });
  const listener = guardAhead(g, 'listener', 10);
  const shooter = guardAhead(g, 'shooter', 10, { dx: 8 });
  const { alertSeconds, callinSeconds } = config.enemies.guard.hearing;
  assert.ok(3 * alertSeconds < callinSeconds - 0.2, 'checked before the call-in hands out Alarm orders');
  for (let t = 0; t < 3 * alertSeconds; t += 0.1) {
    g.events.emit('sound', { position: { ...shooter.position, y: 1.6 }, loudness: config.audio.loudness.gunshot, type: 'gunshot', source: shooter.id });
    run(g, 0.1);
  }
  assert.notEqual(g.missionRunner!.alertLevel, 'alarm');
  assert.equal(listener.state, 'investigate');
});

test('the shared last-known position goes cold: hunters fall back to the objective', () => {
  const { g } = yardGame({ cfg: blind() });
  for (const [id, dx] of [['h1', 0], ['h2', 3], ['h3', -3]] as const) guardAhead(g, id, 6, { dx });
  const seenAt = { x: 0, y: 0, z: -2 };
  g.events.emit('callin-started', { entity: 'h1' });
  g.events.emit('callin-completed', { entity: 'h1', position: seenAt });
  assert.equal(g.missionRunner!.alertLevel, 'alarm');
  const hunters = () => g.enemies.list.filter(guard => guard.compoundOrder?.kind === 'hunt');
  assert.equal(hunters().length, response.alarmResponders);
  for (const guard of hunters()) assert.ok(dist(guard.compoundOrder!.position, seenAt) < 4);
  run(g, response.lastKnownSeconds + response.reassignSeconds + 0.1);
  const hostage = g.civilians.list.find(c => c.role === 'hostage')!;
  for (const guard of hunters()) assert.ok(dist(guard.compoundOrder!.position, hostage.position) < 4, 'the trail went cold');
});
