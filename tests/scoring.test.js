import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreRun } from '../src/progression/scoring.js';

const stats = {
  missionId: 'rescue-01', timeSeconds: 150, shotsFired: 10, hits: 8, civiliansKilled: 0,
  objectives: [{ optional: false, state: 'complete' }, { optional: true, state: 'failed' }],
};

test('scores a clean success even if an optional objective failed', () => {
  assert.deepEqual(scoreRun(stats), {
    missionId: 'rescue-01', outcome: 'success', timeSeconds: 150, shotsFired: 10, hits: 8,
    accuracy: 0.8, civiliansKilled: 0, objectiveClean: true, currencyEarned: 365,
  });
});

test('zero shots earns no accuracy bonus and overtime earns no time bonus', () => {
  const result = scoreRun({ ...stats, shotsFired: 0, hits: 0, timeSeconds: 400 });
  assert.equal(result.accuracy, 0);
  assert.equal(result.currencyEarned, 300);
});

test('civilian casualties remove the clean bonus, reduce the reward and cannot create debt', () => {
  const result = scoreRun({ ...stats, civiliansKilled: 1 });
  assert.equal(result.outcome, 'success');
  assert.equal(result.objectiveClean, false);
  assert.equal(result.currencyEarned, 165);
  assert.equal(scoreRun({ ...stats, civiliansKilled: 10 }).currencyEarned, 0);
});

test('a failed, unfinished or missing required objective prevents a success payout', () => {
  for (const objectives of [
    [{ optional: false, state: 'failed' }],
    [{ optional: false, state: 'complete' }, { optional: false, state: 'active' }],
    [{ optional: true, state: 'complete' }],
    [],
  ]) {
    const result = scoreRun({ ...stats, objectives });
    assert.equal(result.outcome, 'failed');
    assert.equal(result.objectiveClean, false);
    assert.equal(result.currencyEarned, 0);
  }
});
