import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPerks } from '../src/progression/perks.js';

test('stat multipliers stack, duplicate IDs apply once, and input stays isolated', () => {
  const stats = Object.freeze({
    lean: Object.freeze({ rate: 10, roll: 0.25, offset: 0.4 }),
    flags: Object.freeze({ unrelated: true }),
  });

  const result = applyPerks(stats, ['quick-peek', 'steady-peek', 'quick-peek', 'hold-breath']);
  assert.deepEqual(result, {
    lean: { rate: 10 * 1.2 * 0.8, roll: 0.25 * 0.7, offset: 0.4 },
    flags: { unrelated: true, peekStyle: 'steady', holdBreath: true },
  });
  assert.notStrictEqual(result.lean, stats.lean);
  assert.notStrictEqual(result.flags, stats.flags);
  assert.equal(stats.lean.rate, 10);
});

test('the last distinct perk setting a flag wins, including over the starting value', () => {
  const stats = { flags: { peekStyle: 'default', stunKick: true } };
  assert.deepEqual(applyPerks(stats, ['steady-peek', 'quick-peek', 'steady-peek']), {
    flags: { peekStyle: 'quick', stunKick: true },
  });
});

test('unknown perks and absent numeric stats are skipped', () => {
  const stats = { move: { walkSpeed: 2.6 }, lean: { rate: 'unset' } };
  const unchanged = applyPerks(stats, ['missing', 'toString']);
  assert.deepEqual(unchanged, stats);
  assert.notStrictEqual(unchanged.move, stats.move);
  assert.deepEqual(applyPerks(stats, ['steady-peek']), {
    ...stats, flags: { peekStyle: 'steady' },
  });
});
