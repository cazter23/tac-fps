import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progression } from '../src/config/progression.js';
import { createProfile } from '../src/progression/profile.js';
import { createSettings } from '../src/settings/settings.js';

const { startingProfile, storageKey } = progression;

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

const v1 = {
  version: 1,
  currency: 350,
  unlockedGear: ['rifle-basic', 'pistol-basic'],
  unlockedPerks: [],
  completedOps: [{ missionId: 'rescue-01', bestScore: 350, cleanClear: true }],
  tierUnlocked: 2,
};

test('v2, v1 and unversioned saves migrate forward while preserving earned progress', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  const { version, ...legacy } = v1;
  for (const old of [{ ...v1, version: 2 }, v1, legacy]) {
    const raw = JSON.stringify(old);
    storage.setItem(storageKey, raw);
    const migrated = profile.load();
    assert.equal(migrated.version, 3);
    assert.deepEqual(migrated.factionTrust, startingProfile.factionTrust);
    assert.equal(migrated.currency, v1.currency);
    assert.equal(migrated.tierUnlocked, v1.tierUnlocked);
    assert.deepEqual(migrated.completedOps, v1.completedOps);
    assert.ok(migrated.unlockedGear.includes('flashbang'));
    assert.equal(storage.getItem(storageKey), raw);
    profile.save(migrated);
    assert.equal(JSON.parse(storage.getItem(storageKey)).version, 3);
    assert.deepEqual(profile.load(), migrated);
  }
});

test('JSON export and import round-trip progress and migrate a v1 backup', () => {
  const from = createProfile(memoryStorage());
  const to = createProfile(memoryStorage());
  const state = from.importJson(JSON.stringify(v1));
  assert.equal(state.version, startingProfile.version);
  const backup = from.exportJson();
  assert.equal(JSON.parse(backup).currency, v1.currency);
  assert.deepEqual(to.importJson(backup), state);
  assert.deepEqual(to.load(), state);
});

test('corrupt or unsupported stored profiles fall back safely and invalid imports leave saves intact', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  const invalid = [
    '{broken', 'null', '[]',
    JSON.stringify({ ...v1, version: '1' }),
    JSON.stringify({ ...v1, version: 0 }),
    JSON.stringify({ ...v1, version: null }),
    JSON.stringify({ ...v1, version: startingProfile.version + 1 }),
  ];
  for (const raw of invalid) {
    storage.setItem(storageKey, raw);
    assert.deepEqual(profile.load(), startingProfile);
    assert.equal(storage.getItem(storageKey), raw);
  }

  const previous = profile.importJson(JSON.stringify(v1));
  for (const raw of [...invalid, '{"currency":42}', JSON.stringify({ ...v1, completedOps: [null] })]) {
    assert.throws(() => profile.importJson(raw));
    assert.deepEqual(profile.load(), previous);
  }
});

test('reset replaces progress with starting values and preserves preferences', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  const settings = createSettings(storage);
  profile.importJson(JSON.stringify(v1));
  settings.updateSettings({ invertY: true, keybindings: { reload: ['KeyT'] } });
  assert.deepEqual(profile.reset(), startingProfile);
  assert.deepEqual(profile.load(), startingProfile);
  assert.equal(settings.getSettings().invertY, true);
  assert.deepEqual(settings.getSettings().keybindings, { reload: ['KeyT'] });
});

test('failed imports and resets propagate write errors while leaving the saved profile intact', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  const previous = profile.importJson(JSON.stringify(v1));
  const blocked = createProfile({ ...storage, setItem() { throw new Error('full'); } });
  assert.throws(() => blocked.importJson(JSON.stringify(startingProfile)), /full/);
  assert.throws(() => blocked.reset(), /full/);
  assert.deepEqual(blocked.load(), previous);
});
