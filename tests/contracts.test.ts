import assert from 'node:assert/strict';
import test from 'node:test';
import { contractPool, contractRules } from '../src/config/contracts.ts';
import { missions } from '../src/config/missions/index.ts';
import { progression } from '../src/config/progression.ts';
import { createRng } from '../src/core/math.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import { generateContractBoard } from '../src/progression/contracts.ts';
import type { ContractOffer, ProgressionState, Rng } from '../src/types/index.ts';

const fresh = progression.startingProfile;
const board = (state: ProgressionState = fresh, rng: Rng = createRng(12)): ContractOffer[] =>
  generateContractBoard(contractPool, missions, state, rng);
const ledger = (trust: number, rng: Rng): ContractOffer =>
  board({ ...fresh, factionTrust: { ...fresh.factionTrust, underworld: trust } }, rng)
    .find(offer => offer.missionId === 'ledger')!;

test('all eight offers resolve valid missions across four environments and three factions', () => {
  assert.equal(contractPool.length, 8);
  const samples = contractPool.map(offer => loadMission(offer.missionId));
  assert.equal(new Set(samples.map(mission => mission.environment)).size, 4);
  assert.equal(new Set(contractPool.map(offer => offer.faction)).size, 3);
  assert.equal(samples.find(mission => mission.id === 'lullaby')!.objectives.at(-1)!.completeOn.event, 'entity-captured');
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
  assert.equal(offers[1].intelQuality, 'reliable');
  assert.equal(board().find(offer => offer.faction === 'corporate')!.intelQuality, 'incomplete');
  const neutral = offers.find(offer => offer.faction === 'underworld')!;
  assert.equal(neutral.terms.payment, 'on-delivery');
  assert.equal(neutral.pay.deposit, undefined);
  assert.deepEqual(neutral.support, []);
});

test('Underworld can short pay or withhold the clean bonus at 50 and starting trust', () => {
  for (const trust of [progression.startingProfile.factionTrust.underworld, 50]) {
    const boundary = ledger(trust, () => 0);
    assert.equal(boundary.terms.payoutRisk, true);
    assert.deepEqual(boundary.settlement, { deduction: 200, withholdCleanBonus: false });
    assert.deepEqual(ledger(trust, () => 0.3).settlement, { deduction: 0, withholdCleanBonus: true });
    assert.deepEqual(ledger(trust, () => 0.9).settlement, { deduction: 0, withholdCleanBonus: false });
  }
  const above = ledger(51, () => 0);
  assert.equal(above.terms.payoutRisk, false);
  assert.deepEqual(above.settlement, { deduction: 0, withholdCleanBonus: false });
});
