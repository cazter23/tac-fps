// Regression coverage for Wave 1 Track 1D: door actor collisions, restart state leaks,
// weapon switching/reload cancellation/vault guards, ceiling headroom, and leaned door targeting.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { starterLoadout } from '../src/config/loadout.ts';
import { createEventBus } from '../src/game/events.ts';
import { createFootsteps, type FootstepGame } from '../src/player/footsteps.ts';
import type { EventMap, MapData } from '../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, run, step, testMap } from './helpers/headlessGame.ts';

const DEG = Math.PI / 180;

test('swinging door stops for a living non-hostage civilian', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0.5;
  const map: MapData = {
    ...testMap({
      walls: [{ x1: -8, z1: -2, x2: 8, z2: -2, height: 3, thickness: 0.2, openings: [{ at: 0, width: 1, height: 2.1 }] }],
    }),
    doors: [{ id: 'd1', x: 0, z: -2, width: 1, height: 2.1, thickness: 0.2, axis: 'x' }],
  };
  const g = makeHeadlessGame({ config: cfg, input: createScriptedInput(), map });
  const door = g.doors.byId('d1');
  assert.ok(door);
  g.player.pos.x = 7;
  g.player.pos.z = 20;

  const civilian = g.civilians.spawn({ position: { x: 0.1, z: -2.9 } });
  assert.equal(civilian.role, undefined, 'ordinary civilian, not a hostage');

  g.doors.open(door, { from: { x: 0, z: 0 } });
  run(g, cfg.feel.doors.openSeconds * 2);
  assert.ok(door.angle < g.doors.maxAngle * 0.5, `stopped by civilian at ${(door.angle / DEG).toFixed(0)}°`);
});

test('restart reseeds the shared RNG and clears the debug anchor', () => {
  const g = makeHeadlessGame({ map: testMap() });
  const first = Array.from({ length: 8 }, () => g.rng());
  g.debug.anchor = 'somewhere';
  g.restart();
  assert.equal(g.debug.anchor, null);
  const second = Array.from({ length: 8 }, () => g.rng());
  assert.deepEqual(second, first);
});

test('footsteps.update uses the dt argument instead of g.dt', () => {
  const events = createEventBus();
  const sounds: EventMap['sound'][] = [];
  events.on('sound', sound => sounds.push(sound));
  const footsteps = createFootsteps({ events, audio: config.audio });
  const player = {
    pos: { x: 0, y: 0, z: 0 },
    speed: 1,
    onGround: true,
    vault: null,
    crouched: false,
  };
  const g = { player, input: { actionDown: () => false }, dt: 1 / 60 } as unknown as FootstepGame;
  footsteps.update(g, config.audio.footstepStride);
  assert.equal(sounds.length, 1);
  assert.equal(sounds[0].type, 'footstep');
});

test('restart resets footstep walked distance even with movement held on the next tick', () => {
  const cfg = structuredClone(config);
  cfg.audio.footstepStride = 1;
  cfg.feel.move.accel = 1000;
  cfg.feel.move.decel = 1000;
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, input, map: testMap() });
  const steps: EventMap['sound'][] = [];
  g.events.on('sound', sound => { if (sound.type === 'footstep') steps.push(sound); });

  input.hold('move-forward');
  step(g);
  while (steps.length === 0) step(g);
  assert.equal(steps.length, 1);

  const walked = -g.player.pos.z - cfg.audio.footstepStride;
  const perTick = cfg.feel.move.walkSpeed * g.dt;
  const ticksBeforeNext = Math.ceil((cfg.audio.footstepStride - walked) / perTick) - 1;
  assert.ok(ticksBeforeNext > 0);
  step(g, ticksBeforeNext);
  assert.equal(steps.length, 1, 'still short of the next stride before restart');

  g.restart();
  step(g);
  assert.equal(steps.length, 1, 'no carried-over footstep on the first tick after restart');
});

test('weapon switch events, reload cancellation, recoil string reset, and vault guards', () => {
  const input = createScriptedInput();
  const map = testMap({
    walls: [{ x1: -3, z1: -0.95, x2: 3, z2: -0.95, height: 0.9, thickness: 0.3 }],
  });
  const g = makeHeadlessGame({ input, map, loadout: starterLoadout });
  const { primary, secondary } = g.weapons;
  assert.ok(secondary);
  const switched: EventMap['weapon-switched'][] = [];
  const cancelled: EventMap['reload-cancelled'][] = [];
  const reloadStarts: EventMap['reload-start'][] = [];
  g.events.on('weapon-switched', payload => switched.push(payload));
  g.events.on('reload-cancelled', payload => cancelled.push(payload));
  g.events.on('reload-start', payload => reloadStarts.push(payload));

  input.tap('fire');
  step(g);
  assert.equal(primary.ammo, primary.def.magazine - 1);
  assert.equal(g.recoil.stringShots, 1);

  input.tap('reload');
  step(g);
  assert.equal(primary.reloading(), true);
  assert.equal(reloadStarts.length, 1);

  input.tap('switch-weapon');
  step(g);
  assert.equal(g.weapon, secondary);
  assert.equal(primary.reloading(), false);
  assert.deepEqual(cancelled, [{ weaponId: primary.def.id }]);
  assert.deepEqual(switched, [{ from: primary.def.id, to: secondary.def.id }]);
  assert.equal(g.recoil.stringShots, 0);

  input.tap('switch-weapon');
  step(g);
  assert.equal(g.weapon, primary);
  assert.deepEqual(switched.at(-1), { from: secondary.def.id, to: primary.def.id });
  assert.equal(cancelled.length, 1, 'idle cancelReload emits nothing');

  input.tap('vault');
  step(g);
  assert.ok(g.player.vault, 'vault is active');
  input.tap('switch-weapon');
  step(g);
  assert.equal(g.weapon, primary, 'cannot switch weapons mid-vault');
  assert.equal(switched.length, 2);
  assert.ok(g.player.vault);

  input.tap('reload');
  step(g);
  assert.equal(primary.reloading(), false, 'cannot start a reload mid-vault');
  assert.equal(reloadStarts.length, 1);
  assert.ok(g.player.vault);

  run(g, config.feel.vault.duration + 0.1);
  assert.equal(g.player.vault, null);
  input.tap('switch-weapon');
  step(g);
  assert.equal(g.weapon, secondary, 'switching works again after the vault');
});

test('a stepHeight ledge is not stepped onto or phased through when a low ceiling blocks headroom', () => {
  const input = createScriptedInput();
  const map = testMap({
    boxes: [
      { x: 0, z: -1.2, width: 3, depth: 1, height: 0.25 },
      { x: 0, z: -1.2, width: 3, depth: 1.2, y: 1.9, height: 0.3 },
    ],
  });
  const g = makeHeadlessGame({ input, map });
  const r = g.player.stats.body.radius;
  input.hold('move-forward');
  for (let i = 0; i < 40; i++) {
    step(g);
    assert.ok(g.player.pos.y < 0.25, `stayed below the step (tick ${i}, y=${g.player.pos.y})`);
  }
  assert.ok(g.player.pos.z >= -0.7 + r - 0.02, `blocked before the step instead of phasing through it (z=${g.player.pos.z})`);
  assert.equal(g.player.pos.y, 0);

  // Crouching provides headroom under the 1.9 m ceiling, so the player steps smoothly onto the ledge.
  input.tap('crouch');
  run(g, 0.8);
  assert.ok(g.player.pos.y >= 0.24, `crouched player steps up onto the ledge (y=${g.player.pos.y})`);
  assert.ok(g.player.pos.z < -0.7, `crouched player advances onto the step (z=${g.player.pos.z})`);
});

test('door targeting uses the leaned camera eye around a corner', () => {
  const input = createScriptedInput();
  const map: MapData = {
    ...testMap({
      boxes: [{ x: 0.6, z: -0.6, y: 0, width: 0.16, depth: 0.2, height: 3 }],
    }),
    doors: [{ id: 'corner-door', x: 1.2, z: -1.2, width: 1, height: 2.1, thickness: 0.2, axis: 'x' }],
  };
  const g = makeHeadlessGame({ input, map });
  const door = g.doors.byId('corner-door');
  assert.ok(door);

  assert.equal(g.doors.target(g.player), null, 'center eye line of sight is blocked');
  input.hold('lean-right');
  run(g, 0.8);
  const pose = g.player.cameraPose(1);
  assert.ok(Math.abs(g.player.lean - 1) < 0.01);
  assert.ok(pose.x > 0.3, `leaned eye shifted to x=${pose.x}`);
  assert.equal(g.doors.target(g.player), door, 'leaned eye sees around the corner');

  const legacy = {
    pos: g.player.pos,
    eye: g.player.eye,
    yaw: g.player.yaw,
    pitch: g.player.pitch,
    height: () => g.player.height(),
  };
  assert.equal(g.doors.target(legacy), null, 'double without cameraPose stays on the center eye');
});
