import assert from 'node:assert/strict';
import test from 'node:test';
import { contractPool } from '../src/config/contracts.ts';
import { intelPackages } from '../src/config/intel.ts';
import { createRng } from '../src/core/math.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import { buildBriefingIntel, quoteIntel, resolveIntelPackage } from '../src/progression/intel.ts';
import type { ContractOffer, IntelKind, IntelPackage, MissionData, Rng } from '../src/types/index.ts';

const noRng: Rng = () => assert.fail('Unexpected RNG draw');
const offerFor = (id: string): ContractOffer => {
  const seed = contractPool.find(offer => offer.missionId === id)!;
  return {
    ...seed,
    terms: { summary: '', payment: 'on-delivery', payoutRisk: false },
    intelQuality: 'reliable',
    support: seed.support ?? [],
  };
};
const quotes = (id: string, trust: number): IntelPackage[] => quoteIntel(offerFor(id), trust);
const packet = (mission: MissionData, kind: IntelKind, trust: number, rng: Rng = noRng): IntelPackage =>
  resolveIntelPackage(mission, quotes(mission.id, trust).find(quote => quote.kind === kind)!, trust, rng);

test('all four packages have faction prices and are free at high trust or for Nightingale', () => {
  for (const id of ['lullaby', 'proxy', 'ledger']) {
    const faction = offerFor(id).faction;
    const paid = quotes(id, 40);
    assert.deepEqual(paid.map(quote => quote.kind), ['guards', 'patrols', 'floor-plan', 'objective']);
    assert.ok(paid.every(quote => quote.price === intelPackages[quote.kind].price[faction] && quote.price > 0));
    assert.ok(quotes(id, 75).every(quote => quote.price === 0));
  }
  assert.ok(quotes('nightingale', 40).every(quote => quote.price === 0));
  assert.ok(quotes('ledger', 40).every((quote, index) => quote.price < quotes('proxy', 40)[index].price));
});

test('skipping every package leaves the briefing empty and the truth independent of mission data', () => {
  const ledger = loadMission('ledger');
  const { briefing, truth } = buildBriefingIntel(ledger);
  assert.deepEqual(briefing, []);
  assert.equal(truth.estimatedEnemies, 9);
  assert.equal(truth.targetLocation, 'Dispatch office');
  truth.patrolSchedules[0].patrolRoute[0].x = 999;
  assert.notEqual(ledger.enemySpawns[2].patrolRoute![0].x, 999);
});

test('each government package matches the truth even at low trust and never draws randomness', () => {
  const mission = loadMission('lullaby');
  const bought = quotes(mission.id, 5).map(quote =>
    resolveIntelPackage(mission, quote, 5, () => assert.fail('Unexpected RNG draw')));
  const { briefing, truth } = buildBriefingIntel(mission, bought);
  for (const report of briefing) {
    const { field } = intelPackages[report.kind];
    assert.deepEqual(report[field], truth[field]);
  }
  briefing.find(report => report.kind === 'patrols')!.patrolSchedules![0].patrolRoute[0].x = 999;
  assert.notEqual(truth.patrolSchedules[0].patrolRoute[0].x, 999);
});

test('corporate omits guards in the count and preserves other packages when bought independently', () => {
  const mission = loadMission('proxy');
  const bought = quotes(mission.id, 40).map(quote => resolveIntelPackage(mission, quote, 40, noRng));
  const { briefing, truth } = buildBriefingIntel(mission, bought);
  assert.ok(briefing.find(report => report.kind === 'guards')!.estimatedEnemies! < truth.estimatedEnemies);
  assert.equal(briefing.find(report => report.kind === 'floor-plan')!.floorPlanId, truth.floorPlanId);
  assert.equal(briefing.find(report => report.kind === 'objective')!.targetLocation, truth.targetLocation);
  const patrol = bought.find(report => report.kind === 'patrols')!;
  const patrolsOnly = buildBriefingIntel(mission, [patrol]).briefing;
  assert.deepEqual(patrolsOnly, [patrol]);
  assert.deepEqual(patrolsOnly[0].patrolSchedules, truth.patrolSchedules);
  assert.ok(briefing.find(report => report.kind === 'patrols')!.patrolSchedules!.length < truth.patrolSchedules.length);
});

test('corporate guard omission ends exactly at high trust and all four reports match the truth', () => {
  const mission = loadMission('proxy');
  assert.equal(packet(mission, 'guards', 74).estimatedEnemies, mission.enemySpawns.length - 2);
  const free = quotes(mission.id, 75).map(quote => resolveIntelPackage(mission, quote, 75, noRng));
  const { briefing, truth } = buildBriefingIntel(mission, free);
  for (const report of briefing) {
    const { field } = intelPackages[report.kind];
    assert.deepEqual(report[field], truth[field]);
    assert.equal(report.price, 0);
  }
});

test('patrols can be bought before guards and preserve routes and radio schedules', () => {
  const mission = loadMission('ledger');
  mission.enemySpawns[0].checkIn = { intervalSeconds: 12 };
  const patrols = packet(mission, 'patrols', 40, noRng);
  const patrolsOnly = buildBriefingIntel(mission, [patrols]).briefing;
  assert.equal(patrolsOnly[0].estimatedEnemies, undefined);
  assert.equal(patrolsOnly[0].patrolSchedules!.length, 8);
  assert.deepEqual(patrolsOnly[0].patrolSchedules![0].checkIn, { intervalSeconds: 12 });
  const guards = packet(mission, 'guards', 40, () => 0);
  const expected = ['gate-guard', 'patrol-1', 'patrol-2'];
  for (const selection of [[patrols, guards], [guards, patrols]]) {
    const { briefing, truth } = buildBriefingIntel(mission, selection);
    assert.deepEqual(briefing.find(report => report.kind === 'patrols')!.patrolSchedules!.map(row => row.guardId), expected);
    assert.equal(truth.patrolSchedules.length, 8);
  }
  assert.equal(patrols.patrolSchedules!.length, 8);
  assert.equal(packet(mission, 'objective', 40, noRng).targetLocation, mission.intelTruth!.targetLocation);
});

test('underworld guard and floor-plan rolls are independent, seeded, and improve with trust', () => {
  const mission = loadMission('ledger');
  const lowGuards = packet(mission, 'guards', 40, () => 0.5);
  const accuratePlan = packet(mission, 'floor-plan', 40, () => 0.9);
  const falsePlan = packet(mission, 'floor-plan', 40, () => 0.5);
  assert.equal(lowGuards.estimatedEnemies, 4);
  assert.equal(accuratePlan.floorPlanId, mission.intelTruth!.floorPlanId);
  assert.notEqual(falsePlan.floorPlanId, mission.intelTruth!.floorPlanId);
  assert.equal(packet(mission, 'guards', 80, () => 0.5).estimatedEnemies, 9);
  assert.equal(packet(mission, 'floor-plan', 80, () => 0.5).floorPlanId, mission.intelTruth!.floorPlanId);
  assert.equal(packet(mission, 'guards', 80, () => 0.5).price, 0);
  assert.deepEqual(packet(mission, 'guards', 40, createRng(11)), packet(mission, 'guards', 40, createRng(11)));
});
