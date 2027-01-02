import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreRun, stealthBonusFraction, type ScoreRunInput, type StealthBonusInput } from '../src/progression/scoring.ts';
import type { ObjectiveDef, ObjectiveState } from '../src/types/index.ts';
import { asInvalid } from './helpers/typing.ts';

const obj = (optional: boolean, state: ObjectiveState): ObjectiveDef =>
  asInvalid<ObjectiveDef>({ optional, state });

const stats: ScoreRunInput = {
  missionId: 'rescue-01', timeSeconds: 150, shotsFired: 10, hits: 8, civiliansKilled: 0,
  objectives: [obj(false, 'complete'), obj(true, 'failed')],
};

test('scores a clean success even if an optional objective failed', () => {
  assert.deepEqual(scoreRun(stats), {
    missionId: 'rescue-01', outcome: 'success', timeSeconds: 150, shotsFired: 10, hits: 8,
    accuracy: 0.8, civiliansKilled: 0, collateralCivilians: 0, objectiveClean: true, currencyEarned: 300,
  });
});

test('time and accuracy are reported independently of the performance award', () => {
  const baseline = scoreRun({ ...stats, timeSeconds: 400, shotsFired: 0, hits: 0 });
  const faster = scoreRun({ ...stats, timeSeconds: 150, shotsFired: 0, hits: 0 });
  const accurate = scoreRun({ ...stats, timeSeconds: 400, shotsFired: 10, hits: 10 });
  assert.deepEqual([baseline.timeSeconds, faster.timeSeconds, accurate.timeSeconds], [400, 150, 400]);
  assert.deepEqual([baseline.accuracy, faster.accuracy, accurate.accuracy], [0, 0, 1]);
  assert.deepEqual([baseline.currencyEarned, faster.currencyEarned, accurate.currencyEarned], [300, 300, 300]);
});

test('civilian casualties remove the clean bonus before contract settlement', () => {
  const result = scoreRun({ ...stats, civiliansKilled: 1 });
  assert.equal(result.outcome, 'success');
  assert.equal(result.objectiveClean, false);
  assert.equal(result.currencyEarned, 200);
  assert.equal(scoreRun({ ...stats, civiliansKilled: 10 }).currencyEarned, 200);
});

test('stealth bonus fractions replace the lower ghost tier and stack with clean non-lethal', () => {
  const success: StealthBonusInput = { outcome: 'success' };
  const ghost: StealthBonusInput = { ghost: true };
  const strict: StealthBonusInput = { ...ghost, strictGhost: true };
  const nonLethal: StealthBonusInput = { kills: 0, nonLethalTakedowns: 1 };
  assert.equal(stealthBonusFraction({ ...success, ...ghost }), 0.25);
  assert.equal(stealthBonusFraction({ ...success, ...strict }), 0.40);
  assert.equal(stealthBonusFraction({ ...success, ...nonLethal }), 0.15);
  assert.equal(stealthBonusFraction({ ...success, ...ghost, ...nonLethal }), 0.40);
  assert.equal(stealthBonusFraction({ ...success, ...strict, ...nonLethal }), 0.55);
  assert.equal(stealthBonusFraction({ ...success, ...nonLethal, kills: 1 }), 0);
  assert.equal(stealthBonusFraction({ ...success, nonLethalTakedowns: 1 }), 0);
  assert.equal(stealthBonusFraction({ ...success, kills: 0, nonLethalTakedowns: 0 }), 0);
  assert.equal(stealthBonusFraction({ ...strict, ...nonLethal, outcome: 'failed' }), 0);
  assert.equal(stealthBonusFraction(scoreRun(stats)), 0);
});

test('a failed, unfinished or missing required objective prevents a success payout', () => {
  for (const objectives of [
    [obj(false, 'failed')],
    [obj(false, 'complete'), obj(false, 'active')],
    [obj(true, 'complete')],
    [],
  ] as ObjectiveDef[][]) {
    const result = scoreRun({ ...stats, objectives });
    assert.equal(result.outcome, 'failed');
    assert.equal(result.objectiveClean, false);
    assert.equal(result.currencyEarned, 0);
  }
});
