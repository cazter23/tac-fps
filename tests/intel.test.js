import assert from 'node:assert/strict';
import test from 'node:test';
import { contractPool } from '../src/config/contracts.js';
import { createRng } from '../src/core/math.js';
import { loadMission } from '../src/mission/loadMission.js';
import { buildBriefingIntel, quoteIntel } from '../src/progression/intel.js';

const quote = (id, trust) => quoteIntel(contractPool.find(offer => offer.missionId === id), trust);

test('skipping intel reveals nothing and keeps debrief truth separate', () => {
  const ledger = loadMission('ledger');
  const { briefing, truth } = buildBriefingIntel(ledger, null, 40);
  assert.equal(briefing, null);
  assert.equal(truth.estimatedEnemies, 9);
  assert.equal(truth.targetLocation, 'Dispatch office');
  truth.patrolSchedules[0].patrolRoute[0].x = 999;
  assert.notEqual(ledger.enemySpawns[2].patrolRoute[0].x, 999);
});

test('government intel stays accurate at low trust without drawing randomness', () => {
  const mission = loadMission('lullaby');
  const purchased = quote(mission.id, 5);
  assert.ok(purchased.price > 0);
  const { briefing, truth } = buildBriefingIntel(mission, purchased, 5, () => assert.fail('Unexpected RNG draw'));
  assert.deepEqual(briefing, { ...purchased, ...truth });
  assert.equal(quote('nightingale', 40).price, 0);
  briefing.patrolSchedules[0].patrolRoute[0].x = 999;
  assert.notEqual(truth.patrolSchedules[0].patrolRoute[0].x, 999);
});

test('corporate reports the actual layout while omitting guards and their patrols', () => {
  const mission = loadMission('proxy');
  const { briefing, truth } = buildBriefingIntel(mission, quote(mission.id, 40), 40);
  assert.equal(briefing.floorPlanId, truth.floorPlanId);
  assert.equal(briefing.targetLocation, truth.targetLocation);
  assert.ok(briefing.estimatedEnemies < truth.estimatedEnemies);
  assert.ok(briefing.patrolSchedules.length < truth.patrolSchedules.length);
});

test('underworld can lie about guards and layout and higher trust improves intel', () => {
  const mission = loadMission('ledger');
  const purchased = quote(mission.id, 40);
  assert.ok(purchased.price < quote('proxy', 40).price);
  const low = buildBriefingIntel(mission, purchased, 40, () => 0.5);
  const high = buildBriefingIntel(mission, quote(mission.id, 80), 80, () => 0.5);
  assert.equal(low.briefing.estimatedEnemies, 4);
  assert.equal(low.truth.estimatedEnemies, 9);
  assert.notEqual(low.briefing.floorPlanId, low.truth.floorPlanId);
  assert.equal(high.briefing.estimatedEnemies, high.truth.estimatedEnemies);
  assert.equal(high.briefing.floorPlanId, high.truth.floorPlanId);
  assert.equal(high.briefing.price, 0);
  assert.deepEqual(buildBriefingIntel(mission, purchased, 40, createRng(11)),
    buildBriefingIntel(mission, purchased, 40, createRng(11)));
});
