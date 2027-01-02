// Regression tests for Wave 1 Track 1C: cross-floor hostage waypoints, consistent
// 'civilian-scared' events, and overlapping door cells in the nav grid.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { createHostageEscort } from '../src/enemies/hostageEscort.ts';
import type { EventMap, NavGrid, NavPoint } from '../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, run, testMap } from './helpers/headlessGame.ts';

test('hostage escort ignores same-XZ waypoints on another floor but pops same-floor ones', () => {
  const g = makeHeadlessGame({ config, input: createScriptedInput(), map: testMap() });
  const path = [
    { x: 0.08, y: 5, z: 0 },     // directly above, on another floor, within waypointRadius in XZ
    { x: 0, y: 0, z: 0.08 },     // same floor, also within waypointRadius
    { x: 0, y: 0, z: 5 },
  ];
  const nav = {
    walkable: () => false,
    findPath: () => path,
    groundBelow: (p: NavPoint) => (p.y === 5 ? 5 : 0),
  } as unknown as NavGrid;
  const escort = createHostageEscort({
    world: g.world,
    nav,
    doors: g.doors,
    events: g.events,
    audio: config.audio,
    tuning: config.ai.hostageEscort,
  });
  const hostage = g.civilians.spawn({ id: 'hostage-1', role: 'hostage', position: { x: 0, y: 0, z: 0 } });
  escort.recruit(hostage);
  g.player.pos.x = 0;
  g.player.pos.y = 0;
  g.player.pos.z = 10;
  g.player.onGround = true;
  g.player.vault = null;
  g.player.crouched = false;
  g.player.speed = 0;
  escort.update(hostage, g.player, false, 0.5);
  assert.ok(hostage.position.x > 0, 'heads toward the other-floor waypoint without popping it');
  assert.ok(Math.abs(hostage.position.z) < 1e-9, 'did not skip ahead to the same-floor waypoint');

  // Same-floor waypoint within waypointRadius is popped, so the escort moves toward the next one.
  const sameFloor = makeHeadlessGame({ config, input: createScriptedInput(), map: testMap() });
  const samePath = [
    { x: 0, y: 0, z: 0.08 },
    { x: 0, y: 0, z: 5 },
  ];
  const sameEscort = createHostageEscort({
    world: sameFloor.world,
    nav: { walkable: () => false, findPath: () => samePath, groundBelow: () => 0 } as unknown as NavGrid,
    doors: sameFloor.doors,
    events: sameFloor.events,
    audio: config.audio,
    tuning: config.ai.hostageEscort,
  });
  const sameHostage = sameFloor.civilians.spawn({ id: 'hostage-2', role: 'hostage', position: { x: 0, y: 0, z: 0 } });
  sameEscort.recruit(sameHostage);
  sameFloor.player.pos.x = 0;
  sameFloor.player.pos.y = 0;
  sameFloor.player.pos.z = 10;
  sameFloor.player.onGround = true;
  sameFloor.player.vault = null;
  sameFloor.player.crouched = false;
  sameFloor.player.speed = 0;
  sameEscort.update(sameHostage, sameFloor.player, false, 0.5);
  assert.ok(sameHostage.position.z > 0.1, 'popped the same-floor waypoint and moved on to the next');
  assert.ok(Math.abs(sameHostage.position.x) < 1e-9);
});

test('civilian sight-scare and non-lethal hit-scare emit civilian-scared once each', () => {
  // Sight scare.
  const sight = makeHeadlessGame({ config, input: createScriptedInput(), map: testMap() });
  const sightEvents: EventMap['civilian-scared'][] = [];
  sight.events.on('civilian-scared', (e) => sightEvents.push(e));
  const seen = sight.civilians.spawn({ id: 'seen', position: { x: 3, z: -4 }, yaw: Math.PI });
  run(sight, 0.5);
  assert.equal(seen.state, 'cower');
  assert.equal(sightEvents.length, 1);
  assert.equal(sightEvents[0].civilian, seen);
  assert.equal(sightEvents[0].cause, 'sight');
  run(sight, 0.5);
  assert.equal(sightEvents.length, 1, 'already cowering: no duplicate sight event');

  // Non-lethal hit scare via the manager's damage path.
  const hit = makeHeadlessGame({ config, input: createScriptedInput(), map: testMap() });
  const hitEvents: EventMap['civilian-scared'][] = [];
  hit.events.on('civilian-scared', (e) => hitEvents.push(e));
  const target = hit.civilians.spawn({ id: 'target', position: { x: 0, z: -8 } });
  hit.civilians.damage(target, 1, undefined, { x: 0, y: 1, z: 0 });
  assert.equal(target.alive, true);
  assert.equal(target.state, 'cower');
  assert.equal(hitEvents.length, 1);
  assert.equal(hitEvents[0].civilian, target);
  assert.equal(hitEvents[0].cause, 'hit');
  hit.civilians.damage(target, 1, undefined, { x: 0, y: 1, z: 0 });
  assert.equal(hitEvents.length, 1, 'already cowering: no duplicate hit event');
});

test('overlapping doors keep shared nav cells blocked until every covering door is open', () => {
  const wall = {
    x1: -30, z1: 0, x2: 30, z2: 0, height: 3, thickness: 0.2,
    openings: [{ at: 0, width: 1.4, height: 2.1 }],
  };
  const map = testMap({ walls: [wall], spawn: { x: 0, z: 4, yaw: 0 } });
  map.doors = [
    { id: 'a', x: -0.25, z: 0, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' },
    { id: 'b', x: 0.25, z: 0, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' },
  ];
  const g = makeHeadlessGame({ input: createScriptedInput(), map });
  const a = g.doors.byId('a')!;
  const b = g.doors.byId('b')!;
  const from = { x: 0, z: 3 };
  const to = { x: 0, z: -3 };
  const shared = [0.125, 0.125];   // a cell both closed slabs inflate over

  // Only B open: shared cells are still blocked by closed door A.
  b.open = true;
  b.angle = 0;
  assert.equal(g.nav.isFree(shared[0], shared[1], 0), false, 'shared cell blocked while A is shut');
  assert.equal(g.nav.findPath(from, to, { snap: 0.3 }), null, 'cannot pass through closed door A');

  // Only A open: still blocked by closed door B.
  b.open = false;
  a.open = true;
  a.angle = 0;
  assert.equal(g.nav.isFree(shared[0], shared[1], 0), false, 'shared cell blocked while B is shut');
  assert.equal(g.nav.findPath(from, to, { snap: 0.3 }), null, 'cannot pass through closed door B');

  // Both open: shared cells become free and the route opens.
  b.open = true;
  b.angle = 0;
  assert.equal(g.nav.isFree(shared[0], shared[1], 0), true, 'shared cell free once both doors are open');
  assert.ok(g.nav.findPath(from, to, { snap: 0.3 }), 'route exists once both doors are open');
});
