// Guards and the hostage in a building with floors: stairs, doors on other floors, and what can
// be seen and heard between levels. Checkpoint B of the MapGraph builder (task 004).
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../../src/config/index.ts';
import { nightingale } from '../../src/config/maps/nightingale.ts';
import { loadMission } from '../../src/mission/loadMission.ts';
import { hearersOf } from '../../src/sound/soundModel.ts';
import type { Game, GameOptions } from '../../src/game/createGame.ts';
import type { EventMap, StairInfo, Vec3, XZ } from '../../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, run, step, type ScriptedInput } from '../helpers/headlessGame.ts';

const guardDef = config.enemies.guard;
const far: Vec3 = { x: 30, y: 0, z: 30 };            // somewhere no guard can see
const anchor = (id: string): Vec3 => {
  const entry = nightingale.anchors.find(entry => entry.id === id);
  assert.ok(entry, id);
  return entry.position;
};
const onFlight = (flight: StairInfo, p: Vec3): number | null => {
  const across = flight.axis === 'x' ? 'z' : 'x';
  const d = (p[flight.axis] - flight.lower[flight.axis]) * flight.up;
  return Math.abs(p[across] - flight.centre) <= flight.width / 2 && d > 0.5 && d < flight.run - 0.5 ? d : null;
};

function quietGame(options: GameOptions = {}) {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ mapId: 'nightingale', input, ...options });
  g.debug.clearEnemies();
  g.player.respawn(far);
  return { g, input };
}

// Horizontal speed of a walker while it is moving on the middle of a flight (metres per second),
// or null if it never was. Ticks spent standing still (waiting behind the player) don't count, so
// this is the pace on the steps: a walker stalling on risers would show up as a slow one.
// Call `sample()` every tick.
function flightSpeed(g: Game, flight: StairInfo, position: () => Vec3) {
  let previous: number | null = null;
  let distance = 0;
  let ticks = 0;
  return {
    sample() {
      const d = onFlight(flight, position());
      if (d !== null && previous !== null && Math.abs(d - previous) > 1e-6) {
        distance += Math.abs(d - previous);
        ticks += 1;
      }
      previous = d;
    },
    speed: () => (ticks ? distance / (ticks * g.dt) : null),
  };
}

test('a guard on the ground floor hears a gunshot in the basement and comes down the stairs', () => {
  const { g } = quietGame();
  const guard = g.enemies.spawn({ id: 'hall', position: anchor('hall-post'), yaw: 0 });
  const shot = { x: 2, y: -3.2 + 1.5, z: -12 };   // muzzle height in the holding room, right under him
  const ended: EventMap['investigation-ended'][] = [];
  g.events.on('investigation-ended', event => ended.push(event));
  g.events.emit('sound', { position: shot, loudness: config.audio.loudness.gunshot, type: 'gunshot', source: 'test' });
  assert.equal(guard.state, 'alert');

  // Standing on the spot, one floor up, is not being there: he sets off instead of searching.
  run(g, 1.5);
  assert.equal(guard.state, 'investigate');

  const flights = ['west-stairs', 'east-stairs'].map(id => {
    const stair = g.world.stairs.find(stair => stair.id === id);
    assert.ok(stair, id);
    return stair;
  });
  const speeds = flights.map(flight => flightSpeed(g, flight, () => guard.position));
  let ticks = 0;
  while (guard.state !== 'search' && ticks < 60 * 40) {
    step(g);
    ticks += 1;
    for (const meter of speeds) meter.sample();
  }
  assert.equal(guard.state, 'search', 'he reached the sound');
  assert.equal(guard.position.y, -3.2);
  assert.ok(Math.hypot(guard.position.x - shot.x, guard.position.z - shot.z) <= guardDef.hearing.arriveRadius + 1e-6);
  assert.ok(ticks * g.dt < 20, `took ${(ticks * g.dt).toFixed(1)} s`);
  // He opened the doors on his way, on both floors.
  const opened = g.doors.list.filter(door => door.open).map(door => door.id);
  assert.ok(opened.length >= 2 && opened.some(id => id.startsWith('holding-')), opened.join());
  // Stair pace: the investigating speed, not stalled on the risers.
  const speed = speeds.map(meter => meter.speed()).find((value): value is number => value !== null);
  assert.ok(speed !== undefined && speed >= guardDef.moveSpeed * 0.9, `guard crossed the flight at ${speed?.toFixed(2)} m/s`);
  if (process.env.STAIR_REPORT) console.log(`guard investigating: ${speed.toFixed(2)} m/s on the flight (walks ${guardDef.moveSpeed})`);
  run(g, guardDef.hearing.lookSeconds + 1);
  assert.deepEqual(ended.map(event => [event.entity, event.foundCause, event.position?.y]), [['hall', false, shot.y]]);
});

test('hearing is plain 3D distance: a floor neither blocks nor shortens it', () => {
  const listeners = [
    { id: 'above', position: { x: 2, y: 0, z: -12 } },
    { id: 'yard', position: { x: 2, y: 0, z: 5.6 } },
  ];
  const sound = (loudness: number) => ({ position: { x: 2, y: -3.2, z: -12 }, loudness });
  assert.deepEqual(hearersOf(sound(3.3), listeners).map(entry => entry.listenerId), ['above']);
  assert.deepEqual(hearersOf(sound(3.1), listeners), []);
  // 17.6 m away on the plan is inside an 17.8 m radius; 3.2 m of height puts it outside.
  assert.deepEqual(hearersOf(sound(17.8), listeners).map(entry => entry.listenerId), ['above']);
  assert.deepEqual(hearersOf(sound(18), listeners).map(entry => entry.listenerId), ['above', 'yard']);

  // In the game: the unsuppressed shot from the basement reaches the hall guard and the yard post,
  // and (task 006: gunshots carry beyond sight, about 60 m) the gate post as well.
  const { g } = quietGame();
  const hall = g.enemies.spawn({ id: 'hall', position: anchor('hall-post') });
  const yard = g.enemies.spawn({ id: 'yard', position: anchor('yard-post') });
  const gate = g.enemies.spawn({ id: 'gate', position: anchor('gate-post') });
  g.events.emit('sound', { position: { x: 2, y: -1.7, z: -12 }, loudness: config.audio.loudness.gunshot, type: 'gunshot', source: 'test' });
  assert.deepEqual([hall.state, yard.state, gate.state], ['alert', 'alert', 'alert']);
});

test('floors block sight; the stairwell opens it', () => {
  const { g } = quietGame();
  // A guard in the hall, the player in the holding room in front of him, one floor down.
  const above = g.enemies.spawn({ id: 'above', position: { x: 2, y: 0, z: -10 }, yaw: 0 });
  g.player.respawn({ x: 2, y: -3.2, z: -13 });
  run(g, 1);
  assert.equal(above.playerVisible, false);
  assert.equal(above.state, 'idle');
  // The same pair on one floor: seen at once (the control for the case above).
  g.player.respawn({ x: 2, y: 0, z: -13 });
  step(g);
  assert.equal(above.playerVisible, true);
  g.enemies.clear();

  // A guard at the west railing looking into the shaft sees a player coming up the stairs...
  const rail = g.enemies.spawn({ id: 'rail', position: { x: -2.9, y: 0, z: -12.2 }, yaw: Math.PI / 2 });
  g.player.respawn({ x: -4, y: -1.4, z: -12.2 });
  step(g);
  assert.ok(g.player.pos.y < -1 && g.player.pos.y > -1.6);
  assert.equal(rail.playerVisible, true);
  // ...but not one still under the floor at the foot of the flight.
  g.player.respawn({ x: -4, y: -3.2, z: -8.7 });
  run(g, 0.2);
  assert.equal(rail.playerVisible, false);
});

test('a guard patrols between floors by the stairs, and waits at each end', () => {
  const mission = loadMission('nightingale');
  const { g } = quietGame();
  const spawn = mission.enemySpawns.find(entry => entry.id === 'stair-patrol');
  assert.ok(spawn && spawn.patrolRoute);
  const guard = g.enemies.spawn(spawn);
  const [top] = spawn.patrolRoute;
  const west = g.world.stairs.find(stair => stair.id === 'west-stairs');
  assert.ok(west);
  const meter = flightSpeed(g, west, () => guard.position);
  const stops: string[] = [];
  for (let i = 0; i < 60 * 90; i++) {
    step(g);
    meter.sample();
    if (guard.patrolWait === null) continue;
    assert.ok(guard.route);
    const at = guard.route[guard.routeIndex];
    const label = at.y === top.y ? 'top' : 'foot';
    if (stops.at(-1) !== label) {
      stops.push(label);
      assert.ok(Math.hypot(guard.position.x - at.x, guard.position.z - at.z) <= guardDef.patrol.arriveRadius + 1e-6);
      // At the foot he may stop with a boot on the first step: within a riser of the floor.
      assert.ok(Math.abs(guard.position.y - at.y) <= west.riser + 1e-9, `waiting at the ${label} on the wrong floor`);
    }
  }
  assert.equal(guard.state, 'patrol');
  assert.ok(stops.length >= 4, `stops: ${stops.join(' ')}`);
  assert.deepEqual(stops.slice(0, 4), ['top', 'foot', 'top', 'foot']);
  const patrolSpeed = meter.speed();
  assert.ok(patrolSpeed !== null && patrolSpeed >= guardDef.patrol.speed * 0.9, `patrolled the flight at ${patrolSpeed?.toFixed(2)} m/s`);
  if (process.env.STAIR_REPORT) console.log(`guard patrolling: ${patrolSpeed.toFixed(2)} m/s on the flight (walks ${guardDef.patrol.speed})`);
  // The stairwell doors stayed shut: the route never needed them.
  assert.ok(g.doors.list.every(door => !door.open));
});

test('a door on another floor is not in a guard\'s way', () => {
  const { g } = quietGame();
  // In the holding room, hard against the wall under the ground-floor hall door (x = −2, z = −11).
  const guard = g.enemies.spawn({
    id: 'under', position: { x: -1.5, y: -3.2, z: -11.3 },
    patrolRoute: [{ x: -1.5, y: -3.2, z: -11.3, wait: 0.2 }, { x: -1.5, y: -3.2, z: -13.5, wait: 0.2 }],
  });
  run(g, 12);
  assert.equal(g.doors.byId('main-hall-west')?.open, false);
  assert.equal(g.doors.byId('holding-west')?.open, false);
  assert.equal(guard.position.y, -3.2);
  assert.ok(guard.routeIndex === 0 || guard.routeIndex === 1);
  assert.equal(guard.repaths, 0);
});

test('navigation routes round an open door leaf lying across a walkway', () => {
  const { g } = quietGame();
  // The west entry opens into the stairwell's west walkway and its leaf spans it, south of the door.
  const door = g.doors.byId('main-west-entry');
  assert.ok(door);
  const north = { x: -5.3, y: 0, z: -14.2 };
  const south = { x: -5.3, y: 0, z: -11 };
  assert.equal(g.nav.walkable(north, south), true);
  g.doors.open(door, { from: { x: -8, z: -13 } });
  run(g, 2);
  assert.equal(door.angle, g.doors.maxAngle);
  assert.equal(g.nav.walkable(north, south), false);
  const round = g.nav.findPath(north, south, { snap: 0.3 });
  assert.ok(round && round.length > 3, 'the way round the stairwell');
  // The doorway itself stays a way through, and the stairhead side is clear.
  assert.ok(g.nav.findPath({ x: -8, y: 0, z: -13 }, north, { snap: 0.3 }));
  g.doors.close(door);
  run(g, 2);
  assert.equal(g.nav.walkable(north, south), true);
});

// Walk the player through a list of points; `doors` maps a point index to a door id opened on
// arriving there (the player then waits for the swing).
function lead(g: Game, input: ScriptedInput, points: readonly XZ[], doors: Record<number, string> = {}, each: () => void = () => {}) {
  points.forEach((target, index) => {
    let ticks = 0;
    input.hold('move-forward');
    while (Math.hypot(target.x - g.player.pos.x, target.z - g.player.pos.z) > 0.15) {
      g.player.yaw = Math.atan2(-(target.x - g.player.pos.x), -(target.z - g.player.pos.z));
      step(g);
      each();
      ticks += 1;
      assert.ok(ticks < 60 * 15, `player stuck before point ${index} at ${JSON.stringify(g.player.pos)}`);
    }
    input.release('move-forward');
    if (doors[index]) {
      const door = g.doors.byId(doors[index]);
      assert.ok(door);
      g.doors.open(door, { from: g.player.pos });
      for (let i = 0; i < 90; i++) { step(g); each(); }
    }
  });
}

function rescue() {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ mission: loadMission('nightingale'), input, insertionId: 'service' });
  g.debug.clearEnemies();
  const hostage = g.civilians.list.find(c => c.role === 'hostage');
  assert.ok(hostage);
  assert.deepEqual(hostage.position, anchor('holding-position'));
  g.player.respawn({ x: 2.8, y: -3.2, z: -10, yaw: -Math.PI / 2 });
  assert.equal(g.civilians.recruitTarget(g.player), hostage);
  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  return { g, input, hostage };
}

const routes: Record<string, { flight: string; points: XZ[]; doors: Record<number, string>; yard: string }> = {
  west: {
    flight: 'west-stairs',
    points: [
      { x: -1, z: -10 }, { x: -2.8, z: -10 }, { x: -2.8, z: -8.7 }, { x: -4, z: -8.7 },
      { x: -4, z: -15.3 }, { x: -5.3, z: -15.2 }, { x: -5.3, z: -13.6 }, { x: -9, z: -13.6 },
    ],
    doors: { 0: 'holding-west', 6: 'main-west-entry' },
    yard: 'yard-northwest',
  },
  east: {
    flight: 'east-stairs',
    points: [{ x: 3, z: -13 }, { x: 5, z: -15.2 }, { x: 7, z: -15.2 }, { x: 7, z: -8.9 }, { x: 7, z: -5.5 }],
    doors: { 1: 'holding-east', 3: 'main-east-entry' },
    yard: 'yard-center',
  },
};

for (const [name, route] of Object.entries(routes)) {
  test(`the hostage follows the player up the ${name} stairs and out to the yard`, () => {
    const { g, input, hostage } = rescue();
    const flight = g.world.stairs.find(stair => stair.id === route.flight);
    assert.ok(flight);
    const meter = flightSpeed(g, flight, () => hostage.position);
    let behind = 0;
    lead(g, input, route.points, route.doors, () => {
      meter.sample();
      behind = Math.max(behind, Math.hypot(hostage.position.x - g.player.pos.x, hostage.position.y - g.player.pos.y, hostage.position.z - g.player.pos.z));
    });
    for (let i = 0; i < 60 * 6; i++) { step(g); meter.sample(); }

    assert.equal(g.player.pos.y, 0);
    assert.equal(hostage.alive, true);
    assert.equal(hostage.position.y, 0, 'the hostage made it up');
    const gap = Math.hypot(hostage.position.x - g.player.pos.x, hostage.position.z - g.player.pos.z);
    assert.ok(gap <= config.ai.hostageEscort.followDistance + 0.3, `ended ${gap.toFixed(2)} m behind`);
    const yardRoom = nightingale.rooms.find(room => room.id === route.yard);
    assert.ok(yardRoom);
    const yard = yardRoom.footprint;
    assert.ok(hostage.position.x >= yard.minX && hostage.position.x <= yard.maxX
      && hostage.position.z >= yard.minZ && hostage.position.z <= yard.maxZ, 'the hostage is out in the yard');
    assert.ok(behind < 8, `fell ${behind.toFixed(1)} m behind`);
    // It used this flight, at the player's walking pace or better (it hurries when it lags).
    const hostageSpeed = meter.speed();
    assert.ok(hostageSpeed !== null, 'the hostage climbed this flight');
    assert.ok(hostageSpeed >= config.feel.move.walkSpeed * 0.9, `hostage climbed at ${hostageSpeed.toFixed(2)} m/s`);
    if (process.env.STAIR_REPORT) console.log(`hostage, ${name} stairs: ${hostageSpeed.toFixed(2)} m/s on the flight (player walks ${config.feel.move.walkSpeed})`);
    assert.equal(g.missionRunner?.phase, 'extraction');
  });
}

test('the Nightingale mission starts with guards on both floors, standing on their floors', () => {
  const g = makeHeadlessGame({ mission: loadMission('nightingale'), insertionId: 'front' });
  assert.equal(g.enemies.list.length, 9);
  const byId = (id: string) => {
    const enemy = g.enemies.list.find(enemy => enemy.id === id);
    assert.ok(enemy, id);
    return enemy;
  };
  assert.equal(byId('holding-guard').position.y, -3.2);
  assert.equal(byId('hall-guard').position.y, 0);
  let patrolLowest = 0;
  for (let i = 0; i < 60 * 30; i++) {
    step(g);
    patrolLowest = Math.min(patrolLowest, byId('stair-patrol').position.y);
  }
  assert.equal(g.state, 'playing');
  assert.ok(g.enemies.list.every(enemy => enemy.alive && enemy.repaths === 0));
  assert.deepEqual(g.enemies.list.filter(enemy => enemy.id !== 'stair-patrol').map(enemy => enemy.position.y),
    [0, 0, 0, 0, 0, 0, 0, -3.2]);
  // The stair patrol has been down to the basement within its first half minute.
  assert.ok(patrolLowest <= -3, `stair patrol got down to ${patrolLowest}`);
});
