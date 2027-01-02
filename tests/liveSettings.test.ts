import assert from 'node:assert/strict';
import test from 'node:test';
import { createInput } from '../src/core/input.ts';
import { settingsConfig } from '../src/config/settings.ts';
import type { Settings } from '../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, run, step, testMap } from './helpers/headlessGame.ts';

test('changing saved look and stance modes applies to the current controller', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ input, map: testMap() });
  const settings: Settings = { ...settingsConfig.defaults, mouseSensitivity: 0.004, invertY: true,
    leanMode: 'toggle', crouchMode: 'hold' };
  g.player.applySettings(settings);
  g.look(10, 10);
  assert.equal(g.player.yaw, -0.04);
  assert.equal(g.player.pitch, 0.04);

  input.hold('crouch');
  step(g);
  assert.equal(g.player.crouched, true);
  input.release('crouch');
  step(g);
  assert.equal(g.player.crouched, false);

  input.tap('lean-left');
  run(g, 0.5);
  assert.ok(g.player.lean < -0.9);
  input.tap('lean-right');
  run(g, 0.5);
  assert.ok(g.player.lean > 0.9);
  input.tap('lean-right');
  run(g, 0.5);
  assert.ok(Math.abs(g.player.lean) < 0.01);

  g.player.applySettings({ ...settings, leanMode: 'hold', crouchMode: 'toggle' });
  input.tap('crouch');
  input.hold('lean-right');
  run(g, 0.5);
  assert.equal(g.player.crouched, true);
  assert.ok(g.player.lean > 0.9);
  input.release('lean-right');
  run(g, 0.5);
  assert.ok(Math.abs(g.player.lean) < 0.01);
});

test('rebinding releases previously held buttons and applies the new code immediately', () => {
  const input = createInput({ reload: ['KeyR'] });
  const target = new EventTarget();
  input.attach(target);
  const press = (code: string): boolean => target.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  press('KeyR');
  assert.equal(input.actionPressed('reload'), true);
  input.setBindings({ reload: ['KeyT'], interact: ['KeyR'] });
  assert.equal(input.actionDown('reload'), false);
  assert.equal(input.actionDown('interact'), false);
  press('KeyT');
  assert.equal(input.actionPressed('reload'), true);
});
