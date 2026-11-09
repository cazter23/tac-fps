import assert from 'node:assert/strict';
import test from 'node:test';
import { factionTrust as rules, progression } from '../src/config/progression.js';
import { applyMissionToTrust } from '../src/progression/factions.js';
import { createProfile } from '../src/progression/profile.js';

const fresh = () => structuredClone(progression.startingProfile);
const clean = { outcome: 'success', objectiveClean: true, civiliansKilled: 0 };
const play = (profile, faction, result = clean) => applyMissionToTrust(profile, result, { faction });

test('trust rewards clean work more and applies faction-specific opposition', () => {
  const before = fresh();
  assert.deepEqual(play(before, 'government').factionTrust, { government: 60, corporate: 40, underworld: 24 });
  assert.deepEqual(play(before, 'underworld', { ...clean, civiliansKilled: 1 }).factionTrust,
    { government: 24, corporate: 40, underworld: 46 });
  assert.deepEqual(play(before, 'corporate').factionTrust, { government: 40, corporate: 60, underworld: 40 });
  assert.deepEqual(before, fresh());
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
  for (const client of ['government', 'underworld']) {
    const profile = [client, 'corporate', client, 'corporate'].reduce((state, faction) => play(state, faction), fresh());
    assert.ok(profile.factionTrust[client] >= rules.high);
    assert.ok(profile.factionTrust.corporate >= rules.high);
  }
});

test('alternating opposing jobs reaches decent trust but never high with both', () => {
  for (const order of [['government', 'underworld'], ['underworld', 'government']]) {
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
  let value;
  const storage = { getItem: () => value, setItem: (_key, json) => { value = json; } };
  const profile = createProfile(storage);
  const updated = play(profile.load(), 'corporate');
  profile.save(updated);
  assert.deepEqual(profile.importJson(profile.exportJson()), updated);
});
