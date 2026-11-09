import { test } from 'node:test';
import assert from 'node:assert/strict';
import { controls } from '../src/config/controls.js';
import { findBindingConflicts, resolveBindings } from '../src/settings/bindings.js';
import { createSettings } from '../src/settings/settings.js';

test('resolves independent copies of defaults and action overrides, including empty lists', () => {
  assert.deepEqual(resolveBindings(), controls);
  assert.deepEqual(findBindingConflicts(resolveBindings()), []);
  const overrides = { reload: ['KeyT', 'KeyT'], fire: [], unknown: ['KeyG'] };
  const resolved = resolveBindings(overrides);
  assert.deepEqual(resolved.reload, ['KeyT']);
  assert.deepEqual(resolved.fire, []);
  assert.deepEqual(resolved['slow-walk'], controls['slow-walk']);
  assert.equal(Object.hasOwn(resolved, 'unknown'), false);
  resolved.reload.push('KeyZ');
  resolved['slow-walk'].length = 0;
  assert.deepEqual(overrides.reload, ['KeyT', 'KeyT']);
  assert.notEqual(controls['slow-walk'].length, 0);
});

test('reports overrides that collide with defaults or other overrides, once per code', () => {
  const bindings = resolveBindings({
    fire: ['KeyR'], crouch: ['KeyT'], interact: ['KeyT'], 'lean-left': ['KeyR'],
  });
  assert.deepEqual(findBindingConflicts(bindings), [
    { code: 'KeyR', actions: ['fire', 'reload', 'lean-left'] },
    { code: 'KeyT', actions: ['interact', 'crouch'] },
  ]);
  assert.deepEqual(findBindingConflicts({ vault: ['Space', 'Space'] }), []);
});

test('rejects conflicting saves, accepts an atomic swap, and resets only bindings', () => {
  let saved;
  const storage = { getItem: () => saved ?? null, setItem: (_, value) => { saved = value; } };
  const settings = createSettings(storage);
  settings.updateSettings({ invertY: true, keybindings: { reload: ['KeyT'] } });
  const before = saved;
  assert.throws(() => settings.updateSettings({ keybindings: { fire: ['KeyR'] } }), /KeyR/);
  assert.equal(saved, before);

  const swapped = settings.updateSettings({ keybindings: { fire: ['KeyR'], reload: ['Mouse0'] } });
  assert.deepEqual(findBindingConflicts(resolveBindings(swapped.keybindings)), []);
  assert.deepEqual(settings.resetBindings().keybindings, {});
  assert.deepEqual(resolveBindings(settings.getSettings().keybindings), controls);
  assert.equal(settings.getSettings().invertY, true);
});

test('a conflicting stored map falls back to defaults while keeping other settings', () => {
  const settings = createSettings({
    getItem: () => JSON.stringify({ invertY: true, keybindings: { fire: ['KeyR'] } }),
  });
  assert.deepEqual(settings.getSettings().keybindings, {});
  assert.equal(settings.getSettings().invertY, true);
});
