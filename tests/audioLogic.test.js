import test from 'node:test';
import assert from 'node:assert/strict';
import { listenerAxes, mixerLevels } from '../src/audio/audioLogic.js';

test('mixer clamps each bus independently and falls back for invalid or absent settings', () => {
  assert.deepEqual(mixerLevels({ volume: 0, effectsVolume: 0.3, ambienceVolume: 2 }), {
    master: 0, effects: 0.3, ambience: 1,
  });
  assert.deepEqual(mixerLevels({ volume: 0.5, effectsVolume: -0.1, ambienceVolume: '0.5' }), {
    master: 0.5, effects: 0, ambience: 1,
  });
  assert.deepEqual(mixerLevels(), { master: 1, effects: 1, ambience: 1 });
});

test('listener axes face left at positive yaw and follow camera roll', () => {
  const { forward, up } = listenerAxes({ yaw: Math.PI / 2, pitch: 0, roll: Math.PI / 2 });
  function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-10, `expected ${actual} near ${expected}`);
  }
  near(forward.x, -1);
  near(forward.y, 0);
  near(forward.z, 0);
  near(up.x, 0);
  near(up.y, 0);
  near(up.z, 1);
});
