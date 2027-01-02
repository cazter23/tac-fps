import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFixedStep } from '../src/core/loop.ts';

test('fractional frame time carries forward and determines render alpha', () => {
  const stepper = createFixedStep({ step: 0.125, maxFrameSeconds: 0.5 });
  const ticks: number[] = [];
  const advance = (seconds: number): number => stepper.advance(seconds, (dt) => ticks.push(dt));
  assert.equal(advance(0.0625), 0.5);
  assert.deepEqual(ticks, []);
  assert.equal(advance(0.25), 0.5);
  assert.deepEqual(ticks, [0.125, 0.125]);
  assert.equal(advance(0), 0.5);
  assert.equal(advance(0.0625), 0);
  assert.deepEqual(ticks, [0.125, 0.125, 0.125]);
});

test('long frames clamp to the configured limit and negative time adds nothing', () => {
  const stepper = createFixedStep({ step: 0.125, maxFrameSeconds: 0.3125 });
  const ticks: number[] = [];
  const advance = (seconds: number): number => stepper.advance(seconds, (dt) => ticks.push(dt));
  assert.equal(advance(60), 0.5);
  assert.equal(advance(-60), 0.5);
  assert.deepEqual(ticks, [0.125, 0.125]);
});
