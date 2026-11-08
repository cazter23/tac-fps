// Weapon rules: fire cadence, semi vs auto, ammo, reload, and that a shot hits the wall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/index.js';
import { makeHeadlessGame, createScriptedInput, run, step, testMap } from './helpers/headlessGame.js';

function setup(weaponId) {
  const input = createScriptedInput();
  const cfg = weaponId ? { ...config, defaultWeaponId: weaponId } : config;
  const map = testMap({ walls: [{ x1: -10, z1: -6, x2: 10, z2: -6, height: 3, thickness: 0.2 }] });
  const g = makeHeadlessGame({ config: cfg, input, map });
  const shots = [];
  const hits = [];
  g.events.on('shot-fired', (e) => shots.push(e));
  g.events.on('shot-hit', (e) => hits.push(e));
  return { g, input, w: g.weapon, shots, hits };
}

test('auto fire: holding the trigger fires at the configured rate', () => {
  const { g, input, w, shots } = setup('rifle-basic');
  input.hold('fire');
  run(g, 1);
  assert.equal(shots.length, w.def.fireRate / 60);
  assert.equal(w.ammo, w.def.magazine - shots.length);
});

test('semi fire: one shot per press', () => {
  const { g, input, shots } = setup('pistol-basic');
  input.hold('fire');
  run(g, 1);
  assert.equal(shots.length, 1);
  input.release('fire');
  step(g, 30);
  input.hold('fire');
  step(g, 1);
  assert.equal(shots.length, 2);
});

test('empty magazine: no shots, dry-fire; reload refills after reloadSeconds', () => {
  const { g, input, w, shots } = setup('rifle-basic');
  let dry = 0;
  g.events.on('dry-fire', () => dry++);
  input.hold('fire');
  run(g, 5);
  assert.equal(shots.length, w.def.magazine);
  assert.equal(w.ammo, 0);
  input.release('fire');
  step(g, 1);
  input.hold('fire');
  step(g, 1);
  assert.equal(dry, 1);
  input.release('fire');

  input.tap('reload');
  step(g, 1);
  assert.equal(w.reloading(), true);
  input.hold('fire');
  run(g, w.def.reloadSeconds - 0.1);
  assert.equal(shots.length, w.def.magazine, 'cannot fire while reloading');
  assert.equal(w.ammo, 0);
  run(g, 0.2);
  assert.equal(w.reloading(), false);
  assert.ok(w.ammo > 0 && shots.length > w.def.magazine, 'refilled and firing again');
});

test('a shot straight ahead hits the wall, facing back at the shooter', () => {
  const { g, input, hits } = setup();
  input.tap('fire');
  step(g, 1);
  assert.equal(hits.length, 1);
  const eye = g.player.stats.body.standEye;
  assert.ok(Math.abs(hits[0].point.z - -5.9) < 1e-6);
  assert.ok(Math.abs(hits[0].point.y - eye) < 1e-6);
  assert.deepEqual(hits[0].normal, { x: 0, y: 0, z: 1 });
  assert.equal(hits[0].kind, 'wall');
});
