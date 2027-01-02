// Weapon rules: fire selector, cadence, magazines + reload, recoil climb, and that a shot
// hits the wall. Recoil *amounts* are feel (tuned by playing); here we only check the
// rules: strings climb more than separated shots, and some climb is permanent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/index.ts';
import type { Game, GameConfig } from '../src/game/createGame.ts';
import type { EventMap } from '../src/types/index.ts';
import type { WeaponState } from '../src/weapons/weaponState.ts';
import { makeHeadlessGame, createScriptedInput, run, step, testMap, type ScriptedInput } from './helpers/headlessGame.ts';

function setup(weaponId?: keyof typeof config.weapons) {
  const input = createScriptedInput();
  const cfg: GameConfig = weaponId ? ({ ...config, defaultWeaponId: weaponId } as GameConfig) : config;
  const map = testMap({ walls: [{ x1: -10, z1: -6, x2: 10, z2: -6, height: 3, thickness: 0.2 }] });
  const g = makeHeadlessGame({ config: cfg, input, map });
  const shots: EventMap['shot-fired'][] = [];
  const hits: EventMap['shot-hit'][] = [];
  g.events.on('shot-fired', (e) => shots.push(e));
  g.events.on('shot-hit', (e) => hits.push(e));
  return { g, input, w: g.weapon, shots, hits };
}

function toAuto({ g, input, w }: { g: Game; input: ScriptedInput; w: WeaponState }): void {
  input.tap('fire-mode');
  step(g, 1);
  assert.equal(w.mode, 'auto');
}

test('rifle starts on semi: holding the trigger fires one shot', () => {
  const { g, input, w, shots } = setup('rifle-basic');
  assert.equal(w.mode, 'semi');
  input.hold('fire');
  run(g, 1);
  assert.equal(shots.length, 1);
});

test('selector to auto: holding the trigger fires at the configured rate; pistol has no auto', () => {
  const s = setup('rifle-basic');
  toAuto(s);
  s.input.hold('fire');
  run(s.g, 1);
  assert.equal(s.shots.length, s.w.def.fireRate / 60);

  const pistol = setup('pistol-basic');
  pistol.input.tap('fire-mode');
  step(pistol.g, 1);
  assert.equal(pistol.w.mode, 'semi');
});

test('semi fire: one shot per press', () => {
  const { g, input, shots } = setup('pistol-basic');
  input.hold('fire');
  run(g, 1);
  input.release('fire');
  step(g, 30);
  input.hold('fire');
  step(g, 1);
  assert.equal(shots.length, 2);
});

test('empty magazine dry-fires; reload swaps in a full mag and blocks firing meanwhile', () => {
  const s = setup('rifle-basic');
  const { g, input, w, shots } = s;
  let dry = 0;
  g.events.on('dry-fire', () => dry++);
  toAuto(s);
  input.hold('fire');
  run(g, 5);
  assert.equal(shots.length, w.def.magazine);
  input.release('fire');
  step(g, 1);
  input.hold('fire');
  step(g, 1);
  assert.equal(dry, 1);

  input.tap('reload');
  step(g, 1);
  assert.equal(w.reloading(), true);
  run(g, w.def.reloadSeconds - 0.1);
  assert.equal(shots.length, w.def.magazine, 'cannot fire while reloading');
  run(g, 0.2);
  assert.equal(w.reloading(), false);
  assert.equal(w.mags.length, w.def.spareMags - 1, 'the empty mag was dropped');
  assert.ok(shots.length > w.def.magazine, 'firing again');
});

test('reloading a partial mag keeps it; ammo runs out when the mags do', () => {
  const s = setup('rifle-basic');
  const { g, input, w } = s;
  toAuto(s);
  input.hold('fire');
  step(g, 6 * 10);                        // 10 rounds at 600 rpm
  input.release('fire');
  run(g, 0.5);
  assert.equal(w.ammo, w.def.magazine - 10);
  input.tap('reload');
  run(g, w.def.reloadSeconds + 0.1);
  assert.equal(w.ammo, w.def.magazine);
  assert.ok(w.mags.includes(w.def.magazine - 10), 'partial mag back in the pouch');
  assert.equal(w.reserve(), (w.def.spareMags - 1) * w.def.magazine + (w.def.magazine - 10));

  // Burn everything.
  const total = w.ammo + w.reserve();
  input.hold('fire');
  for (let i = 0; i < 20; i++) {
    run(g, 4);
    input.tap('reload');
    run(g, w.def.reloadSeconds + 0.1);
  }
  assert.equal(s.shots.length, 10 + total);
  assert.equal(w.ammo + w.reserve(), 0);
});

test('a long string climbs more than the same rounds fired as spaced shots, and some climb stays', () => {
  const string = setup('rifle-basic');
  toAuto(string);
  string.input.hold('fire');
  step(string.g, 6 * 10);
  string.input.release('fire');
  run(string.g, 2);                       // let the recoverable part settle

  const spaced = setup('rifle-basic');
  for (let i = 0; i < 10; i++) {
    spaced.input.tap('fire');
    run(spaced.g, 0.5);
  }
  run(spaced.g, 2);

  assert.equal(string.shots.length, 10);
  assert.equal(spaced.shots.length, 10);
  const climbString = string.g.player.pitch;
  const climbSpaced = spaced.g.player.pitch;
  assert.ok(climbSpaced > 0, 'some climb is permanent');
  assert.ok(climbString > climbSpaced * 1.5, `string ${climbString} vs spaced ${climbSpaced}`);
  assert.ok(Math.abs(string.g.recoil.pitch) < 1e-3, 'recoverable part settled');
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

test('automatic fire carries fractional ticks at 650 RPM and resumes promptly after idle', () => {
  const cfg = structuredClone(config);
  const rpm = cfg.weapons[cfg.defaultWeaponId as keyof typeof cfg.weapons].fireRate = 650;
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, input, map: testMap() });
  const times: number[] = [];
  g.events.on('shot-fired', () => times.push(g.time));
  toAuto({ g, input, w: g.weapon });
  input.hold('fire');
  run(g, 2);
  assert.ok(times.length >= 20);
  const ideal = (times.length - 1) * 60 / rpm;
  const lastShot = times.at(-1);
  assert.ok(lastShot !== undefined);
  assert.ok(Math.abs(lastShot - times[0] - ideal) <= g.dt);
  input.release('fire');
  run(g, 1);
  input.hold('fire');
  const resumed = g.time;
  step(g);
  assert.equal(times.at(-1), resumed);
});
