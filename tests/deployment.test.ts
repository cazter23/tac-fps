import assert from 'node:assert/strict';
import test from 'node:test';
import { createDeploymentStore, settleDeployment } from '../src/mission/deployment.ts';
import { createProfile } from '../src/progression/profile.ts';
import { starterLoadout } from '../src/config/loadout.ts';
import type { ContractOffer, DebriefResult, StorageAdapter } from '../src/types/index.ts';

test('a saved result survives a failed profile write and pays exactly once on retry', () => {
  const saved = new Map<string, string>();
  let failWrites = false;
  const storage: StorageAdapter = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem(key: string, value: string) {
      if (failWrites) throw new Error('disk full');
      saved.set(key, value);
    },
  };
  const store = createDeploymentStore(storage);
  const contract: ContractOffer = {
    id: 'rescue', missionId: 'graybox-dev', faction: 'government', client: 'Rescue Client',
    pay: { base: 500 },
    terms: { summary: 'Payment on delivery.', payment: 'on-delivery', payoutRisk: false },
    settlement: { deduction: 0, withholdCleanBonus: false },
    intelQuality: 'reliable',
    support: [],
  };
  store.start({
    contract, insertionId: 'east', loadout: starterLoadout,
    briefing: [], truth: { estimatedEnemies: 0, patrolSchedules: [] },
  }, 'run-1');
  assert.equal(createDeploymentStore(storage).read()?.insertionId, 'east');
  const result: DebriefResult = {
    missionId: contract.missionId, outcome: 'success', timeSeconds: 0, shotsFired: 0, hits: 0, accuracy: 0,
    currencyEarned: 100, civiliansKilled: 0, objectiveClean: true, strictGhost: true,
  };
  store.finish('run-1', result);
  store.finish('run-1', { ...result, outcome: 'failed' });
  const profile = createProfile(storage);
  const before = profile.load().currency;
  failWrites = true;
  assert.throws(() => settleDeployment(profile, store.read()!), /disk full/);
  assert.equal(profile.load().currency, before);
  failWrites = false;
  const settled = settleDeployment(profile, store.read()!);
  assert.equal(settled.invoice.total, 800);
  assert.equal(settled.profile.currency, before + 800);
  assert.deepEqual(settleDeployment(createProfile(storage), store.read()!).invoice, settled.invoice);
  assert.equal(profile.load().currency, before + 800);
  assert.equal(profile.load().career.runs, 1);
  assert.equal(profile.load().reputation, 3);
  assert.equal(profile.load().contractHistory.length, 1);
  assert.equal(profile.load().contractHistory[0].invoice.total, 800);
});
