import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudio } from '../src/audio/audioPlayer.js';
import { createEventBus } from '../src/game/events.js';

test('spatial audio updates a listener that only exposes legacy methods', async t => {
  const positions = [];
  const orientations = [];
  const pose = { x: 1, y: 2, z: 3, yaw: 0, pitch: 0 };
  const prior = globalThis.AudioContext;
  globalThis.AudioContext = class {
    currentTime = 0;
    sampleRate = 48000;
    state = 'running';
    listener = {
      setPosition: (...args) => positions.push(args),
      setOrientation: (...args) => orientations.push(args),
    };
    createGain() { return { gain: {}, connect() {} }; }
    createBuffer() { return { getChannelData: () => new Float32Array(1) }; }
    close() {}
  };
  t.after(() => {
    if (prior) globalThis.AudioContext = prior;
    else delete globalThis.AudioContext;
  });

  const audio = createAudio(createEventBus(), () => pose, { getSettings: () => ({}) });
  t.after(() => audio.dispose());
  assert.equal(await audio.unlock(), true);
  pose.x = 4;
  audio.update();
  assert.deepEqual(positions, [[1, 2, 3], [4, 2, 3]]);
  assert.equal(orientations.length, 2);
  assert.deepEqual(orientations[0].map(value => Math.round(value) || 0), [0, 0, -1, 0, 1, 0]);
});
