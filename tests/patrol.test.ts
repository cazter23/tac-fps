// Patrol routes: a guard with a looped route walks it in order, stands at waypoints, gives way
// to noise and then goes back to the route. Rules only; speeds and waits come from config.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/index.ts';
import { angleDiff } from '../src/enemies/ai/perception.ts';
import { fitsAt } from '../src/world/collision.ts';
import type { GameConfig } from '../src/game/createGame.ts';
import type { BuildingDef, EnemyRecord, PatrolWaypoint, WallDef, XZ } from '../src/types/index.ts';
import { makeHeadlessGame, createScriptedInput, run, step, testMap } from './helpers/headlessGame.ts';

const dist2d = (a: XZ, b: XZ): number => Math.hypot(a.x - b.x, a.z - b.z);

interface SetupOptions {
  walls?: WallDef[];
  buildings?: BuildingDef[];
  route: PatrolWaypoint[];
  tweak?: (cfg: GameConfig) => void;
}

// Blind guards (0.5 m vision) so only hearing can interrupt them; the player stays out of the way.
function setup({ walls = [], buildings = [], route, tweak }: SetupOptions) {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0.5;
  tweak?.(cfg);
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, input, map: testMap({ walls, buildings }) });
  const e = g.enemies.spawn({ archetype: 'guard', position: route[0], patrolRoute: route });
  return { g, input, e, cfg, patrol: cfg.enemies.guard.patrol };
}

const SQUARE: PatrolWaypoint[] = [
  { x: -6, y: 0, z: -10, wait: 0.5 },
  { x: 6, y: 0, z: -10, wait: 0.5 },
  { x: 6, y: 0, z: -18, wait: 0.5 },
  { x: -6, y: 0, z: -18, wait: 0.5 },
];

test('a guard with a route starts in patrol; one without stands idle', () => {
  const { g, e } = setup({ route: SQUARE });
  assert.equal(e.state, 'patrol');
  const plain = g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -3 } });
  assert.equal(plain.state, 'idle');
  run(g, 5);
  assert.deepEqual({ x: plain.position.x, z: plain.position.z }, { x: 0, z: -3 }, 'no route: does not wander');
});

test('walks the waypoints in order and loops back to the first', () => {
  const { g, e } = setup({ route: SQUARE });
  const visited: number[] = [];
  let last = -1;
  for (let i = 0; i < 60 * 70; i++) {
    step(g, 1);
    if (e.patrolWait !== null && e.routeIndex !== last) {
      last = e.routeIndex;
      visited.push(e.routeIndex);
      assert.ok(dist2d(e.position, SQUARE[e.routeIndex]) <= 0.5, 'waiting at the waypoint');
    }
    if (visited.length >= 6) break;
  }
  assert.deepEqual(visited.slice(0, 6), [0, 1, 2, 3, 0, 1]);
});

test('stands at a waypoint for its wait, then moves on; the waypoint yaw is faced meanwhile', () => {
  const route: PatrolWaypoint[] = [
    { x: 0, y: 0, z: -10, wait: 3, yaw: Math.PI / 2 },
    { x: 8, y: 0, z: -10, wait: 0 },
  ];
  const { g, e } = setup({ route });
  run(g, 0.2);
  assert.notEqual(e.patrolWait, null, 'arrived straight away (it spawned there) and is waiting');
  run(g, 2.5);
  assert.ok(dist2d(e.position, route[0]) < 0.01, 'still standing there after 2.7 s');
  assert.ok(Math.abs(angleDiff(e.yaw, Math.PI / 2)) < 0.05, 'facing the waypoint yaw');
  run(g, 0.8);
  assert.equal(e.routeIndex, 1, 'wait over: heading for the next waypoint');
  run(g, 2);
  assert.ok(e.position.x > 1, 'walking east');
});

test('walks at patrol speed, not faster', () => {
  const route: PatrolWaypoint[] = [{ x: 0, y: 0, z: -10, wait: 0 }, { x: 0, y: 0, z: -25, wait: 0 }];
  const { g, e, patrol } = setup({ route });
  run(g, 1);                                   // turn to face north
  const z0 = e.position.z;
  run(g, 4);
  const speed = (z0 - e.position.z) / 4;
  assert.ok(speed > patrol.speed * 0.85 && speed <= patrol.speed + 1e-6, `${speed.toFixed(2)} m/s`);
});

test('a noise stops the patrol; after investigating and searching it resumes the route', () => {
  const { g, e } = setup({ route: SQUARE });
  run(g, 1);                                   // waiting at waypoint 0 (0.5 s), now heading to 1
  const heading = e.routeIndex;
  g.events.emit('sound', { position: { x: 0, y: 1, z: -14 }, loudness: 18, type: 'gunshot', source: 'player' });
  assert.equal(e.state, 'alert');
  run(g, 2);
  assert.ok(['investigate', 'search'].includes(e.state), `was ${e.state}`);
  for (let i = 0; i < 60 * 40 && (e as EnemyRecord).state !== 'patrol'; i++) step(g, 1);
  assert.equal(e.state, 'patrol', 'back on the route, not standing idle');
  assert.equal(e.routeIndex, heading, 'resumed the waypoint it had been heading to');
  const before = { ...e.position };
  run(g, 3);
  assert.ok(dist2d(before, e.position) > 1.5, 'walking again');
});

test('a waypoint it cannot reach is skipped instead of walked into forever', () => {
  const route: PatrolWaypoint[] = [
    { x: 0, y: 0, z: -10, wait: 0 },
    { x: 0, y: 0, z: -20, wait: 0 },     // behind the wall
    { x: 8, y: 0, z: -10, wait: 0 },
  ];
  const sealedRoom: BuildingDef = { id: 'vault', x: 0, z: -20, width: 6, depth: 6, height: 3, wall: 0.2, roof: true };   // no doorway
  const { g, e } = setup({ route, buildings: [sealedRoom] });
  run(g, 1);
  assert.equal(e.routeIndex, 2, 'no way into the room: skipped waypoint 1 and went for 2');
  run(g, 5);
  assert.ok(e.position.x > 1, 'walking toward waypoint 2');
});

test('a mission places its spawns with their routes, and restarting puts them back', () => {
  const mission = config.missions['graybox-dev'];
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config, input, mission });
  assert.equal(g.enemies.list.length, mission.enemySpawns.length);
  const patrollers = g.enemies.list.filter((e) => e.route);
  assert.equal(patrollers.length, mission.enemySpawns.filter((s) => s.patrolRoute).length);
  assert.ok(patrollers.length >= 2);
  assert.ok(patrollers.every((e) => e.state === 'patrol'));
  g.enemies.list[0].takeDamage(1000);
  g.restart();
  assert.equal(g.enemies.list.length, mission.enemySpawns.length);
  assert.ok(g.enemies.list.every((e) => e.alive));
});

test('every patrol leg in the dev mission is a clear walk in the gray box (no wall or prop in the way)', () => {
  const mission = config.missions['graybox-dev'];
  const g = makeHeadlessGame({ config, mission });
  const body = config.enemies.guard.body;
  // Doors don't count: guards open them. Walls and props must not be in the way.
  const solid = { boxes: g.world.boxes.filter((b) => b.kind !== 'door') };
  for (const s of mission.enemySpawns) {
    if (!s.patrolRoute) continue;
    const r = s.patrolRoute;
    for (let i = 0; i < r.length; i++) {
      const a = r[i];
      const b = r[(i + 1) % r.length];
      const n = Math.ceil(dist2d(a, b) / 0.1);
      for (let k = 0; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n;
        const z = a.z + ((b.z - a.z) * k) / n;
        assert.ok(fitsAt(solid, x, 0.3, z, body.radius, body.height - 0.3), `${s.id}: blocked near (${x.toFixed(1)}, ${z.toFixed(1)})`);
      }
    }
  }
});
