// Regression coverage for Wave 1 Track 3C: surface classification, footstep surface payloads,
// and the playerActions helpers extracted from createGame.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { nightingale } from '../src/config/maps/nightingale.ts';
import { starterLoadout } from '../src/config/loadout.ts';
import { cueForEvent } from '../src/audio/audioLogic.ts';
import { createCivilian } from '../src/enemies/civilian.ts';
import { createHostageEscort } from '../src/enemies/hostageEscort.ts';
import { createEventBus } from '../src/game/events.ts';
import { createPlayerStats } from '../src/player/stats.ts';
import type { Box, DoorSystem, EventMap, MapData, NavGrid, PlayerState, SoundSurface, Vec3 } from '../src/types/index.ts';
import { buildWorld } from '../src/world/blocks.ts';
import { surfaceAt, type SurfaceWorld } from '../src/world/surface.ts';
import { createScriptedInput, makeHeadlessGame, step, testMap } from './helpers/headlessGame.ts';

const floorBox = (materialTag?: string): Box => ({
  min: { x: -2, y: -1, z: -2 },
  max: { x: 2, y: 0, z: 2 },
  kind: 'ground',
  ...(materialTag && { materialTag }),
});

const at = (x: number, y = 0): Vec3 => ({ x, y, z: 0 });

test('surfaceAt resolves explicit room tags, box tags, room category and fallback', () => {
  const roomWorld = (tags: string[], boxes: Box[] = [floorBox()]): SurfaceWorld => ({
    topology: {
      roomsById: new Map(),
      portals: [],
      roomAt: () => ({ id: 'r', floor: 0, footprint: { minX: -2, minZ: -2, maxX: 2, maxZ: 2 }, ceilingHeight: 3, tags }),
    },
    boxes,
  });

  assert.equal(surfaceAt(roomWorld(['interior', 'material:wood']), at(0)), 'wood');
  assert.equal(surfaceAt(roomWorld(['exterior', 'material:gravel']), at(0)), 'gravel');
  assert.equal(surfaceAt(roomWorld(['interior', 'material:concrete']), at(0)), 'concrete');

  // A supporting box's material tag overrides the room category.
  assert.equal(surfaceAt(roomWorld(['exterior'], [floorBox('material:wood')]), at(0)), 'wood');
  assert.equal(surfaceAt(roomWorld(['interior'], [floorBox('material:gravel')]), at(0)), 'gravel');
  assert.equal(surfaceAt(roomWorld(['exterior'], [floorBox('concrete')]), at(0)), 'concrete');

  // Bare tags work too, and boxes outside the support band do not override the room.
  assert.equal(surfaceAt({ boxes: [floorBox('wood')] }, at(0)), 'wood');
  assert.equal(surfaceAt(roomWorld(['material:wood'], [floorBox('material:gravel')]), { x: 0, y: 3, z: 0 }), 'wood');

  // Room category fallback when no explicit material tag is present.
  assert.equal(surfaceAt(roomWorld(['exterior', 'open-boundary']), at(0)), 'gravel');
  assert.equal(surfaceAt(roomWorld(['interior', 'stairwell']), at(0)), 'concrete');

  // On a topology world, outside every room is exterior terrain.
  assert.equal(surfaceAt(roomWorld(['exterior']), at(0)), 'gravel');
  const noRoom: SurfaceWorld = {
    topology: { roomsById: new Map(), portals: [], roomAt: () => null },
    boxes: [floorBox()],
  };
  assert.equal(surfaceAt(noRoom, at(0)), 'gravel');

  // Legacy worlds (no topology) default to concrete, unless a box carries a material tag.
  assert.equal(surfaceAt({ boxes: [floorBox()] }, at(0)), 'concrete');
  assert.equal(surfaceAt({ boxes: [floorBox('material:wood')] }, at(0)), 'wood');
  assert.equal(surfaceAt({ boxes: [floorBox('gravel')] }, at(0)), 'gravel');
  assert.equal(surfaceAt(undefined, at(0)), 'concrete');
});

test('surfaceAt on Nightingale: exterior yards/approaches are gravel, interior rooms concrete', () => {
  const world = buildWorld(nightingale);
  assert.equal(surfaceAt(world, { x: 12, y: 0, z: 0 }), 'gravel');          // yard-center
  assert.equal(surfaceAt(world, { x: 14, y: 0, z: 24 }), 'gravel');         // front-approach
  assert.equal(surfaceAt(world, { x: 2, y: 0, z: -12 }), 'concrete');       // main-hall
  assert.equal(surfaceAt(world, { x: 4, y: -3.2, z: -10 }), 'concrete');    // holding-room

  const g = makeHeadlessGame({ map: testMap() });
  assert.equal(surfaceAt(g.world, { x: 0, y: 0, z: 0 }), 'concrete', 'legacy ground defaults to concrete');

  // Every step of Nightingale's interior staircases — including the top step in the slab gap
  // where roomAt() returns null — must resolve to interior concrete, never exterior gravel.
  for (const stair of world.stairs) {
    for (let i = 0; i <= stair.steps; i++) {
      const f = i / stair.steps;
      const pos = {
        x: stair.lower.x + (stair.upper.x - stair.lower.x) * f,
        y: stair.lower.y + (stair.upper.y - stair.lower.y) * f,
        z: stair.lower.z + (stair.upper.z - stair.lower.z) * f,
      };
      assert.equal(
        surfaceAt(world, pos),
        'concrete',
        `${stair.id} step ${i} at y=${pos.y.toFixed(2)} should be concrete`,
      );
    }
  }
});

test('player footsteps carry gravel vs concrete surfaces and resolve matching audio cues', () => {
  const cases: { label: string; pos: { x: number; y: number; z: number; yaw: number }; surface: SoundSurface }[] = [
    { label: 'exterior', pos: { x: 12, y: 0, z: 0, yaw: Math.PI }, surface: 'gravel' },
    { label: 'interior', pos: { x: 2, y: 0, z: -12, yaw: 0 }, surface: 'concrete' },
  ];
  for (const { label, pos, surface } of cases) {
    const input = createScriptedInput();
    const g = makeHeadlessGame({ mapId: 'nightingale', input });
    g.player.respawn(pos);
    const steps: EventMap['sound'][] = [];
    g.events.on('sound', (sound) => {
      if (sound.type === 'footstep' && sound.source === 'player') steps.push(sound);
    });
    input.hold('move-forward');
    for (let i = 0; i < 180 && !steps.length; i++) step(g);
    input.releaseAll();
    assert.ok(steps.length, `${label}: a footstep was emitted`);
    const event = steps[0];
    assert.equal(event.surface, surface, `${label}: event surface`);
    const cue = cueForEvent('sound', event);
    assert.ok(cue, `${label}: cue resolves`);
    assert.ok(cue.id.startsWith(`footstep-${surface}-`), `${label}: ${cue.id}`);
    assert.equal(cue.id, `footstep-${surface}-walk`);
  }
});

test('escorted hostage footsteps carry the surface of its terrain/room', () => {
  const world = buildWorld(nightingale);
  const doors = { list: [] } as unknown as DoorSystem;
  const nav = { walkable: () => true, findPath: () => [], groundBelow: () => 0 } as unknown as NavGrid;
  const cases: { pos: Vec3; surface: SoundSurface }[] = [
    { pos: { x: 12, y: 0, z: 0 }, surface: 'gravel' },     // yard-center exterior
    { pos: { x: 2, y: 0, z: -12 }, surface: 'concrete' },  // main-hall interior
  ];
  for (const { pos, surface } of cases) {
    const events = createEventBus();
    const escort = createHostageEscort({
      world, nav, doors, events, audio: config.audio, tuning: config.ai.hostageEscort,
    });
    const hostage = createCivilian({
      id: `hostage-${surface}`, def: config.civilians.civilian, position: pos, role: 'hostage',
    });
    escort.recruit(hostage);
    const stats = createPlayerStats(config.feel);
    const player = {
      pos: { x: pos.x, y: pos.y, z: pos.z + 10 },
      stats,
      crouched: false,
      onGround: true,
      vault: null,
      speed: stats.move.walkSpeed,
    } as unknown as PlayerState;
    const sounds: EventMap['sound'][] = [];
    events.on('sound', (sound) => sounds.push(sound));
    for (let i = 0; i < 240 && !sounds.length; i++) escort.update(hostage, player, false, 1 / 60);
    assert.ok(sounds.length, `${surface}: escort took a step`);
    assert.equal(sounds[0].type, 'footstep');
    assert.equal(sounds[0].surface, surface);
  }
});

test('extracted player actions: weapon switching still toggles and emits', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ input, map: testMap(), loadout: starterLoadout });
  const switched: EventMap['weapon-switched'][] = [];
  g.events.on('weapon-switched', (payload) => switched.push(payload));
  const { primary, secondary } = g.weapons;
  assert.ok(secondary, 'starter loadout has a secondary');

  input.tap('switch-weapon');
  step(g);
  assert.equal(g.weapon, secondary);
  assert.deepEqual(switched, [{ from: primary.def.id, to: secondary.def.id }]);

  input.tap('switch-weapon');
  step(g);
  assert.equal(g.weapon, primary);
  assert.deepEqual(switched.at(-1), { from: secondary.def.id, to: primary.def.id });
});

test('extracted player actions: interact recruits a reachable hostage before opening a door', () => {
  const input = createScriptedInput();
  const map: MapData = {
    ...testMap(),
    doors: [{ id: 'door', x: 0, z: -1.2, width: 1, height: 2.1, thickness: 0.2, axis: 'x' }],
  };
  const g = makeHeadlessGame({ input, map });
  const hostage = g.civilians.spawn({ id: 'hostage-1', role: 'hostage', position: { x: 0, y: 0, z: -0.8 } });
  const door = g.doors.byId('door');
  assert.ok(door);
  assert.ok(g.civilians.recruitTarget(g.player), 'hostage is in reach');
  assert.ok(g.doors.target(g.player), 'door is also in reach');

  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  assert.equal(door.open, false, 'recruiting the hostage did not open the door');

  input.tap('interact');
  step(g);
  assert.equal(door.open, true, 'next interact falls through to the door');
});

test('extracted player actions: actor ids allocate uniquely and reset on restart', () => {
  const g = makeHeadlessGame({ map: testMap() });
  const position = { x: 0, y: 0, z: -3 };
  const enemy = g.enemies.spawn({ position });
  const civilian = g.civilians.spawn({ position });
  assert.equal(enemy.id, 'guard-1');
  assert.equal(civilian.id, 'civilian-1');
  assert.throws(() => g.enemies.spawn({ id: enemy.id, position }), /duplicate actor id/);
  assert.throws(() => g.civilians.spawn({ id: 'player', position }), /duplicate actor id/);

  g.restart();
  assert.equal(g.enemies.spawn({ position }).id, enemy.id);
  assert.equal(g.civilians.spawn({ position }).id, civilian.id);
});

test('extracted player actions: debug toggleGod and nextAnchor cycle as before', () => {
  const g = makeHeadlessGame({ mapId: 'nightingale' });
  assert.equal(g.debug.toggleGod(), true);
  assert.equal(g.health.god, true);
  assert.equal(g.debug.toggleGod(), false);
  assert.equal(g.health.god, false);

  assert.equal(g.debug.anchor, null);
  assert.equal(g.debug.nextAnchor()?.id, nightingale.anchors[0].id);
  assert.equal(g.debug.anchor, nightingale.anchors[0].id);
  assert.equal(g.debug.nextAnchor()?.id, nightingale.anchors[1].id);
  assert.deepEqual({ ...g.player.pos }, nightingale.anchors[1].position);
  g.debug.anchor = null;
  assert.equal(g.debug.nextAnchor()?.id, nightingale.anchors[0].id);

  g.restart();
  assert.equal(g.debug.anchor, null);
});
