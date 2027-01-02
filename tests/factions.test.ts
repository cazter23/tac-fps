import assert from 'node:assert/strict';
import test from 'node:test';
import { factionTrust as rules, progression } from '../src/config/progression.ts';
import { applyMissionToTrust } from '../src/progression/factions.ts';
import { createProfile } from '../src/progression/profile.ts';
import type { ContractOffer, DebriefResult, FactionId, ProgressionState, StorageAdapter } from '../src/types/index.ts';

const fresh = (): ProgressionState => structuredClone(progression.startingProfile);
const clean: DebriefResult = {
  missionId: 'test', outcome: 'success', timeSeconds: 0, shotsFired: 0, hits: 0, accuracy: 0,
  objectiveClean: true, civiliansKilled: 0, currencyEarned: 0,
};
const contractFor = (faction: FactionId): ContractOffer => ({
  id: `contract-${faction}`, client: 'Client', faction, missionId: 'test',
  pay: { base: 500 },
  terms: { summary: 'Payment on delivery.', payment: 'on-delivery', payoutRisk: false },
  intelQuality: 'reliable',
  support: [],
});
const play = (profile: ProgressionState, faction: FactionId, result: Partial<DebriefResult> = clean): ProgressionState =>
  applyMissionToTrust(profile, { ...clean, ...(result.outcome === 'failed' ? { objectiveClean: false } : {}), ...result }, contractFor(faction));

test('trust rewards clean work more and applies faction-specific opposition', () => {
  const before = fresh();
  assert.deepEqual(play(before, 'government').factionTrust, { government: 60, corporate: 40, underworld: 24 });
  assert.deepEqual(play(before, 'underworld', { ...clean, objectiveClean: false }).factionTrust,
    { government: 24, corporate: 40, underworld: 46 });
  assert.deepEqual(play(before, 'corporate').factionTrust, { government: 40, corporate: 60, underworld: 40 });
  assert.deepEqual(before, fresh());
});

test('civilian casualties cost client and government trust and scale up to their caps', () => {
  const before = fresh();
  for (const [civiliansKilled, corporate, government] of [[1, 30, 35], [2, 20, 30], [5, 10, 25]]) {
    assert.deepEqual(play(before, 'corporate', { ...clean, civiliansKilled }).factionTrust,
      { government, corporate, underworld: 40 });
  }
  assert.deepEqual(play(before, 'government', { ...clean, civiliansKilled: 1 }).factionTrust,
    { government: 25, corporate: 40, underworld: 24 });
  assert.deepEqual(play(before, 'underworld', { outcome: 'failed', civiliansKilled: 2 }).factionTrust,
    { government: 30, corporate: 40, underworld: 15 });
});

test('failure hits only the client and trust stays within bounds', () => {
  const before = { ...fresh(), factionTrust: { government: 95, corporate: 40, underworld: 3 } };
  assert.deepEqual(play(before, 'underworld', { outcome: 'failed' }).factionTrust,
    { government: 95, corporate: 40, underworld: 0 });
  assert.deepEqual(play(before, 'government').factionTrust, { government: 100, corporate: 37, underworld: 0 });
});

test('the all-high backstop caps the lowest nonclient with a stable tie break', () => {
  const before = { ...fresh(), factionTrust: { government: 80, corporate: 60, underworld: 80 } };
  assert.deepEqual(play(before, 'corporate').factionTrust, { government: 74, corporate: 80, underworld: 80 });
});

test('Government and Corporate or Corporate and Underworld can reach high trust together', () => {
  for (const client of ['government', 'underworld'] as const) {
    const profile = ([client, 'corporate', client, 'corporate'] as const).reduce((state, faction) => play(state, faction), fresh());
    assert.ok(profile.factionTrust[client] >= rules.high);
    assert.ok(profile.factionTrust.corporate >= rules.high);
  }
});

test('alternating opposing jobs reaches decent trust but never high with both', () => {
  for (const order of [['government', 'underworld'], ['underworld', 'government']] as const) {
    let profile = fresh();
    for (let run = 0; run < 1000; run++) {
      profile = play(profile, order[run % order.length]);
      const { government, underworld } = profile.factionTrust;
      assert.ok(Math.min(government, underworld) < rules.high);
    }
    assert.deepEqual(profile.factionTrust, { government: 68, corporate: 40, underworld: 68 });
    assert.ok(profile.factionTrust.government >= rules.decent);
    assert.ok(profile.factionTrust.underworld >= rules.decent);
  }
});

test('updated trust survives a profile round trip', () => {
  let value: string | null = null;
  const storage: StorageAdapter = { getItem: () => value, setItem: (_key, json) => { value = json; } };
  const profile = createProfile(storage);
  const updated = play(profile.load(), 'corporate');
  profile.save(updated);
  assert.deepEqual(profile.importJson(profile.exportJson()), updated);
});
