import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudio } from '../src/audio/audioPlayer.ts';
import { createEventBus } from '../src/game/events.ts';
import type { Settings } from '../src/types/index.ts';
import { asInvalid, stubGlobal } from './helpers/typing.ts';

test('spatial audio updates a listener that only exposes legacy methods', async t => {
  const positions: number[][] = [];
  const orientations: number[][] = [];
  const pose = { x: 1, y: 2, z: 3, yaw: 0, pitch: 0 };

  class LegacyAudioContext {
    currentTime = 0;
    sampleRate = 48000;
    state = 'running';
    listener = {
      setPosition: (...args: number[]): void => { positions.push(args); },
      setOrientation: (...args: number[]): void => { orientations.push(args); },
    };
    createGain(): { gain: Record<string, unknown>; connect(): void } {
      return { gain: {}, connect() {} };
    }
    createBuffer(): { getChannelData(): Float32Array } {
      return { getChannelData: () => new Float32Array(1) };
    }
    close(): void {}
  }

  stubGlobal(t, 'AudioContext', LegacyAudioContext);

  const audio = createAudio(createEventBus(), () => pose, { getSettings: () => asInvalid<Settings>({}) });
  t.after(() => audio.dispose());
  assert.equal(await audio.unlock(), true);
  pose.x = 4;
  audio.update();
  assert.deepEqual(positions, [[1, 2, 3], [4, 2, 3]]);
  assert.equal(orientations.length, 2);
  assert.deepEqual(orientations[0].map(value => Math.round(value) || 0), [0, 0, -1, 0, 1, 0]);
});
