import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import type { EventMap, WallDef } from '../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, run, step, testMap } from './helpers/headlessGame.ts';

function setup({ walls = [] }: { walls?: WallDef[] } = {}) {
  const cfg = structuredClone(config);
  cfg.enemies.guard.fire.aimError = 0;
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, input, map: testMap({ walls }) });
  const hostage = g.civilians.spawn({ id: 'hostage-1', role: 'hostage', position: { x: 0, y: 0, z: -1 } });
  return { g, input, hostage };
}

test('recruitment requires reach and line of sight', () => {
  const { g, input, hostage } = setup({
    walls: [{ x1: -5, z1: -0.6, x2: 5, z2: -0.6, height: 3, thickness: 0.1 }],
  });
  assert.equal(hostage.state, 'cower');
  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'cower', 'cannot recruit through the wall');
  g.player.pos.z = 4;
  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'cower', 'cannot recruit from out of reach');
});

test('a guard bullet can kill an escorted hostage standing in front of the player', () => {
  const { g, input, hostage } = setup();
  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  const deaths: EventMap['entity-died'][] = [];
  g.events.on('entity-died', payload => deaths.push(payload));
  g.enemies.spawn({ position: { x: 0, y: 0, z: -8 }, yaw: Math.PI });
  run(g, 0.45);
  assert.deepEqual(deaths, [{ entity: hostage.id, kind: 'hostage', position: { ...hostage.position }, source: 'guard-1' }]);   // collateral: a guard's bullet
  assert.equal(g.health.hp, g.health.max, 'hostage intercepted the shot');
});

test('guards hear the louder escort step and slow-walking reduces pace and loudness', () => {
  for (const slow of [false, true]) {
    const { g, input, hostage } = setup();
    const { audio, feel } = g.config;
    g.config.enemies.guard.vision.range = 0;
    const guard = g.enemies.spawn({ position: { x: 5, y: 0, z: 0 } });
    const heard: EventMap['sound'][] = [];
    g.events.on('sound', sound => {
      if (sound.type === 'footstep' && sound.source === hostage.id) heard.push(sound);
    });
    input.tap('interact');
    step(g);
    input.hold('move-back');
    if (slow) input.hold('slow-walk');
    for (let i = 0; !heard.length && i < 180; i++) step(g);
    const [sound] = heard;
    assert.ok(sound, 'the escort made a step');
    assert.equal(sound.pace, slow ? 'slow-walk' : 'walk');
    assert.equal(sound.loudness, audio.loudness.footstep * audio.hostageFootstepLoudnessScale *
      (slow ? audio.slowWalkFootstepScale : 1));
    assert.equal(guard.state, slow ? 'idle' : 'alert', 'the player alone is out of hearing range');
    if (!slow) assert.deepEqual(guard.heardAt, sound.position);
    const pace = slow ? feel.move.slowWalkSpeed : feel.move.walkSpeed;
    const before = hostage.position.z;
    step(g, 20);
    assert.ok(Math.abs(hostage.position.z - before - pace * g.dt * 20) < 1e-6);
    input.releaseAll();
    run(g, 1);
    const stopped = { ...hostage.position };
    const steps = heard.length;
    run(g, 1);
    assert.deepEqual(hostage.position, stopped);
    assert.equal(heard.length, steps);
  }
});

test('a hostage with a sealed route waits silently', () => {
  const { g, input, hostage } = setup({
    walls: [{ x1: -30, z1: 1, x2: 30, z2: 1, height: 3, thickness: 0.2 }],
  });
  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  const position = { ...hostage.position };
  const footsteps: EventMap['sound'][] = [];
  g.events.on('sound', sound => { if (sound.source === hostage.id) footsteps.push(sound); });
  g.player.pos.z = 4;
  run(g, 2);
  assert.deepEqual(hostage.position, position);
  assert.deepEqual(footsteps, []);
});

test('the escort approaches a shut door, waits clear of its leaf, and crosses after it opens', () => {
  const input = createScriptedInput();
  const map = testMap({
    walls: [{ x1: -30, z1: 0, x2: 30, z2: 0, height: 3, thickness: 0.2,
      openings: [{ at: 0, width: 1.5, height: 2.1 }] }],
    spawn: { x: 0, z: 4, yaw: 0 },
  });
  map.doors = [{ id: 'gate', x: 0, z: 0, width: 1.5, height: 2.1, thickness: 0.2, axis: 'x' }];
  const g = makeHeadlessGame({ input, map });
  const hostage = g.civilians.spawn({ role: 'hostage', position: { x: 0, y: 0, z: 3 } });
  input.tap('interact');
  step(g);
  g.player.pos.z = -4; // The player has crossed and shut the door behind them.
  run(g, 3);
  assert.ok(hostage.position.z > 0 && hostage.position.z < 2, 'waits on the near side of the door');
  const waiting = { ...hostage.position };
  run(g, 1);
  assert.deepEqual(hostage.position, waiting);
  g.doors.open(g.doors.byId('gate')!, { from: g.player.pos });
  run(g, 4);
  assert.ok(hostage.position.z < 0);
});

test('a lagging escort hurries at the capped pace and emits louder footsteps', () => {
  for (const slow of [false, true]) {
    const { g, input, hostage } = setup();
    const { audio, feel, ai } = g.config;
    const tuning = ai.hostageEscort;
    input.tap('interact');
    step(g);
    g.player.pos.z = 12;
    if (slow) input.hold('slow-walk');
    const sounds: EventMap['sound'][] = [];
    g.events.on('sound', sound => { if (sound.source === hostage.id) sounds.push(sound); });
    const start = hostage.position.z;
    const expected = Math.min((slow ? feel.move.slowWalkSpeed : feel.move.walkSpeed) *
      tuning.catchUpPaceScale, feel.move.walkSpeed * tuning.catchUpWalkCap);
    run(g, 1);
    assert.ok(Math.abs(hostage.position.z - start - expected) < 1e-6);
    assert.ok(sounds.length > 0);
    assert.equal(sounds[0].loudness, audio.loudness.footstep * audio.hostageFootstepLoudnessScale *
      (slow ? audio.slowWalkFootstepScale : 1) * audio.hostageHurryLoudnessScale);
  }
});
