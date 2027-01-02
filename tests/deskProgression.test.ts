import assert from 'node:assert/strict';
import test from 'node:test';
import { starterLoadout } from '../src/config/loadout.ts';
import { progression } from '../src/config/progression.ts';
import { purchaseIntel, settleContract } from '../src/progression/economy.ts';
import { quoteIntel } from '../src/progression/intel.ts';
import { awardDebrief, createProfile } from '../src/progression/profile.ts';
import type { ContractOffer, DebriefResult, ProgressionState } from '../src/types/index.ts';

const fresh = (): ProgressionState => structuredClone(progression.startingProfile);
const contract: ContractOffer = {
  id: 'test-offer', missionId: 'test-op', client: 'Test Client', faction: 'government',
  pay: { base: 500 },
  terms: { summary: 'Payment on delivery.', payment: 'on-delivery', payoutRisk: false },
  settlement: { deduction: 0, withholdCleanBonus: false },
  intelQuality: 'reliable',
  support: [],
};
const success: DebriefResult = {
  missionId: contract.missionId, outcome: 'success', timeSeconds: 0, shotsFired: 0, hits: 0, accuracy: 0,
  currencyEarned: 0, objectiveClean: true, civiliansKilled: 0, peakAlert: 'suspicious',
};

test('reputation weights successful contracts by result and crosses both inclusive tier thresholds', () => {
  let state = fresh();
  const cases: Array<[Partial<DebriefResult>, number, number]> = [
    [{ peakAlert: 'alarm' }, 2, 1],
    [{ outcome: 'failed', peakAlert: 'alarm' }, 2, 1],
    [{ civiliansKilled: 1, objectiveClean: false }, 3, 2],
    [{}, 6, 2],
    [{ civiliansKilled: 2, objectiveClean: false }, 7, 2],
    [{ peakAlert: 'alarm' }, 9, 3],
  ];
  for (const [overrides, expectedPoints, expectedTier] of cases) {
    state = awardDebrief(state, { ...success, ...overrides });
    assert.equal(state.reputation, expectedPoints);
    assert.equal(state.tierUnlocked, expectedTier);
  }
  assert.equal(state.completedOps.length, 1);
});

test('v4 import preserves the tier and active intel without creating past settlements', () => {
  const { reputation, intelArchive, contractHistory, preferredLoadout, ...legacy } = fresh();
  const packet = quoteIntel(contract, legacy.factionTrust.government)[0];
  const op = { missionId: contract.missionId, cleanClear: true, bestScore: 80 };
  const storage = new Map<string, string>();
  const profile = createProfile({
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => { storage.set(key, value); },
  });
  const saved = {
    ...legacy, version: 4, tierUnlocked: 3, purchasedIntel: { [contract.id]: [packet] },
    completedOps: [op, op, { ...op, missionId: 'other-op', cleanClear: false }],
  };
  const migrated = profile.importJson(JSON.stringify(saved));
  assert.equal(migrated.reputation, 9);
  assert.equal(migrated.tierUnlocked, 3);
  assert.deepEqual(migrated.intelArchive, [packet]);
  assert.deepEqual(migrated.purchasedIntel, saved.purchasedIntel);
  assert.deepEqual(migrated.contractHistory, []);
  assert.deepEqual(profile.load(), migrated);
  const lowerTier = profile.importJson(JSON.stringify({ ...saved, tierUnlocked: 1 }));
  assert.equal(lowerTier.reputation, 3);
});

test('a purchased intel package remains archived and a settlement records outcome, style and invoice', () => {
  const profile = { ...fresh(), currency: 1000 };
  const packet = quoteIntel(contract, profile.factionTrust.government)[0];
  const purchased = purchaseIntel(profile, contract, packet);
  assert.strictEqual(purchaseIntel(purchased, contract, packet), purchased);
  const settled = settleContract(purchased, success, contract, starterLoadout);
  assert.deepEqual(settled.profile.purchasedIntel, {});
  assert.deepEqual(settled.profile.intelArchive, [packet]);
  assert.deepEqual(settled.profile.contractHistory, [{
    contractId: contract.id, missionId: contract.missionId, client: contract.client, faction: contract.faction,
    outcome: 'success', style: 'ghost', civiliansKilled: 0, newTier: 2,
    invoice: { deposit: 0, balanceDue: 500, total: 500, intelCost: packet.price, net: 500 - packet.price },
  }]);
  assert.equal(purchased.contractHistory.length, 0);
});
