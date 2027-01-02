import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progression } from '../src/config/progression.ts';
import { settingsConfig } from '../src/config/settings.ts';
import { createProfile } from '../src/progression/profile.ts';
import { createSettings } from '../src/settings/settings.ts';
import type { Settings, StorageAdapter } from '../src/types/index.ts';

function memoryStorage(): StorageAdapter {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

test('settings provide fresh defaults for missing, malformed or unreadable storage', () => {
  const storage = memoryStorage();
  const settings = createSettings(storage);
  const fresh = settings.getSettings();
  assert.deepEqual<Settings>(fresh, settingsConfig.defaults);
  fresh.keybindings.fire = ['KeyZ'];
  assert.deepEqual(settings.getSettings(), settingsConfig.defaults);

  storage.setItem(settingsConfig.storageKey, '{broken');
  assert.deepEqual(settings.getSettings(), settingsConfig.defaults);
  const blocked = createSettings({ getItem() { throw new Error('blocked'); }, setItem() {} });
  assert.deepEqual(blocked.getSettings(), settingsConfig.defaults);
});

test('settings clamp numbers and reject wrong types, unknown fields and invalid bindings', () => {
  const storage = memoryStorage();
  const settings = createSettings(storage);
  const { defaults, sliders } = settingsConfig;
  storage.setItem(settingsConfig.storageKey, JSON.stringify({
    mouseSensitivity: -4, fov: 360, volume: '0.25', invertY: 1,
    leanMode: 'toggle', crouchMode: 'always', stray: true,
    keybindings: {
      fire: ['Mouse1', 'Mouse1'], reload: [''], crouch: ['Escape'],
      interact: ['Mouse9'], vault: 'Space', unknown: ['KeyG'],
    },
  }));

  assert.deepEqual(settings.getSettings(), {
    ...defaults,
    mouseSensitivity: sliders.mouseSensitivity.min,
    fov: sliders.fov.max,
    leanMode: 'toggle',
    keybindings: { fire: ['Mouse1'] },
  });
  assert.equal(settings.updateSettings({ mouseSensitivity: Infinity }).mouseSensitivity, defaults.mouseSensitivity);
  assert.equal(settings.updateSettings({ volume: -1 }).volume, sliders.volume.min);
});

test('partial updates persist independently of profile data and copy binding lists', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  const progress = { ...progression.startingProfile, currency: 25 };
  profile.save(progress);

  const settings = createSettings(storage);
  const keybindings = { reload: ['KeyT'] };
  settings.updateSettings({ invertY: true, keybindings });
  keybindings.reload.push('KeyY');
  settings.updateSettings({ volume: 0.35, crouchMode: 'hold' });

  assert.deepEqual(createSettings(storage).getSettings(), {
    ...settingsConfig.defaults, invertY: true, crouchMode: 'hold',
    volume: 0.35, keybindings: { reload: ['KeyT'] },
  });
  assert.deepEqual(profile.load(), progress);
});

test('older settings keep master volume and gain independent effects and ambience defaults', () => {
  const storage = memoryStorage();
  storage.setItem(settingsConfig.storageKey, JSON.stringify({ volume: 0.35 }));
  const settings = createSettings(storage);
  const { volume, effectsVolume, ambienceVolume } = settings.getSettings();
  assert.deepEqual({ volume, effectsVolume, ambienceVolume }, {
    volume: 0.35, effectsVolume: 1, ambienceVolume: 1,
  });
  settings.updateSettings({ effectsVolume: 0.4, ambienceVolume: 0 });
  assert.deepEqual(createSettings(storage).getSettings(), {
    ...settingsConfig.defaults, volume: 0.35, effectsVolume: 0.4, ambienceVolume: 0,
  });
});

test('settings write failures propagate without reporting a saved change', () => {
  const storage = memoryStorage();
  const settings = createSettings(storage);
  settings.updateSettings({ volume: 0.5 });
  const blocked = createSettings({ ...storage, setItem() { throw new Error('full'); } });
  assert.throws(() => blocked.updateSettings({ volume: 0 }), /full/);
  assert.equal(blocked.getSettings().volume, 0.5);
});
