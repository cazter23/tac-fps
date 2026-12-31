import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audio } from '../src/config/audio.ts';
import { hearersOf } from '../src/sound/soundModel.ts';

const position = Object.freeze({ x: 10, y: 2, z: -5 });
const enemyAt = (id, x, y, z) => ({ id, position: { x, y, z } });

test('hearing uses three-dimensional distance and includes the edge of the radius', () => {
  const sound = { position, type: 'suppressed-shot', loudness: audio.loudness['suppressed-shot'] };
  const enemies = [
    enemyAt('outside', 13, 7, -5),
    enemyAt('edge', 13, 2, -1),
    enemyAt('near', 10, 4, -5),
  ];
  const heard = hearersOf(sound, enemies);
  assert.deepEqual(heard, [
    { listenerId: 'edge', position },
    { listenerId: 'near', position },
  ]);
  assert.notStrictEqual(heard[0].position, position);
  assert.notStrictEqual(heard[0].position, heard[1].position);
});

test('hearing respects the emitted radius after footstep modifiers', () => {
  const type = 'footstep';
  const loudness = audio.loudness[type];
  const enemies = [enemyAt('patrol', 12, 2, -5)];
  assert.equal(hearersOf({ position, type, loudness }, enemies).length, 1);
  assert.deepEqual(hearersOf({ position, type, loudness: loudness * audio.slowWalkFootstepScale }, enemies), []);
});

test('silence and empty listener lists have no hearers', () => {
  const enemies = [{ id: 'patrol', position }];
  assert.deepEqual(hearersOf({ position, type: 'reload', loudness: 0 }, enemies), []);
  assert.deepEqual(hearersOf({ position, type: 'reload', loudness: audio.loudness.reload }, []), []);
});
