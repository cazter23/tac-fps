import assert from 'node:assert/strict';
import test from 'node:test';
import { startingCareer } from '../src/config/codename.ts';
import { codenameFor, recordCareerRun } from '../src/progression/codename.ts';
import { awardDebrief, createProfile } from '../src/progression/profile.ts';
import type { CareerStats, DebriefResult } from '../src/types/index.ts';

const success: DebriefResult = {
  missionId: 'test', outcome: 'success', timeSeconds: 0, shotsFired: 0, hits: 0, accuracy: 0,
  objectiveClean: true, civiliansKilled: 0, currencyEarned: 0,
};
const run = (career: CareerStats, data: Partial<DebriefResult>): CareerStats =>
  recordCareerRun(career, { ...success, ...data });

test('three ghost clears award Phantom, with explicit ghost taking precedence', () => {
  let career = run(startingCareer, { peakAlert: 'unaware', ghost: false });
  career = run(career, { peakAlert: 'unaware', outcome: 'failed' });
  assert.equal(career.ghostClears, 0);
  career = run(career, { peakAlert: 'unaware' });
  career = run(career, { peakAlert: 'suspicious', ghost: true });
  assert.equal(codenameFor(career), null);
  career = run(career, { peakAlert: 'unaware' });
  assert.equal(codenameFor(career), 'the Phantom');
  assert.equal(career.peakAlert, 'suspicious');
  assert.equal(startingCareer.runs, 0);
});

test('Hurricane requires three loud runs, survives mixed runs, and can promote', () => {
  let career = [1, 2, 3].reduce<CareerStats>(state => run(state, { peakAlert: 'alarm' }), startingCareer);
  assert.equal(codenameFor(career), 'the Hurricane');
  career = run(career, { peakAlert: 'unaware' });
  assert.equal(codenameFor(career), 'the Hurricane');
  career = run(run(career, { peakAlert: 'unaware' }), { peakAlert: 'unaware' });
  assert.equal(codenameFor(career), 'the Phantom');
  assert.equal(career.peakAlert, 'alarm');
  const mixed = [1, 2, 3].reduce<CareerStats>(state => run(state, { peakAlert: 'alarm' }),
    run(startingCareer, { peakAlert: 'suspicious' }));
  assert.equal(codenameFor(mixed), null);
});

test('career totals break style ties and protect earned titles against regression', () => {
  let career = run(startingCareer, { kills: 3, nonLethalTakedowns: 3, civiliansKilled: 3 });
  assert.equal(codenameFor(career), 'the Liability');
  career = run(career, { kills: 1 });
  assert.equal(codenameFor(career), 'the Reaper');
  career = run(career, { nonLethalTakedowns: 2 });
  assert.equal(codenameFor(career), 'the Mediator');
  career = run(career, { kills: 10 });
  assert.equal(codenameFor(career), 'the Mediator');
  assert.equal(career.kills, 14);
  assert.equal(career.nonLethalTakedowns, 5);
  assert.equal(career.civiliansKilled, 3);
});

test('unknown legacy metrics stay unclassified and earned career data persists', () => {
  let value: string | null = null;
  const profile = createProfile({ getItem: () => value, setItem: (_key, json) => { value = json; } });
  const initial = profile.load();
  let state = awardDebrief(initial, { ...success, missionId: 'old', currencyEarned: 100 });
  assert.deepEqual(state.career, { ...startingCareer, runs: 1 });
  for (let i = 0; i < 3; i++) {
    state = awardDebrief(state, { ...success, peakAlert: 'alarm', missionId: 'old', currencyEarned: 100 });
  }
  profile.save(state);
  assert.deepEqual(profile.importJson(profile.exportJson()), state);
  assert.equal(codenameFor(profile.load().career), 'the Hurricane');
});
