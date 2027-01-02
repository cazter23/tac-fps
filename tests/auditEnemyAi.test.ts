import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { createCompoundDirector } from '../src/enemies/ai/compoundDirector.ts';
import { createGuardLocomotion, walkTo, type GuardLocomotion } from '../src/enemies/ai/locomotion.ts';
import { angleDiff, yawTo } from '../src/enemies/ai/perception.ts';
import { createEnemy } from '../src/enemies/enemy.ts';
import { createEventBus } from '../src/game/events.ts';
import { createRunStats } from '../src/mission/runStats.ts';
import type { GameConfig } from '../src/game/createGame.ts';
import type {
  Box,
  BoxKind,
  CivilianRecord,
  DoorRecord,
  DoorSystem,
  EnemyRecord,
  EventMap,
  NavGrid,
  NavPoint,
  Vec3,
  WallDef,
} from '../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, step, testMap } from './helpers/headlessGame.ts';

const point = (x: number, y = 0, z = 0): Vec3 => ({ x, y, z });
const box = (min: Vec3, max: Vec3, kind: BoxKind = 'wall'): Box => ({ min, max, kind });

function suppressedConfig(): GameConfig {
  const cfg = structuredClone(config);
  (cfg.weapons['rifle-basic'] as { suppressed: boolean }).suppressed = true;
  return cfg;
}

test('bullet impact reactions require line-of-sight and respect Alarm holding posts', () => {
  const wall: WallDef = { x1: -10, z1: -10, x2: 10, z2: -10, height: 4, thickness: 0.4 };
  const input = createScriptedInput();
  const g = makeHeadlessGame({
    config: suppressedConfig(),
    map: testMap({ walls: [wall], spawn: { x: 0, z: 0, yaw: 0 } }),
    input,
  });
  g.debug.toggleGod();

  // Both guards are within impactReactionRadius (3 m) of the impact at (0, ~1.6, -9.8)
  // and well beyond suppressed-shot loudness (5 m) from the player at z = 0.
  const behindWall = g.enemies.spawn({ id: 'behind-wall', position: point(0, 0, -11.0), yaw: 0 });
  const sameSide = g.enemies.spawn({ id: 'same-side', position: point(1.5, 0, -8.8), yaw: 0 });
  const playerOrigin = { ...g.viewPose(1) };

  g.player.yaw = 0;
  g.player.pitch = 0;
  input.tap('fire');
  step(g);

  assert.equal(behindWall.state, 'idle', 'guard behind a solid wall must not react to an impact on the outside');
  assert.equal(sameSide.state, 'alert', 'guard with line of sight to a near impact still reacts');
  assert.ok(
    Math.hypot(sameSide.heardAt!.x - playerOrigin.x, sameSide.heardAt!.z - playerOrigin.z) < 0.5,
    'open-air impact reaction points toward the shooter origin',
  );

  // At Alarm, a holding guard in search re-centers searchYaw on the shot origin without abandoning his order.
  const alarmCfg = suppressedConfig();
  alarmCfg.ai.compoundResponse.alarmResponders = 0;
  alarmCfg.enemies.guard.vision.range = 0;
  const alarmInput = createScriptedInput();
  const alarmGame = makeHeadlessGame({
    config: alarmCfg,
    map: testMap({ walls: [wall], spawn: { x: 0, z: 0, yaw: 0 } }),
    input: alarmInput,
  });
  alarmGame.debug.toggleGod();
  const holder = alarmGame.enemies.spawn({ id: 'holder', position: point(1.5, 0, -8.8), yaw: 0 });
  alarmGame.events.emit('alert-changed', { level: 'alarm', previous: 'unaware', cause: 'test', position: point(0, 0, 0) });
  step(alarmGame, 5);
  assert.equal(holder.state, 'search');
  assert.equal(holder.followingOrder, true);
  const orderBefore = structuredClone(holder.compoundOrder);
  holder.searchYaw = 0;
  holder.yaw = 0;

  const alarmOrigin = { ...alarmGame.viewPose(1) };
  alarmGame.player.yaw = 0;
  alarmGame.player.pitch = 0;
  alarmInput.tap('fire');
  step(alarmGame);

  assert.equal(holder.state, 'search', 'Alarm holder stays in search rather than being pulled into alert');
  assert.equal(holder.followingOrder, true, 'Alarm holder keeps followingOrder');
  assert.deepEqual(holder.compoundOrder, orderBefore, 'Alarm holder keeps compoundOrder');
  const expectedYaw = yawTo(holder.position, alarmOrigin);
  assert.ok(Math.abs(angleDiff(holder.searchYaw, expectedYaw)) < 0.05, 'Alarm holder re-centers searchYaw toward shot origin');
});

test('at Alarm, a holding guard in search turns his sweep center toward a player gunshot behind him without losing his order', () => {
  const cfg = structuredClone(config);
  cfg.ai.compoundResponse.alarmResponders = 0;
  cfg.enemies.guard.vision.range = 0;
  const g = makeHeadlessGame({ config: cfg, map: testMap({ spawn: { x: 0, z: 8, yaw: 0 } }) });
  g.debug.toggleGod();

  const holder = g.enemies.spawn({ id: 'holder', position: point(0, 0, 0), yaw: 0 });
  g.events.emit('alert-changed', { level: 'alarm', previous: 'unaware', cause: 'test', position: point(0, 0, -10) });
  step(g, 5);
  assert.equal(holder.state, 'search');
  assert.equal(holder.followingOrder, true);
  assert.equal(holder.compoundOrder?.kind, 'hold');

  // Force him to be staring north (−Z) while the player fires south (+Z) behind him.
  holder.searchYaw = 0;
  holder.yaw = 0;
  holder.stateTime = 1.25;
  const orderBefore = structuredClone(holder.compoundOrder);
  const gunshotPos = point(0, 1.6, 8);

  g.events.emit('sound', {
    position: gunshotPos,
    loudness: cfg.audio.loudness.gunshot,
    type: 'gunshot',
    source: 'player',
  });

  const wantYaw = yawTo(holder.position, gunshotPos);
  assert.equal(holder.state, 'search');
  assert.equal(holder.followingOrder, true);
  assert.deepEqual(holder.compoundOrder, orderBefore);
  assert.ok(Math.abs(angleDiff(holder.searchYaw, wantYaw)) < 1e-6, 'searchYaw re-centers on the player gunshot behind him');
  assert.equal(holder.stateTime, 0, 'search sweep phase resets toward the new center');

  // Must turn smoothly at turnRate instead of teleporting 180° in a single tick.
  step(g);
  const maxOneTickTurn = holder.def.turnRate * g.dt + 1e-6;
  assert.ok(
    Math.abs(angleDiff(0, holder.yaw)) <= maxOneTickTurn,
    `guard must respect turnRate on the first tick (turned ${Math.abs(angleDiff(0, holder.yaw)).toFixed(3)} rad)`,
  );
  assert.ok(
    Math.abs(angleDiff(holder.yaw, wantYaw)) > 1.0,
    'guard does not instantly snap 180° behind himself in one tick',
  );

  // Within ~0.5 s at turnRate=7 rad/s he finishes turning to face the gunshot's sweep center.
  step(g, 35);
  assert.ok(Math.abs(angleDiff(holder.yaw, wantYaw)) <= holder.def.hearing.lookSweep + 0.05, 'guard turns to cover the gunshot behind him');

  // An idle guard at Alarm also rotates smoothly via search rather than snapping yaw.
  const idleGuard = g.enemies.spawn({ id: 'idle-alarm', position: point(3, 0, 0), yaw: 0 });
  idleGuard.state = 'idle';
  idleGuard.compoundOrder = null;
  idleGuard.followingOrder = false;
  g.events.emit('sound', {
    position: point(3, 1.6, 8),
    loudness: cfg.audio.loudness.gunshot,
    type: 'gunshot',
    source: 'player',
  });
  assert.equal(idleGuard.yaw, 0, 'idle guard yaw does not snap synchronously on sound');
  assert.equal(idleGuard.state, 'search', 'idle guard transitions to search to turn smoothly');
});

test('a guard shooting through another guard hits the intervening ally instead of the player behind him', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.fire.aimError = 0;
  const g = makeHeadlessGame({ config: cfg, map: testMap({ spawn: { x: 0, z: 8, yaw: 0 } }) });
  g.debug.toggleGod();

  // Blocker stands directly between shooter (z = -2) and player (z = 8), facing away from the player.
  const blocker = g.enemies.spawn({ id: 'blocker', position: point(0, 0, 4), yaw: 0 });
  const shooter = g.enemies.spawn({ id: 'shooter', position: point(0, 0, -2), yaw: Math.PI });

  const stats = createRunStats(g.events, { missionId: 'friendly-fire-test', objectives: [], now: () => g.time });
  const deathEvents: EventMap['entity-died'][] = [];
  g.events.on('entity-died', (payload) => deathEvents.push(payload));
  const playerHitsWhileAlive: EventMap['player-hit'][] = [];
  const shotsWhileAlive: EventMap['enemy-shot'][] = [];
  g.events.on('player-hit', (payload) => {
    if (blocker.alive) playerHitsWhileAlive.push(payload);
  });
  g.events.on('enemy-shot', (payload) => {
    if (payload.enemyId === shooter.id && blocker.alive) shotsWhileAlive.push(payload);
  });

  // Step tick-by-tick until the intervening guard is killed by friendly fire (or timeout).
  for (let i = 0; i < 120 && blocker.alive; i++) step(g);

  assert.equal(blocker.alive, false, 'the intervening guard should be killed by the ally behind him');
  assert.ok(shotsWhileAlive.length >= 2, 'rifle guard damage (50) kills a 100 HP guard in two shots');
  assert.equal(playerHitsWhileAlive.length, 0, 'no shot should pass through a living ally to hit the player');
  assert.equal(deathEvents.at(-1)?.entity, blocker.id);
  assert.equal(deathEvents.at(-1)?.source, shooter.id, 'friendly-fire death attributes the shooting guard as source');
  assert.equal(stats.snapshot.kills, 0, 'friendly-fire guard kill is not credited as a player kill');
  assert.deepEqual(stats.snapshot.killedEntities, [], 'friendly-fire guard kill is not added to player killedEntities');

  // Killing the remaining guard as the player IS credited.
  g.enemies.damage(shooter, shooter.health, 'player');
  assert.equal(stats.snapshot.kills, 1, 'player-sourced enemy kill increments kills');
  assert.deepEqual(stats.snapshot.killedEntities, [shooter.id], 'player-sourced enemy kill is recorded');
  stats.dispose();
  for (const shot of shotsWhileAlive) {
    assert.equal(shot.hitPlayer, false, 'friendly-fire shot must not set hitPlayer');
    assert.ok(
      Math.abs(shot.end.z - blocker.position.z) <= blocker.radius + 0.05,
      `tracer should stop on the intervening guard (end.z=${shot.end.z})`,
    );
  }
});

test('spawning 3 reinforcements at Alarm batches nav.findPath into a single assignment on the next tick', () => {
  const events = createEventBus();
  const list: EnemyRecord[] = [];
  const tuning = { ...config.ai.compoundResponse, alarmResponders: 1 };
  type HostageStub = Pick<CivilianRecord, 'id' | 'role' | 'alive' | 'position'>;
  const hostage: HostageStub = { id: 'hostage', role: 'hostage', alive: true, position: point(20, 0, 0) };
  const civilians = { list: [hostage as unknown as CivilianRecord] };

  let findPathCalls = 0;
  const navStub: Pick<NavGrid, 'isFree' | 'findPath' | 'groundBelow'> = {
    isFree: () => true,
    findPath: (_from: NavPoint, to: NavPoint) => {
      findPathCalls += 1;
      return [{ x: to.x, y: to.y ?? 0, z: to.z }];
    },
    groundBelow: (p: NavPoint) => p.y ?? 0,
  };
  const nav = navStub as unknown as NavGrid;

  const director = createCompoundDirector({ list, events, tuning, civilians, nav });
  function spawn(id: string, position: Vec3, reinforcement = false): EnemyRecord {
    const guard = createEnemy({ id, def: config.enemies.guard, position, yaw: 0 });
    guard.reinforcement = reinforcement;
    list.push(guard);
    director.guardSpawned(guard);
    return guard;
  }

  spawn('regular-1', point(0, 0, 0), false);
  events.emit('alert-changed', { level: 'alarm', previous: 'unaware', cause: 'test', position: point(0, 0, 5) });
  findPathCalls = 0;

  const r1 = spawn('reinf-1', point(10, 0, 0), true);
  const r2 = spawn('reinf-2', point(11, 0, 0), true);
  const r3 = spawn('reinf-3', point(12, 0, 0), true);

  assert.equal(findPathCalls, 0, 'guardSpawned must not run synchronous A* sweeps during a spawn batch');
  assert.equal(r1.compoundAlerted, true);
  assert.equal(r2.compoundAlerted, true);
  assert.equal(r3.compoundAlerted, true);

  director.beginTick(0.016);
  assert.equal(findPathCalls, list.length, 'beginTick runs exactly one batched assignment for all living guards');
  for (const r of [r1, r2, r3]) {
    assert.equal(r.compoundOrder?.kind, 'hunt', `${r.id} receives a hunt order on the first tick`);
  }

  director.endTick();
  assert.equal(findPathCalls, list.length, 'endTick must not trigger a redundant second assignment');
});

test('walkTo returns blocked instead of stalling forever on vertical waypoints or permanently blocked doors', () => {
  // 1. Waypoint directly above on another floor (dist <= 1e-6, sameLevel === false).
  const verticalGuard = createEnemy({ id: 'vertical', def: config.enemies.guard, position: point(0, 0, 0), yaw: 0 });
  let pathCalls = 0;
  const verticalActions: GuardLocomotion = {
    path: () => {
      pathCalls += 1;
      return [point(0, 3, 0)];
    },
    sameLevel: (_e, p) => p.y === 0,
    openDoor: () => {},
    move: () => { throw new Error('must not move horizontally when dist <= 1e-6'); },
  };
  let verticalResult: 'arrived' | 'moving' | 'blocked' = 'moving';
  for (let i = 0; i < 200 && verticalResult === 'moving'; i++) {
    verticalResult = walkTo(verticalGuard, point(0, 3, 0), { speed: 2, snap: 0, arrive: 0.1 }, verticalActions, 0.1);
  }
  assert.equal(verticalResult, 'blocked', 'vertical waypoint stall must escalate to blocked');
  assert.equal(pathCalls, verticalGuard.def.nav.maxRepaths + 1, 'repaths up to maxRepaths before blocking');
  assert.ok(Number.isFinite(verticalGuard.position.x) && Number.isFinite(verticalGuard.position.z));

  // 2. Actor-blocked door that never becomes passable past nav.doorBlockedSeconds.
  const doorGuard = createEnemy({ id: 'door-guard', def: config.enemies.guard, position: point(-0.5, 0, 0), yaw: -Math.PI / 2 });
  const doorStub: Pick<DoorRecord, 'x' | 'z' | 'normal' | 'box'> = {
    x: 0, z: 0, normal: { x: 1, z: 0 },
    box: box(point(-0.05, 0, -0.5), point(0.05, 2, 0.5), 'door'),
  };
  let openCalls = 0;
  const doorsStub: Pick<DoorSystem, 'list' | 'open' | 'isPassable'> = {
    list: [doorStub as unknown as DoorRecord],
    open: () => { openCalls += 1; },
    isPassable: () => false,
  };
  const doorActions = createGuardLocomotion({ boxes: [] }, null, doorsStub as unknown as DoorSystem);
  let doorResult: 'arrived' | 'moving' | 'blocked' = 'moving';
  for (let i = 0; i < 500 && doorResult === 'moving'; i++) {
    doorResult = walkTo(doorGuard, point(2, 0, 0), { speed: 1, snap: 0, arrive: 0.1 }, doorActions, 0.1);
  }
  assert.ok(openCalls > 0, 'guard still attempts to open the shut door after doorPauseSeconds');
  assert.equal(doorResult, 'blocked', 'permanently blocked door must escalate to blocked past doorBlockedSeconds');
});
