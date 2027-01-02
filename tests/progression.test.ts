import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progression } from '../src/config/progression.ts';
import { currencyFor } from '../src/progression/currency.ts';
import { awardDebrief, createProfile } from '../src/progression/profile.ts';
import { canAccessMission, unlockGear } from '../src/progression/unlocks.ts';
import { hasPerk, unlockPerk } from '../src/progression/perks.ts';
import type { DebriefResult, MissionData, ProgressionState, StorageAdapter } from '../src/types/index.ts';
import { asInvalid } from './helpers/typing.ts';

function memoryStorage(): StorageAdapter {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

const fresh = (): ProgressionState => createProfile(memoryStorage()).load();
const missionTier = (difficulty: number): MissionData => asInvalid<MissionData>({ difficulty });

const debrief = (overrides: Partial<DebriefResult> = {}): DebriefResult => ({
  missionId: 'rescue-01',
  outcome: 'success',
  timeSeconds: 214,
  shotsFired: 41,
  hits: 33,
  accuracy: 33 / 41,
  civiliansKilled: 0,
  objectiveClean: true,
  currencyEarned: 350,
  ...overrides,
});

test('new profiles get isolated starting gear and can only access starting-tier missions', () => {
  const state = fresh();
  assert.deepEqual(state, progression.startingProfile);
  state.unlockedGear.push('extra');
  assert.deepEqual(fresh().unlockedGear, ['rifle-basic', 'pistol-basic']);
  assert.equal(canAccessMission(state, missionTier(1)), true);
  assert.equal(canAccessMission(state, missionTier(2)), false);
});

test('purchases require the tier and price, charge exactly once, and preserve the input', () => {
  const gearId = 'breaching-charge';
  const { cost, tier } = progression.gear[gearId];
  const lowTier = { ...fresh(), currency: cost };
  assert.strictEqual(unlockGear(lowTier, gearId), lowTier);

  const state = { ...lowTier, tierUnlocked: tier };
  const broke = { ...state, currency: cost - 1 };
  assert.strictEqual(unlockGear(broke, gearId), broke);
  assert.strictEqual(unlockGear(state, 'toString'), state);
  assert.strictEqual(unlockGear(state, 'rifle-basic'), state);

  const bought = unlockGear(state, gearId);
  assert.equal(bought.currency, 0);
  assert.deepEqual(bought.unlockedGear, [...state.unlockedGear, gearId]);
  assert.equal(state.currency, cost);
  assert.strictEqual(unlockGear(bought, gearId), bought);
});

test('perks use the same purchase gates and are tracked independently of gear', () => {
  const perkId = 'stun-kick';
  const { cost, tier } = progression.perks[perkId];
  const lowTier = { ...fresh(), currency: cost };
  const broke = { ...lowTier, currency: cost - 1, tierUnlocked: tier };
  assert.strictEqual(unlockPerk(lowTier, perkId), lowTier);
  assert.strictEqual(unlockPerk(broke, perkId), broke);

  const state = { ...lowTier, tierUnlocked: tier };
  const bought = unlockPerk(state, perkId);
  assert.equal(bought.currency, 0);
  assert.equal(hasPerk(bought, perkId), true);
  assert.equal(hasPerk(state, perkId), false);
  assert.strictEqual(unlockPerk(bought, perkId), bought);
  assert.strictEqual(bought.unlockedGear, state.unlockedGear);
});

test('a failed op pays its debrief award and leaves completion and tier untouched', () => {
  const before = fresh();
  const result = debrief({ outcome: 'failed', currencyEarned: 25 });
  const after = awardDebrief(before, result);
  assert.equal(after.currency, before.currency + 25);
  assert.deepEqual(after.completedOps, []);
  assert.equal(after.tierUnlocked, before.tierUnlocked);
  assert.throws(() => currencyFor(debrief({ currencyEarned: -1 })), RangeError);
});

test('successful replays keep the best score and any clean clear without counting twice', () => {
  const before = fresh();
  const messy = debrief({ civiliansKilled: 1, objectiveClean: false });
  const first = awardDebrief(before, messy);
  assert.deepEqual(first.completedOps, [{ missionId: messy.missionId, bestScore: 350, cleanClear: false }]);
  assert.equal(first.tierUnlocked, before.tierUnlocked);

  const clean = awardDebrief(first, debrief({ currencyEarned: 100 }));
  assert.equal(clean.tierUnlocked, 2);
  const replay = awardDebrief(clean, messy);
  assert.deepEqual(replay.completedOps, [{ missionId: messy.missionId, bestScore: 350, cleanClear: true }]);
  assert.equal(replay.currency, 800);
  assert.equal(replay.tierUnlocked, 2);
  assert.deepEqual(before.completedOps, []);
});

test('tier gates count reputation from replays and never revoke access on failure', () => {
  let state = awardDebrief(fresh(), debrief({ ghost: true }));
  state = awardDebrief(state, debrief({ ghost: true }));
  assert.equal(canAccessMission(state, missionTier(3)), false);
  state = awardDebrief(state, debrief({ ghost: true }));
  assert.equal(canAccessMission(state, missionTier(3)), true);
  assert.equal(state.completedOps.length, 1);
  state = awardDebrief(state, debrief({ outcome: 'failed', objectiveClean: false }));
  assert.equal(state.tierUnlocked, 3);
});

test('profile round-trips through injected storage and recovers incomplete or corrupt saves', () => {
  const storage = memoryStorage();
  const { storageKey } = progression;
  const earned = awardDebrief(fresh(), debrief());
  createProfile(storage).save(earned);
  assert.deepEqual(createProfile(storage).load(), earned);

  storage.setItem(storageKey, '{"currency":42,"unlockedPerks":null}');
  assert.deepEqual(createProfile(storage).load(), { ...fresh(), currency: 42 });
  storage.setItem(storageKey, '{broken');
  assert.deepEqual(createProfile(storage).load(), fresh());
  assert.deepEqual(createProfile({ getItem() { throw new Error('storage blocked'); }, setItem() {} }).load(), fresh());
});
