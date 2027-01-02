// Nightingale as a mission (task 004, Checkpoint C): deployable, playable start to finish from
// both insertions and by both staircases, with its Alarm reinforcements, floor-aware audio
// listener and briefing floor plan.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../../src/config/index.ts';
import { deploymentBlock, maps } from '../../src/config/maps/index.ts';
import { nightingale } from '../../src/config/maps/nightingale.ts';
import { selectAmbience } from '../../src/audio/ambience.ts';
import { missionPlan } from '../../src/mapgraph/missionPlan.ts';
import { planColors } from '../../src/mapgraph/renderPlanSvg.ts';
import { loadMission } from '../../src/mission/loadMission.ts';
import { scoreRun } from '../../src/progression/scoring.ts';
import { buildWorld, floorAt } from '../../src/world/blocks.ts';
import type { Game } from '../../src/game/createGame.ts';
import type { EnemyRecord, EventMap, NavWaypoint, Vec3, XZ } from '../../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, run, step, type ScriptedInput } from '../helpers/headlessGame.ts';

const anchor = (id: string): Vec3 => nightingale.anchors.find(entry => entry.id === id)!.position;

// Play the mission the way a player would, by keys: walk the navigation route to `target`,
// pressing the interact key at any shut door (or a cowering hostage) ahead. `each` runs every tick.
function travel(g: Game, input: ScriptedInput, target: Vec3, each: () => void = () => {}): void {
  const near = (point: XZ): number => Math.hypot(point.x - g.player.pos.x, point.z - g.player.pos.z);
  let ticks = 0;
  let route: NavWaypoint[] | null = null;
  let stalled = 0;
  while (!g.missionRunner?.outcome && (near(target) > 0.3 || Math.abs(target.y - g.player.pos.y) > 0.5)) {
    if (!route || !route.length || stalled > 45) {
      route = g.nav.findPath(g.player.pos, target, { snap: 0.2, openDoors: true });
      assert.ok(route, `no route from ${JSON.stringify(g.player.pos)} to ${JSON.stringify(target)}`);
      if (!route.length) break;
      stalled = 0;
    }
    while (route.length > 1 && near(route[0]) < 0.2) route.shift();
    const next = route[0];
    if (near(next) < 0.2) { route = null; continue; }
    g.player.yaw = Math.atan2(-(next.x - g.player.pos.x), -(next.z - g.player.pos.z));
    const door = g.doors.target(g.player);
    const before = { ...g.player.pos };
    if (door && !door.open && near(door) < 1.4) {
      input.release('move-forward');
      input.tap('interact');
      for (let i = 0; i < 80; i++) { step(g); each(); }
    } else {
      input.hold('move-forward');
      step(g);
      each();
    }
    stalled = Math.hypot(g.player.pos.x - before.x, g.player.pos.z - before.z) < 0.005 ? stalled + 1 : 0;
    ticks += 1;
    assert.ok(ticks < 60 * 90, `player never reached ${JSON.stringify(target)} (at ${JSON.stringify(g.player.pos)})`);
  }
  input.release('move-forward');
}

function flightsUsed(g: Game, position: () => Vec3): { used: Set<string>; sample(): void } {
  const used = new Set<string>();
  return {
    used,
    sample() {
      const at = g.nav.locate(position());
      if (at.flight !== undefined) used.add(g.world.stairs[at.flight].id);
    },
  };
}

type StairSide = 'west' | 'east';

const plays: Array<{ insertion: string; down: StairSide; up: StairSide }> = [
  { insertion: 'front', down: 'west', up: 'east' },
  { insertion: 'service', down: 'east', up: 'west' },
];
const stairEnds: Record<StairSide, { top: Vec3; foot: Vec3 }> = {
  west: { top: anchor('west-stair-top'), foot: anchor('west-stair-foot') },
  east: { top: { x: 7, y: 0, z: -8.9 }, foot: { x: 7, y: -3.2, z: -15.1 } },
};

for (const { insertion, down, up } of plays) {
  test(`Nightingale plays start to finish: in by the ${insertion} entrance, down the ${down} stairs, up the ${up}`, () => {
    const mission = loadMission('nightingale');
    assert.equal(deploymentBlock(mission), null);
    const input = createScriptedInput();
    const g = makeHeadlessGame({ mission, input, insertionId: insertion });
    g.debug.clearEnemies();   // the route is the subject here; guards have their own tests
    const ended: EventMap['mission-ended'][] = [];
    g.events.on('mission-ended', event => ended.push(event));
    assert.deepEqual({ ...g.player.pos }, mission.insertionPoints.find(point => point.id === insertion)!.position);
    assert.deepEqual(g.missionRunner!.objectives.map(objective => [objective.id, objective.state]),
      [['rescue-target', 'active'], ['extract', 'active']]);

    const hostage = g.civilians.list.find(c => c.role === 'hostage')!;
    const mine = flightsUsed(g, () => g.player.pos);
    const theirs = flightsUsed(g, () => hostage.position);
    const each = () => { mine.sample(); theirs.sample(); };

    travel(g, input, stairEnds[down].top, each);
    travel(g, input, stairEnds[down].foot, each);
    assert.deepEqual([...mine.used], [`${down}-stairs`]);
    assert.ok(g.player.pos.y < -2.9);

    // Into the holding room, face the hostage, free them.
    const beside = { x: hostage.position.x - 1.1, y: -3.2, z: hostage.position.z };
    travel(g, input, beside, each);
    g.player.yaw = Math.atan2(-(hostage.position.x - g.player.pos.x), -(hostage.position.z - g.player.pos.z));
    assert.equal(g.civilians.recruitTarget(g.player), hostage);
    input.tap('interact');
    step(g);
    assert.equal(hostage.state, 'escort');
    run(g, 0.1);
    assert.equal(g.missionRunner!.phase, 'extraction');

    travel(g, input, stairEnds[up].foot, each);
    travel(g, input, stairEnds[up].top, each);
    travel(g, input, mission.extractionPoint.position, each);
    for (let i = 0; i < 60 * 15 && !g.missionRunner!.outcome; i++) { step(g); each(); }

    assert.equal(g.missionRunner!.outcome, 'success');
    assert.deepEqual(ended, [{ outcome: 'success' }]);
    assert.ok(g.missionRunner!.objectives.every(objective => objective.state === 'complete'));
    assert.ok(mine.used.has(`${up}-stairs`), 'the player came up the other staircase');
    assert.ok(theirs.used.has(`${up}-stairs`), 'the hostage climbed it too');
    assert.equal(hostage.alive, true);
    assert.equal(hostage.position.y, 0);
    const result = scoreRun(g.missionRunner!.stats);
    assert.equal(result.missionId, 'nightingale');
    assert.equal(result.outcome, 'success');
  });
}

test('Alarm brings two reinforcements in by the front gate, once', () => {
  const mission = loadMission('nightingale');
  assert.deepEqual(Object.keys(mission.reinforcementSpawns!), ['front-approach']);
  const front = anchor('front-approach');
  assert.deepEqual(mission.reinforcementSpawns!['front-approach'].map(spawn => spawn.position),
    [front, { ...front, x: front.x + 2 }]);
  const g = makeHeadlessGame({ mission, insertionId: 'service' });
  g.debug.toggleGod();
  const spawned: EnemyRecord[] = [];
  const arrivedAt: Vec3[] = [];
  g.events.on('enemy-spawned', ({ enemy }) => { spawned.push(enemy); arrivedAt.push({ ...enemy.position }); });
  g.events.emit('callin-started', { entity: 'gate-guard' });
  g.events.emit('callin-completed', { entity: 'gate-guard', position: { ...g.player.pos } });
  assert.equal(g.missionRunner!.alertLevel, 'alarm');
  run(g, 29);
  assert.equal(spawned.length, 0);
  run(g, 2);
  assert.equal(spawned.length, 2);
  for (const position of arrivedAt) assert.ok(position.z > 22 && position.y === 0, 'outside the front gate');
  run(g, 40);
  assert.equal(spawned.length, 2);
  assert.equal(g.enemies.list.length, 11);
  // They come in through the gate rather than standing outside it.
  assert.ok(spawned.some(enemy => enemy.position.z < 22), 'a reinforcement has entered the compound');
});

test('the audio listener is on the floor the player stands on, and the yard generator is an emitter', () => {
  const world = buildWorld(nightingale);
  assert.equal(floorAt(world, 0), 0);
  assert.equal(floorAt(world, -3.2), -1);
  assert.equal(floorAt(world, -3.0), -1);     // first step
  assert.equal(floorAt(world, -1.6), -1);     // mid-flight still counts as the floor below
  assert.equal(floorAt(world, -0.2), 0);      // last step
  assert.equal(floorAt(world, 0.9), 0);       // on a crate
  assert.equal(floorAt(world, -9), -1);
  assert.equal(floorAt(buildWorld(maps.graybox), 1.1), 0);
  const emitters = selectAmbience({ emitters: world.map.ambientEmitters });
  assert.deepEqual(emitters.map(emitter => [emitter.id, emitter.kind, emitter.radius]), [['yard-generator', 'generator', 7]]);
  assert.deepEqual(emitters[0].position, { x: -16, y: 0, z: -11 });
});

test('the briefing gets a floor plan per floor for a room-graph map, and none for a legacy map', () => {
  const mission = loadMission('nightingale');
  const plan = missionPlan(mission, maps)!;
  assert.deepEqual(plan.floors, [{ floor: 0, label: 'Ground floor' }, { floor: -1, label: 'Basement' }]);
  const ground = plan.svg(0);
  const basement = plan.svg(-1);
  assert.match(ground, /^<svg [^>]*aria-label="Nightingale · Ground floor"/);
  assert.match(basement, /aria-label="Nightingale · Basement"/);
  const count = (svg: string, colour: string): number => svg.split(`"${colour}"`).length - 1;
  assert.equal(count(ground, planColors.insertion), 2);
  assert.equal(count(ground, planColors.extraction), 1);
  assert.equal(count(basement, planColors.insertion) + count(basement, planColors.extraction), 0);
  // Two staircases on each floor (a line and a landing dot apiece); the basement is the smaller plan.
  assert.equal(count(ground, planColors['stairs-down']), 4);
  assert.equal(count(basement, planColors['stairs-up']), 4);
  assert.ok(basement.length < ground.length / 3);
  // No hostage, guard or intel markers: just the plan.
  assert.ok(!ground.includes('hostage') && !basement.includes('hostage'));

  assert.equal(missionPlan(loadMission('graybox-dev'), maps), null);
  assert.equal(missionPlan(loadMission('proxy'), maps), null);
});

// Task 006 on 004's multi-floor map: the Alarm response must work across floors.
const response = config.ai.compoundResponse;
const dist3 = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function raiseAlarm(g: Game, position: Vec3): void {
  g.events.emit('callin-started', { entity: 'gate-guard' });
  g.events.emit('callin-completed', { entity: 'gate-guard', position });
  assert.equal(g.missionRunner!.alertLevel, 'alarm');
}

test('Nightingale Alarm: holders go down to the basement hostage and spread out; the nearest hunt', () => {
  const mission = loadMission('nightingale');
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0;   // orders only: nobody spots the player
  const g = makeHeadlessGame({ config: cfg, mission, insertionId: 'service' });
  g.debug.toggleGod();
  const hostage = g.civilians.list.find(c => c.role === 'hostage')!;
  assert.ok(hostage.position.y < -3, 'the hostage is in the basement');
  raiseAlarm(g, anchor('yard-post'));
  const hunters = g.enemies.list.filter(e => e.compoundOrder?.kind === 'hunt');
  const holders = g.enemies.list.filter(e => e.compoundOrder?.kind === 'hold');
  assert.equal(hunters.length, response.alarmResponders);
  assert.equal(hunters.length + holders.length, g.enemies.list.length);
  for (const e of holders) assert.ok(Math.abs(e.compoundOrder!.position.y - hostage.position.y) < 0.5, `${e.id} holds on the hostage's floor`);
  run(g, 25);   // before reinforcements, long enough to walk down the stairs
  const arrived = holders.filter(e => e.state === 'search' && e.followingOrder);
  assert.ok(arrived.length >= holders.length - 1, `holders arrived (${arrived.map(e => e.id)})`);
  for (const e of arrived) assert.ok(Math.abs(e.position.y - hostage.position.y) < 0.5, `${e.id} went down a floor`);
  const standing = g.enemies.list.filter(e => e.state === 'search');
  for (const [i, a] of standing.entries()) {
    for (const b of standing.slice(i + 1)) assert.ok(dist3(a.position, b.position) >= response.searchSpacing * 0.6, `${a.id} and ${b.id} are not stacked`);
  }
});

test('Nightingale reinforcements: warned by radio, spawned outside the front gate, and they walk in through a firefight', () => {
  const mission = loadMission('nightingale');
  const g = makeHeadlessGame({ mission, insertionId: 'front' });
  g.debug.toggleGod();
  const said: Array<{ line: string; t: number }> = [];
  g.events.on('handler-radio', ({ line }) => said.push({ line, t: g.time }));
  const spawned: Array<{ enemy: EnemyRecord; t: number; at: Vec3 }> = [];
  g.events.on('enemy-spawned', ({ enemy }) => spawned.push({ enemy, t: g.time, at: { ...enemy.position } }));
  // Stand in the yard in plain view so the guards keep shooting (steady gunfire all round).
  g.player.respawn({ ...anchor('yard-post'), x: anchor('yard-post').x + 4, yaw: 0 });
  raiseAlarm(g, { ...g.player.pos });
  run(g, 32);
  assert.equal(spawned.length, 2);
  const warning = said.find(({ line }) => line === mission.handlerRadio!.reinforcements!['front-approach']);
  assert.ok(warning, 'the handler named the front gate');
  assert.ok(spawned[0].t - warning.t >= config.stealth.reinforcementWarningLeadSeconds - 0.05, 'warned ahead of them');
  for (const { at } of spawned) assert.ok(at.z > 22 && at.y === 0, 'outside the front gate');
  const shots: string[] = [];
  g.events.on('enemy-shot', ({ enemyId }) => shots.push(enemyId));
  run(g, 25);
  assert.ok(shots.length > 10, 'a firefight is going on');
  assert.ok(spawned.some(({ enemy }) => enemy.position.z < 20), 'a reinforcement walked into the compound under fire');
});
