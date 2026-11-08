// Smoke test: the game builds with no browser and its fixed-step logic ticks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHeadlessGame, step } from './helpers/headlessGame.js';

test('createGame builds headless and ticks at the fixed rate', () => {
  assert.equal(typeof globalThis.document, 'undefined', 'test must run with no DOM');

  const g = makeHeadlessGame();
  assert.equal(g.tick, 0);
  assert.equal(g.dt, 1 / g.config.game.tickRate);

  let systemRuns = 0;
  g.systems.push({ update: () => { systemRuns += 1; } });

  step(g, g.config.game.tickRate);   // one simulated second
  assert.equal(g.tick, g.config.game.tickRate);
  assert.equal(systemRuns, g.config.game.tickRate);
  assert.ok(Math.abs(g.time - 1) < 1e-9, `expected ~1s simulated, got ${g.time}`);
});
