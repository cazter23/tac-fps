// The MapGraph world builder (world/graphWorld.ts): room graphs become the same box world the
// legacy builder makes. Fixtures first, then Nightingale as a whole.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { graybox } from '../src/config/maps/graybox.ts';
import { nightingale } from '../src/config/maps/nightingale.ts';
import { deriveWalkableOutline, deriveWalls } from '../src/mapgraph/derive.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import type { Box, EventMap, Vec3, WorldData, XZ } from '../src/types/index.ts';
import { buildWorld } from '../src/world/blocks.ts';
import { fitsAt, raycast, supportHeight } from '../src/world/collision.ts';
import { isMapGraph } from '../src/world/graphWorld.ts';
import { createScriptedInput, makeHeadlessGame, run, step } from './helpers/headlessGame.ts';
import type { ScriptedInput } from './helpers/headlessGame.ts';
import { exampleMap, footprint, stairwellMap } from './helpers/mapGraph.ts';

const { feel, worldBuild } = config;
const { radius, standHeight, crouchHeight } = feel.body;
const kinds = (world: WorldData, kind: string): Box[] => world.boxes.filter(b => b.kind === kind);
const floorUnder = (world: WorldData, x: number, z: number, y: number): number => supportHeight(world, x, z, 0.05, y + 0.05);
const close = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) <= eps;

test('the builder is picked by shape and the legacy world is unchanged', () => {
  assert.equal(isMapGraph(graybox), false);
  assert.equal(isMapGraph(nightingale), true);
  const legacy = buildWorld(graybox);
  assert.equal(legacy.size, graybox.size);
  assert.deepEqual(legacy.floors, [{ floor: 0, y: 0 }]);
  assert.equal(legacy.doors, graybox.doors);
  assert.deepEqual(legacy.stairs, []);
  assert.equal(legacy.spawn, graybox.playerSpawn);
  assert.equal(legacy.facing({ x: 5, z: 5 }), graybox.playerSpawn.yaw);
  assert.ok(legacy.boxes.every(b => ['ground', 'wall', 'interior', 'roof', 'prop'].includes(b.kind)));
  assert.equal(kinds(legacy, 'ground').length, 1);
});

test('Nightingale topology resolves stacked rooms by elevation and footprint', () => {
  const topology = buildWorld(nightingale).topology!;
  const { roomsById, portals, roomAt } = topology;
  const point = { x: 2, z: -12 };
  for (const y of [0, 1.5]) {
    assert.equal(roomAt({ ...point, y }), roomsById.get('main-hall'));
  }
  for (const y of [-3.2, -1.5]) {
    assert.equal(roomAt({ ...point, y }), roomsById.get('holding-room'));
  }
  assert.equal(roomAt({ ...point, y: -3.3 }), null);
  assert.equal(roomAt({ ...point, y: 3.1 }), null);
  assert.equal(roomAt({ x: 2, y: 0, z: 26 }), null);
  assert.deepEqual(portals, nightingale.connections);
});

test('Nightingale geometry retains room, prop and portal metadata', () => {
  const world = buildWorld(nightingale);
  for (const kind of ['wall', 'interior', 'floor', 'roof']) {
    const boxes = kinds(world, kind);
    assert.ok(boxes.length, kind);
    for (const b of boxes) {
      assert.ok(b.roomIds?.length, kind);
      assert.ok(b.roomIds!.every(id => world.topology!.roomsById.has(id)), kind);
    }
  }
  const hallFloor = raycast(world, { x: 2, y: 1, z: -12 }, { x: 0, y: -1, z: 0 })!.box;
  assert.deepEqual(hallFloor.roomIds, ['main-hall']);
  assert.equal(hallFloor.materialTag, 'interior');
  const windowSill = world.staticBoxes.find(b => b.portalId === 'main-window' && b.min.y === 0)!;
  assert.deepEqual(windowSill.roomIds, ['yard-center', 'main-hall']);
  for (const item of nightingale.cover) {
    const prop = world.staticBoxes.find(b => b.propId === item.id)!;
    assert.deepEqual(prop.roomIds, [item.roomId]);
  }
});

test('an authored material tag carries through to room geometry', () => {
  const map = exampleMap();
  map.rooms[0].tags.push('material:concrete');
  const world = buildWorld(map);
  const floor = kinds(world, 'floor').find(b => b.roomIds?.includes('a'))!;
  assert.equal(floor.materialTag, 'material:concrete');
});

test('an invalid graph is refused with its validation errors', () => {
  const map = exampleMap();
  map.rooms[0].allowSingleEntry = undefined;
  assert.throws(() => buildWorld(map), /cannot be built: Room "a" has fewer than two ways in/);
});

test('walls, sills and lintels come from deriveWalls, with a post in each outside corner', () => {
  const map = exampleMap();
  map.connections.push({ id: 'window', kind: 'window', rooms: ['a', 'b'], at: 3.2, width: 0.9, sill: 0.9, top: 2.2 });
  const world = buildWorld(map);
  const { segments } = deriveWalls(map);
  const t = map.wallThickness;
  const walls = [...kinds(world, 'wall'), ...kinds(world, 'interior')];
  for (const s of segments) {
    assert.ok(walls.some(b => close(b.min.y, s.minY) && close(b.max.y, s.maxY) && (s.axis === 'x'
      ? close(b.min.x, s.from) && close(b.max.x, s.to) && close(b.min.z, s.at - t / 2) && close(b.max.z, s.at + t / 2)
      : close(b.min.z, s.from) && close(b.max.z, s.to) && close(b.min.x, s.at - t / 2) && close(b.max.x, s.at + t / 2))),
    JSON.stringify(s));
  }
  // Two rooms side by side: four outside corners (the shared wall meets the long walls in a T).
  const posts = walls.filter(b => close(b.max.x - b.min.x, t) && close(b.max.z - b.min.z, t));
  assert.equal(posts.length, 4);
  assert.equal(walls.length, segments.length + 4);
  // The partition between the two interior rooms is drawn as an interior wall.
  assert.ok(kinds(world, 'interior').length >= 3);
  assert.ok(kinds(world, 'interior').every(b => close((b.min.x + b.max.x) / 2, 4)));
  // The window: you can't walk through at floor level, a ray passes through the gap.
  const through = raycast(world, { x: 3, y: 1.5, z: 3.2 }, { x: 1, y: 0, z: 0 }, 2);
  const sill = raycast(world, { x: 3, y: 0.5, z: 3.2 }, { x: 1, y: 0, z: 0 }, 2);
  assert.equal(through, null);
  assert.ok(sill && close(sill.t, 1 - t / 2, 1e-6));
});

test('floors: thin over the room below, thick on the ground, cut open over the stairs', () => {
  const world = buildWorld(stairwellMap());
  assert.deepEqual(world.floors, [{ floor: -1, y: -3.2 }, { floor: 0, y: 0 }]);
  const slabAt = (x: number, z: number, y: number): Box | undefined => world.boxes.find(b => ['floor', 'ground'].includes(b.kind) && close(b.max.y, y)
    && b.min.x <= x && x <= b.max.x && b.min.z <= z && z <= b.max.z);
  // Ground floor over the holding room: the slab is that room's ceiling (3 m above −3.2).
  assert.ok(close(slabAt(2, -12, 0)!.min.y, -3.2 + 3));
  assert.equal(slabAt(2, -12, 0)!.kind, 'floor');
  // Basement: nothing below it.
  assert.ok(close(slabAt(2, -12, -3.2)!.min.y, -3.2 - worldBuild.groundThickness));
  // Terrain beyond the rooms, out to the edge of the world.
  assert.equal(slabAt(20, 0, 0)!.kind, 'ground');
  assert.ok(close(slabAt(20, 0, 0)!.min.y, -worldBuild.groundThickness));
  assert.equal(slabAt(world.size / 2 - 0.5, world.size / 2 - 0.5, 0)!.kind, 'ground');
  assert.ok(world.size / 2 >= 16 + worldBuild.groundMargin);
  // The stairhead landing is floor; the shaft over the upper steps is open.
  const [flight] = world.stairs;
  assert.ok(slabAt(7, -9, 0));
  const { shaft } = flight;
  const mid = { x: (shaft.minX + shaft.maxX) / 2, z: (shaft.minZ + shaft.maxZ) / 2 };
  assert.equal(slabAt(mid.x, mid.z, 0), undefined);
  assert.ok(floorUnder(world, mid.x, mid.z, 0) < -0.5);
  // No roof under the ground floor; one over each ground-floor interior room.
  assert.ok(kinds(world, 'roof').every(b => close(b.min.y, 3)));
  assert.ok(kinds(world, 'roof').length >= 1);
  assert.equal(raycast(world, { x: 2, y: 1, z: -12 }, { x: 0, y: 1, z: 0 }, 10)!.box.kind, 'roof');
  // From the basement, straight up is the ground floor's slab: floors block sight.
  assert.equal(raycast(world, { x: 2, y: -2, z: -12 }, { x: 0, y: 1, z: 0 }, 10)!.box.kind, 'floor');
});

test('stairs are solid steps from landing to landing, with headroom under the cut', () => {
  const map = stairwellMap();
  const world = buildWorld(map);
  const [flight] = world.stairs;
  const steps = kinds(world, 'stairs').sort((a, b) => a.max.y - b.max.y);
  assert.equal(steps.length, flight.steps);
  assert.equal(flight.steps, 16);
  steps.forEach((b, i) => {
    assert.ok(close(b.min.y, -3.2));
    assert.ok(close(b.max.y, i === 15 ? 0 : -3.2 + (i + 1) * flight.riser, 1e-9));
    assert.ok(close(b.max.x - b.min.x, flight.width) && close(b.max.z - b.min.z, flight.tread, 1e-9));
  });
  assert.ok(flight.riser <= feel.move.stepHeight && flight.tread >= radius);
  assert.equal(steps.at(-1)!.max.y, 0);                         // flush with the upper floor
  assert.ok(close(steps[0].min.z, -14.5) && close(steps.at(-1)!.max.z, -9.5));
  // Headroom: a standing body on any step clears the floor above (the next riser is underfoot,
  // so the check starts a step height up, as movement does).
  const { stepHeight } = feel.move;
  for (const b of steps) {
    assert.ok(fitsAt(world, 7, b.max.y + stepHeight, (b.min.z + b.max.z) / 2, radius, standHeight - stepHeight), `step at ${b.max.y}`);
  }
  // ...and the floor above is only cut where that is needed: the lowest steps stay roofed over.
  assert.equal(raycast(world, { x: 7, y: steps[0].max.y + 0.1, z: -14.4 }, { x: 0, y: 1, z: 0 }, 10)!.box.kind, 'floor');
});

test('the shaft has a railing on every edge a body can reach, except the head', () => {
  const narrow = buildWorld(stairwellMap());
  // Wall to wall: no room beside the flight, so only the far end is railed.
  assert.equal(kinds(narrow, 'railing').length, 1);
  const world = buildWorld(nightingale);
  const west = world.stairs.find(stair => stair.id === 'west-stairs')!;
  const rails = kinds(world, 'railing').filter(b => b.max.x < 0);
  assert.equal(rails.length, 3);
  for (const b of rails) {
    assert.equal(b.min.y, 0);
    assert.equal(b.max.y, worldBuild.railing.height);
    assert.ok(b.max.y >= feel.vault.minHeight && b.max.y <= feel.vault.maxHeight);
    assert.ok(Math.min(b.max.x - b.min.x, b.max.z - b.min.z) <= feel.vault.overMaxDepth);
  }
  // The head (north end: the flight climbs toward −Z) is open, the foot end is closed.
  assert.ok(rails.every(b => b.min.z >= west.shaft.minZ - 1e-9));
  assert.ok(rails.some(b => close(b.min.z, west.shaft.maxZ)));
  // From the walkway a standing eye sees the head of a body on the stairs over the rail;
  // a crouched eye sees only rail. (z = −12.2 is step 9 of the west flight.)
  const stepTop = supportHeight(world, -4, -12.2, 0.05, 0);
  assert.ok(close(stepTop, -3.2 + 9 * west.riser, 1e-9));
  const guard = config.enemies.guard.body;
  const sees = (eyeY: number, targetY: number): string | null => {
    const from = { x: -2.9, y: eyeY, z: -12.2 };
    const to = { x: -4, y: targetY, z: -12.2 };
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    return raycast(world, from, { x: (to.x - from.x) / d, y: (to.y - from.y) / d, z: 0 }, d - 0.05)?.box.kind ?? null;
  };
  assert.equal(sees(feel.body.standEye, stepTop + guard.eye), null);
  assert.equal(sees(feel.body.crouchEye, stepTop + guard.eye), 'railing');
  // And the other way: a guard at the rail sees the head of a player coming up.
  assert.equal(sees(guard.eye, stepTop + feel.body.standEye), null);
});

test('cover stands on its floor and keeps the authored standable flag', () => {
  const map = stairwellMap();
  map.cover.push(
    { id: 'crate', roomId: 'holding', footprint: footprint(0, -11, 1, -10), height: 0.9, standable: true },
    { id: 'bench', roomId: 'hall', footprint: footprint(0, -11, 1, -10), height: 0.9, standable: false },
  );
  const world = buildWorld(map);
  const [crate, bench] = kinds(world, 'prop');
  assert.deepEqual([crate.id, crate.min.y, crate.max.y, crate.standable], ['crate', -3.2, -3.2 + 0.9, true]);
  assert.deepEqual([bench.id, bench.min.y, bench.max.y, bench.standable], ['bench', 0, 0.9, false]);

  const vaultAt = (y: number): number => {
    const input = createScriptedInput();
    const g = makeHeadlessGame({ map, input });
    g.player.respawn({ x: 0.5, y, z: -9.2, yaw: 0 });
    input.tap('vault');
    run(g, 1);
    return g.player.pos.y - y;
  };
  assert.ok(close(vaultAt(-3.2), 0.9, 1e-6));   // climbs onto the crate
  assert.equal(vaultAt(0), 0);                  // never onto cover marked not standable
});

test('a door on another floor sits at that floor and works from there only', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ map: stairwellMap(), input });
  const door = g.doors.byId('holding-door')!;
  assert.deepEqual([door.x, door.y, door.z, door.axis, door.width, door.height], [6, -3.2, -15.2, 'z', 1.2, 2.1]);
  assert.deepEqual([door.box.min.y, door.box.max.y], [-3.2, -3.2 + 2.1]);
  assert.deepEqual(door.hinge, { x: 6, z: -15.2 + 0.6 });        // hinge 'max' = the +Z end
  assert.ok(g.world.boxes.includes(door.box));

  // Standing right above it on the ground floor: out of reach.
  g.player.respawn({ x: 5, y: 0, z: -15.2, yaw: -Math.PI / 2 });
  assert.equal(g.doors.target(g.player), null);
  // In the holding room, facing it.
  g.player.respawn({ x: 5, y: -3.2, z: -15.2, yaw: -Math.PI / 2 });
  assert.equal(g.doors.target(g.player), door);
  const sounds: EventMap['sound'][] = [];
  g.events.on('sound', sound => sounds.push(sound));
  input.tap('interact');
  run(g, 2);
  assert.equal(door.open, true);
  assert.equal(door.angle, g.doors.maxAngle);
  assert.ok(door.boxes.length > 1 && door.boxes.every(b => close(b.min.y, -3.2) && close(b.max.y, -1.1)));
  assert.ok(close(sounds[0].position.y, -3.2 + 2.1 / 2));
  // The way through is clear at basement level now.
  assert.ok(fitsAt(g.world, 6, -3.2, -15.5, radius, standHeight));
});

// Walk a flight and report how it went. `yaw` faces along the walk.
function climb(g: ReturnType<typeof makeHeadlessGame>, input: ScriptedInput, from: Vec3, yaw: number, towardZ: number) {
  g.player.respawn({ ...from, yaw });
  input.hold('move-forward');
  const startY = from.y;
  let ticks = 0;
  let airborne = 0;
  let worstEyeJump = 0;
  let eye = g.player.cameraPose(1).y;
  const done = () => (towardZ > from.z ? g.player.pos.z >= towardZ : g.player.pos.z <= towardZ);
  while (!done() && ticks < 600) {
    step(g);
    ticks += 1;
    if (!g.player.onGround) airborne += 1;
    const next = g.player.cameraPose(1).y;
    worstEyeJump = Math.max(worstEyeJump, Math.abs(next - eye));
    eye = next;
  }
  input.release('move-forward');
  return { ticks, airborne, worstEyeJump, rise: g.player.pos.y - startY };
}

test('the player walks both Nightingale flights up and down at full pace, feet on the ground', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ mapId: 'nightingale', input });
  const north = 0;
  const south = Math.PI;
  const walks: Array<[string, Vec3, number, number, number, number]> = [
    // [label, start, yaw, finish line Z, run length, expected rise]
    ['west down', { x: -4, y: 0, z: -15.4 }, south, -8.6, 6.8, -3.2],
    ['west up', { x: -4, y: -3.2, z: -8.6 }, north, -15.4, 6.8, 3.2],
    ['east down', { x: 7, y: 0, z: -8.8 }, north, -15.2, 6.4, -3.2],
    ['east up', { x: 7, y: -3.2, z: -15.2 }, south, -8.8, 6.4, 3.2],
  ];
  const eyeReport: string[] = [];
  for (const [label, from, yaw, finish, distance, rise] of walks) {
    const result = climb(g, input, from, yaw, finish);
    assert.ok(close(result.rise, rise, 1e-6), `${label}: rose ${result.rise}`);
    assert.equal(result.airborne, 0, `${label}: left the ground`);
    // Pace: the same distance on the flat, plus getting up to speed, and no more than 10% over.
    const flatTicks = (distance / feel.move.walkSpeed + feel.move.walkSpeed / feel.move.accel) / g.dt;
    assert.ok(result.ticks <= flatTicks * 1.1, `${label}: ${result.ticks} ticks, flat would be ${flatTicks.toFixed(0)}`);
    // The feet snap a riser (0.2 m) at a time; the eye follows the slope instead, never moving
    // more than a fifth of a riser in a tick.
    assert.ok(result.worstEyeJump < 0.04, `${label}: eye jumped ${result.worstEyeJump.toFixed(3)} m in a tick`);
    eyeReport.push(`${label} ${result.ticks} ticks, eye ${result.worstEyeJump.toFixed(3)} m/tick`);
    assert.equal(g.state, 'playing');
  }
  if (process.env.STAIR_REPORT) console.log(eyeReport.join(' | '));
});

test('a railing stops a walk-off and can be vaulted on purpose into the stairwell', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ mapId: 'nightingale', input });
  // East walkway of the west stairwell, facing the shaft (−X).
  g.player.respawn({ x: -2.8, y: 0, z: -12, yaw: Math.PI / 2 });
  input.hold('move-forward');
  run(g, 2);
  input.release('move-forward');
  run(g, 0.5);
  assert.equal(g.player.pos.y, 0);
  assert.ok(g.player.pos.x > -3.3 + radius - 1e-3);

  const vaults: EventMap['player-vault'][] = [];
  g.events.on('player-vault', vault => vaults.push(vault));
  input.tap('vault');
  step(g);
  assert.equal(vaults.length, 1);
  assert.ok(g.player.vault!.airborne);
  assert.ok(close(vaults[0].to.y, worldBuild.railing.height - feel.vault.maxDrop, 1e-9));
  run(g, 2);
  assert.equal(g.player.vault, null);
  assert.ok(g.player.onGround);
  assert.ok(g.player.pos.y < -1 && g.player.pos.y > -3.2, `landed at ${g.player.pos.y}`);
  assert.ok(g.player.pos.x < -3.4 && g.player.pos.x > -4.6);
  assert.equal(g.state, 'playing');
  // A drop that deep is still refused anywhere else (the limit only moves for railings).
  assert.ok(feel.vault.railMaxDrop > feel.vault.maxDrop);
});

test('Nightingale builds: every anchor, door and route is usable in 3D', () => {
  const mission = loadMission('nightingale');
  const g = makeHeadlessGame({ mission, insertionId: 'service' });
  g.debug.clearEnemies();
  const { world } = g;
  assert.equal(world.stairs.length, 2);
  assert.ok(world.boxes.length < 400, `${world.boxes.length} boxes`);
  assert.deepEqual(g.player.pos, mission.insertionPoints[1].position);
  // Facing the compound from outside the west wall: roughly east.
  assert.ok(Math.abs(Math.sin(g.player.yaw) + 1) < 0.2);

  // Anchors: a standing body fits, on its floor.
  for (const anchor of nightingale.anchors) {
    const { x, y, z } = anchor.position;
    assert.ok(close(supportHeight(world, x, z, radius, y + 0.05), y), `${anchor.id} has no floor`);
    assert.ok(fitsAt(world, x, y, z, radius, standHeight), `${anchor.id} is blocked`);
  }

  // Doors: one per door connection, at its floor, and each swings fully open.
  const doorIds = nightingale.connections.filter(entry => entry.kind === 'door').map(entry => entry.id);
  assert.deepEqual(g.doors.list.map(door => door.id), doorIds);
  assert.equal(g.doors.list.filter(door => door.y === -3.2).length, 2);
  const holdingDoor = g.doors.byId('holding-east')!;
  assert.deepEqual(holdingDoor.box.roomIds, ['holding-room', 'basement-east']);
  assert.equal(holdingDoor.box.portalId, 'holding-east');
  for (const door of g.doors.list) g.doors.open(door, { from: { x: door.x + door.normal.x, z: door.z + door.normal.z } });
  run(g, 2);
  for (const door of g.doors.list) assert.equal(door.angle, g.doors.maxAngle, door.id);
  assert.ok(holdingDoor.boxes.every(b => b.portalId === holdingDoor.id && b.roomIds === holdingDoor.box.roomIds));

  // Every traversable link: a body fits in the gap and has floor to stand on 0.7 m either side.
  // (Windows are crossed crouched, from the sill.)
  const { links } = deriveWalkableOutline(nightingale);
  const gaps = links.filter((link): link is Exclude<typeof links[number], { kind: 'stairs' }> => link.kind !== 'stairs');
  assert.ok(gaps.length > 30);
  for (const link of gaps) {
    const mid = (link.from + link.to) / 2;
    const at = (offset: number): XZ => (link.axis === 'x' ? { x: mid, z: link.at + offset } : { x: link.at + offset, z: mid });
    const base = link.kind === 'window' ? link.minY : world.floors.find(entry => entry.floor === link.floor)!.y;
    const height = link.kind === 'window' ? crouchHeight : standHeight;
    assert.ok(fitsAt(world, at(0).x, base, at(0).z, radius, height), `${link.id}: gap is blocked`);
    const floorY = world.floors.find(entry => entry.floor === link.floor)!.y;
    for (const side of [-0.7, 0.7]) {
      const spot = at(side);
      assert.ok(close(supportHeight(world, spot.x, spot.z, radius, floorY + 0.05), floorY), `${link.id}: no floor at ${side}`);
      assert.ok(fitsAt(world, spot.x, floorY, spot.z, radius, standHeight), `${link.id}: blocked at ${side}`);
    }
  }
  // The basement is above the kill plane.
  g.player.respawn({ x: 2, y: -3.2, z: -12 });
  run(g, 1);
  assert.equal(g.state, 'playing');
  assert.equal(g.player.pos.y, -3.2);
});

test('Nightingale crates can be climbed; the vehicles cannot', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ mapId: 'nightingale', input });
  const tryVault = (from: XZ): number => {
    g.player.respawn({ ...from, y: 0, yaw: 0 });
    input.tap('vault');
    run(g, 1);
    return g.player.pos.y;
  };
  assert.ok(close(tryVault({ x: -2.5, z: 7.7 }), 0.9, 1e-6));    // crossing-crates
  assert.ok(close(tryVault({ x: -5, z: 0.7 }), 0.7, 1e-6));      // yard-crates
  assert.equal(tryVault({ x: -6.5, z: 16.7 }), 0);               // the truck
  assert.equal(tryVault({ x: 14.5, z: 21.2 }), 0);               // the jeep
});

test('with no mission a MapGraph game starts at the first anchor, facing the compound', () => {
  const g = makeHeadlessGame({ mapId: 'nightingale' });
  const first = nightingale.anchors[0].position;
  assert.deepEqual({ ...g.player.pos }, first);
  assert.equal(g.debug.nextAnchor()!.id, nightingale.anchors[0].id);
  assert.equal(g.debug.nextAnchor()!.id, nightingale.anchors[1].id);
  assert.deepEqual({ ...g.player.pos }, nightingale.anchors[1].position);
});
