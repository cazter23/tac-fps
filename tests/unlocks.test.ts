import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progression } from '../src/config/progression.ts';
import { awardDebrief, createProfile } from '../src/progression/profile.ts';
import { awardOperationUnlocks, unlockGear, unmetOperationRequirements } from '../src/progression/unlocks.ts';
import type { DebriefResult, ProgressionState } from '../src/types/index.ts';

const fresh = (): ProgressionState => structuredClone(progression.startingProfile);

function finish(state: ProgressionState, missionId: string, overrides: Partial<DebriefResult> = {}): ProgressionState {
  return awardDebrief(state, {
    missionId, outcome: 'success', timeSeconds: 0, shotsFired: 0, hits: 0, accuracy: 0,
    objectiveClean: true, civiliansKilled: 0, currencyEarned: 350,
    ...overrides,
  });
}

test('successful ops earn distinct gear and perk awards after the tier updates', () => {
  const before = fresh();
  const failed = finish(before, 'rescue-01', { outcome: 'failed' });
  assert.deepEqual(failed.unlockedGear, before.unlockedGear);
  assert.deepEqual(failed.unlockedPerks, before.unlockedPerks);

  const messy = finish(before, 'rescue-01', { objectiveClean: false });
  assert.deepEqual(messy.unlockedGear, [...before.unlockedGear, 'flashbang']);
  assert.deepEqual(messy.unlockedPerks, ['quick-peek']);

  const clean = finish(messy, 'rescue-01');
  assert.deepEqual(clean.unlockedGear, [...messy.unlockedGear, 'smoke-grenade']);
  assert.deepEqual(clean.unlockedPerks, [...messy.unlockedPerks, 'hold-breath']);
  assert.equal(clean.tierUnlocked, 2);
  assert.equal(clean.currency, 700);

  const second = finish(clean, 'intel-01', { objectiveClean: false });
  assert.deepEqual(second.unlockedGear, [...clean.unlockedGear, 'breaching-charge']);
  assert.deepEqual(second.unlockedPerks, [...clean.unlockedPerks, 'stun-kick']);
  const all = finish(second, 'intel-01');
  assert.deepEqual(all.unlockedPerks, [...second.unlockedPerks, 'steady-peek']);

  const replay = finish(all, 'intel-01');
  assert.deepEqual(replay.unlockedGear, all.unlockedGear);
  assert.deepEqual(replay.unlockedPerks, all.unlockedPerks);
  assert.strictEqual(awardOperationUnlocks(replay), replay);
  assert.strictEqual(unlockGear(replay, 'breaching-charge'), replay);
  assert.deepEqual(before, fresh());
});

test('old saves receive milestone awards without duplicating prior purchases', () => {
  const bought = unlockGear({ ...fresh(), currency: 500 }, 'flashbang');
  const saved = {
    ...bought,
    completedOps: [{ missionId: 'rescue-01', bestScore: 350, cleanClear: true }],
    tierUnlocked: 2,
    reputation: 3,
  };
  const loaded = createProfile({ getItem: () => JSON.stringify(saved), setItem: () => {} }).load();
  assert.deepEqual(loaded.unlockedGear, [...bought.unlockedGear, 'smoke-grenade']);
  assert.deepEqual(loaded.unlockedPerks, ['hold-breath', 'quick-peek']);
  assert.equal(loaded.currency, bought.currency);
});

test('requirement messages and awards use distinct counts and the configured tier', () => {
  const op = { missionId: 'rescue-01', bestScore: 350, cleanClear: true };
  const state = { ...fresh(), completedOps: [op, op] };
  assert.deepEqual(unmetOperationRequirements(state, progression.perks['steady-peek']), [
    'Complete 2 distinct ops (1/2)', 'Reach tier 2', 'Clear 2 distinct ops cleanly (1/2)',
  ]);
  const tierBlocked = { ...state, completedOps: [op, { ...op, missionId: 'intel-01' }] };
  assert.equal(awardOperationUnlocks(tierBlocked).unlockedPerks.includes('steady-peek'), false);
});
