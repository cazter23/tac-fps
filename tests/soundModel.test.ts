import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audio } from '../src/config/audio.ts';
import { hearersOf, type SoundListener } from '../src/sound/soundModel.ts';
import type { SoundEvent, SoundType } from '../src/types/index.ts';

const position = Object.freeze({ x: 10, y: 2, z: -5 });
const enemyAt = (id: string, x: number, y: number, z: number): SoundListener => ({ id, position: { x, y, z } });
const soundEvent = (type: SoundType, loudness: number): SoundEvent => ({ position, type, loudness });

test('hearing uses three-dimensional distance and includes the edge of the radius', () => {
  const sound = soundEvent('suppressed-shot', audio.loudness['suppressed-shot']);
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
  const type = 'footstep' as const;
  const loudness = audio.loudness[type];
  const enemies = [enemyAt('patrol', 12, 2, -5)];
  assert.equal(hearersOf(soundEvent(type, loudness), enemies).length, 1);
  assert.deepEqual(hearersOf(soundEvent(type, loudness * audio.slowWalkFootstepScale), enemies), []);
});

test('silence and empty listener lists have no hearers', () => {
  const enemies: SoundListener[] = [{ id: 'patrol', position }];
  assert.deepEqual(hearersOf(soundEvent('reload', 0), enemies), []);
  assert.deepEqual(hearersOf(soundEvent('reload', audio.loudness.reload), []), []);
});
