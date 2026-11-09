import assert from 'node:assert/strict';
import test from 'node:test';
import { contractPool, contractRules } from '../src/config/contracts.js';
import { missions } from '../src/config/missions/index.js';
import { progression } from '../src/config/progression.js';
import { createRng } from '../src/core/math.js';
import { loadMission } from '../src/mission/loadMission.js';
import { generateContractBoard } from '../src/progression/contracts.js';

const fresh = progression.startingProfile;
const board = (state = fresh, rng = createRng(12)) => generateContractBoard(contractPool, missions, state, rng);
const ledger = (trust, rng) => board({ ...fresh, factionTrust: { ...fresh.factionTrust, underworld: trust } }, rng)
  .find(offer => offer.missionId === 'ledger');

test('all eight offers resolve valid missions across four environments and three factions', () => {
  assert.equal(contractPool.length, 8);
  const samples = contractPool.map(offer => loadMission(offer.missionId));
  assert.equal(new Set(samples.map(mission => mission.environment)).size, 4);
  assert.equal(new Set(contractPool.map(offer => offer.faction)).size, 3);
  assert.equal(samples.find(mission => mission.id === 'lullaby').objectives.at(-1).completeOn.event, 'entity-captured');
});

test('tier and trust gate the board while starter contracts stay available at low trust', () => {
  const lowTrust = { government: 0, corporate: 0, underworld: 0 };
  assert.deepEqual(board({ ...fresh, factionTrust: lowTrust }).map(offer => offer.missionId).sort(),
    ['ledger', 'nightingale', 'proxy']);
  const offers = board({ ...fresh, tierUnlocked: 3, factionTrust: lowTrust });
  assert.ok(offers.some(offer => offer.missionId === 'glasshouse'));
  assert.ok(offers.every(offer => offer.minimumTrust === undefined));
});

test('seeded rotation is deterministic and offers are unique', () => {
  const state = { ...fresh, tierUnlocked: 3, factionTrust: { government: 70, corporate: 70, underworld: 70 } };
  assert.deepEqual(board(state, createRng(12)), board(state, createRng(12)));
  assert.notDeepEqual(board(state, createRng(12)), board(state, createRng(30)));
  assert.equal(new Set(board(state).map(offer => offer.id)).size, contractRules.boardSize);
});

test('high-trust factions receive first pick, a deposit, and authored support', () => {
  const offers = board({ ...fresh, tierUnlocked: 3, factionTrust: { government: 90, corporate: 80, underworld: 40 } });
  assert.deepEqual(offers.slice(0, 2).map(offer => offer.faction), ['government', 'corporate']);
  for (const offer of offers.slice(0, 2)) {
    assert.equal(offer.terms.payment, 'deposit');
    assert.equal(offer.pay.deposit, Math.round(offer.pay.base * contractRules.depositFraction));
    assert.ok(offer.support.length > 0);
  }
  const neutral = offers.find(offer => offer.faction === 'underworld');
  assert.equal(neutral.terms.payment, 'on-delivery');
  assert.equal(neutral.pay.deposit, undefined);
  assert.deepEqual(neutral.support, []);
});

test('only below 40 can Underworld short pay or withhold the clean bonus', () => {
  const boundary = ledger(40, () => 0);
  assert.equal(boundary.terms.payoutRisk, false);
  assert.deepEqual(boundary.settlement, { deduction: 0, withholdCleanBonus: false });
  assert.deepEqual(ledger(39, () => 0).settlement, { deduction: 200, withholdCleanBonus: false });
  assert.equal(ledger(39, () => 0).terms.payoutRisk, true);
  assert.deepEqual(ledger(39, () => 0.3).settlement, { deduction: 0, withholdCleanBonus: true });
  assert.deepEqual(ledger(39, () => 0.9).settlement, { deduction: 0, withholdCleanBonus: false });
});
