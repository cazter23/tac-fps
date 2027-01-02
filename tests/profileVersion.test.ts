import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progression } from '../src/config/progression.ts';
import { createProfile } from '../src/progression/profile.ts';
import { createSettings } from '../src/settings/settings.ts';
import type { ProgressionState, StorageAdapter } from '../src/types/index.ts';
import { asInvalid } from './helpers/typing.ts';

const { startingProfile, storageKey } = progression;

function memoryStorage(): StorageAdapter {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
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

test('v4, v3, v2, v1 and unversioned saves migrate forward while preserving earned progress', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  const { version, ...legacy } = v1;
  const v3 = { ...v1, version: 3, factionTrust: startingProfile.factionTrust };
  for (const old of [{ ...v3, version: 4 }, v3, { ...v1, version: 2 }, v1, legacy]) {
    const raw = JSON.stringify(old);
    storage.setItem(storageKey, raw);
    const migrated = profile.load();
    assert.equal(migrated.version, 5);
    assert.deepEqual(migrated.factionTrust, startingProfile.factionTrust);
    assert.equal(migrated.currency, v1.currency);
    assert.equal(migrated.tierUnlocked, v1.tierUnlocked);
    assert.deepEqual(migrated.completedOps, v1.completedOps);
    assert.ok(migrated.unlockedGear.includes('flashbang'));
    assert.equal(storage.getItem(storageKey), raw);
    profile.save(migrated);
    assert.equal((JSON.parse(storage.getItem(storageKey)!) as { version: number }).version, 5);
    assert.deepEqual(profile.load(), migrated);
  }
});

test('v3 intel bundles migrate without charging or changing their reports', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  const contractId = 'ledger-offer';
  const legacy = {
    id: contractId + '-intel', contractId, faction: 'underworld', price: 60,
    estimatedEnemies: 4, floorPlanId: 'outdated', targetLocation: 'Dispatch office',
    patrolSchedules: [{ guardId: 'patrol-1', patrolRoute: [{ x: 0, z: 0 }] }],
  };
  const v3 = { ...startingProfile, version: 3, currency: 140, purchasedIntel: { [contractId]: legacy } };
  const raw = JSON.stringify(v3);
  storage.setItem(storageKey, raw);
  const migrated = profile.load();
  const [guards, patrols, floor, objective] = migrated.purchasedIntel[contractId];
  assert.deepEqual([guards.kind, patrols.kind, floor.kind, objective.kind],
    ['guards', 'patrols', 'floor-plan', 'objective']);
  assert.equal(guards.estimatedEnemies, 4);
  assert.deepEqual(patrols.patrolSchedules, legacy.patrolSchedules);
  assert.equal(floor.floorPlanId, 'outdated');
  assert.equal(objective.targetLocation, 'Dispatch office');
  assert.equal([guards, patrols, floor, objective].reduce((sum, entry) => sum + entry.price, 0), 60);
  assert.equal(migrated.currency, 140);
  assert.equal(storage.getItem(storageKey), raw);
  assert.deepEqual(profile.importJson(raw), migrated);
  assert.deepEqual(profile.load(), migrated);
  assert.throws(() => profile.importJson(JSON.stringify({
    ...migrated, purchasedIntel: { [contractId]: [guards, guards] },
  })), /Invalid inventory data/);
  assert.deepEqual(profile.load(), migrated);
});

test('JSON export and import round-trip progress and migrate a v1 backup', () => {
  const from = createProfile(memoryStorage());
  const to = createProfile(memoryStorage());
  const state = from.importJson(JSON.stringify(v1));
  assert.equal(state.version, startingProfile.version);
  const backup = from.exportJson();
  assert.equal((JSON.parse(backup) as { currency: number }).currency, v1.currency);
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

test('saving a partial profile fills defaults and normalizes fields before writing', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  profile.save(asInvalid<ProgressionState>({ currency: 42, completedOps: [null], tierUnlocked: -1 }));
  const written = JSON.parse(storage.getItem(storageKey)!) as ProgressionState;
  assert.deepEqual(written, { ...startingProfile, currency: 42 });
  assert.deepEqual(profile.load(), written);
});

test('saving v3 data writes migrated valid intel and drops invalid entries', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  const contractId = 'ledger-offer';
  const legacy = { id: contractId + '-intel', contractId, faction: 'underworld', price: 60 };
  const saved = {
    ...startingProfile, version: 3,
    purchasedIntel: { [contractId]: legacy, invalid: { ...legacy, price: -1 } },
  };
  const original = JSON.stringify(saved);
  storage.setItem(storageKey, original);
  assert.throws(() => profile.importJson(original), /Invalid inventory data/);
  assert.equal(storage.getItem(storageKey), original);

  profile.save(asInvalid<ProgressionState>(saved));
  const written = JSON.parse(storage.getItem(storageKey)!) as ProgressionState;
  assert.deepEqual(Object.keys(written.purchasedIntel), [contractId]);
  assert.equal(written.purchasedIntel[contractId].length, 4);
  assert.equal(written.purchasedIntel[contractId].reduce((sum, receipt) => sum + receipt.price, 0), 60);
  assert.deepEqual(profile.load(), written);
});
