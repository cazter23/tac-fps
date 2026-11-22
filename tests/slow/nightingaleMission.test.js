// Nightingale as a mission (task 004, Checkpoint C): deployable, playable start to finish from
// both insertions and by both staircases, with its Alarm reinforcements, floor-aware audio
// listener and briefing floor plan.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../../src/config/index.js';
import { deploymentBlock, maps } from '../../src/config/maps/index.js';
import { nightingale } from '../../src/config/nightingale.js';
import { selectAmbience } from '../../src/audio/ambience.js';
import { missionPlan } from '../../src/mapgraph/missionPlan.js';
import { planColors } from '../../src/mapgraph/renderPlanSvg.js';
import { loadMission } from '../../src/mission/loadMission.js';
import { scoreRun } from '../../src/progression/scoring.js';
import { buildWorld, floorAt } from '../../src/world/blocks.js';
import { createScriptedInput, makeHeadlessGame, run, step } from '../helpers/headlessGame.js';

const anchor = id => nightingale.anchors.find(entry => entry.id === id).position;

// Play the mission the way a player would, by keys: walk the navigation route to `target`,
// pressing the interact key at any shut door (or a cowering hostage) ahead. `each` runs every tick.
function travel(g, input, target, each = () => {}) {
  const near = point => Math.hypot(point.x - g.player.pos.x, point.z - g.player.pos.z);
  let ticks = 0;
  let route = null;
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

function flightsUsed(g, position) {
  const used = new Set();
  return {
    used,
    sample() {
      const at = g.nav.locate(position());
      if (at.flight !== undefined) used.add(g.world.stairs[at.flight].id);
    },
  };
}

const plays = [
  { insertion: 'front', down: 'west', up: 'east' },
  { insertion: 'service', down: 'east', up: 'west' },
];
const stairEnds = {
  west: { top: anchor('west-stair-top'), foot: anchor('west-stair-foot') },
  east: { top: { x: 7, y: 0, z: -8.9 }, foot: { x: 7, y: -3.2, z: -15.1 } },
};

for (const { insertion, down, up } of plays) {
  test(`Nightingale plays start to finish: in by the ${insertion} entrance, down the ${down} stairs, up the ${up}`, () => {
    const mission = loadMission('nightingale');
    assert.equal(deploymentBlock(mission), null);
    const input = createScriptedInput();
    const g = makeHeadlessGame({ mission, input, insertionId: insertion, loadout: config.loadout?.starterLoadout });
    g.debug.clearEnemies();   // the route is the subject here; guards have their own tests
    const ended = [];
    g.events.on('mission-ended', event => ended.push(event));
    assert.deepEqual({ ...g.player.pos }, mission.insertionPoints.find(point => point.id === insertion).position);
    assert.deepEqual(g.missionRunner.objectives.map(objective => [objective.id, objective.state]),
      [['rescue-target', 'active'], ['extract', 'active']]);

    const hostage = g.civilians.list.find(c => c.role === 'hostage');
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
    assert.equal(g.missionRunner.phase, 'extraction');

    travel(g, input, stairEnds[up].foot, each);
    travel(g, input, stairEnds[up].top, each);
    travel(g, input, mission.extractionPoint.position, each);
    for (let i = 0; i < 60 * 15 && !g.missionRunner.outcome; i++) { step(g); each(); }

    assert.equal(g.missionRunner.outcome, 'success');
    assert.deepEqual(ended, [{ outcome: 'success' }]);
    assert.ok(g.missionRunner.objectives.every(objective => objective.state === 'complete'));
    assert.ok(mine.used.has(`${up}-stairs`), 'the player came up the other staircase');
    assert.ok(theirs.used.has(`${up}-stairs`), 'the hostage climbed it too');
    assert.equal(hostage.alive, true);
    assert.equal(hostage.position.y, 0);
    const result = scoreRun(g.missionRunner.stats);
    assert.equal(result.missionId, 'nightingale');
    assert.equal(result.outcome, 'success');
  });
}

test('Alarm brings two reinforcements in by the front gate, once', () => {
  const mission = loadMission('nightingale');
  assert.deepEqual(Object.keys(mission.reinforcementSpawns), ['front-approach']);
  const front = anchor('front-approach');
  assert.deepEqual(mission.reinforcementSpawns['front-approach'].map(spawn => spawn.position),
    [front, { ...front, x: front.x + 2 }]);
  const g = makeHeadlessGame({ mission, insertionId: 'service' });
  g.debug.toggleGod();
  const spawned = [];
  const arrivedAt = [];
  g.events.on('enemy-spawned', ({ enemy }) => { spawned.push(enemy); arrivedAt.push({ ...enemy.position }); });
  g.events.emit('callin-started', { entity: 'gate-guard' });
  g.events.emit('callin-completed', { entity: 'gate-guard', position: { ...g.player.pos } });
  assert.equal(g.missionRunner.alertLevel, 'alarm');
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
  const plan = missionPlan(mission, maps);
  assert.deepEqual(plan.floors, [{ floor: 0, label: 'Ground floor' }, { floor: -1, label: 'Basement' }]);
  const ground = plan.svg(0);
  const basement = plan.svg(-1);
  assert.match(ground, /^<svg [^>]*aria-label="Nightingale · Ground floor"/);
  assert.match(basement, /aria-label="Nightingale · Basement"/);
  const count = (svg, colour) => svg.split(`"${colour}"`).length - 1;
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
