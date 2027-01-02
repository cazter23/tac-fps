import test from 'node:test';
import assert from 'node:assert/strict';
import { audio } from '../src/config/audio.ts';
import { audioBank, audioPlayback } from '../src/config/audioBank.ts';
import { createRng } from '../src/core/math.ts';
import { cueForEvent, listenerAxes, lookupCue, mixerLevels, varyCue, varyOpeningSpeed } from '../src/audio/audioLogic.ts';
import type { CueVariation, Settings } from '../src/types/index.ts';
import { asInvalid } from './helpers/typing.ts';

test('mixer clamps each bus independently and falls back for invalid or absent settings', () => {
  assert.deepEqual(mixerLevels({ volume: 0, effectsVolume: 0.3, ambienceVolume: 2 }), {
    master: 0, effects: 0.3, ambience: 1,
  });
  assert.deepEqual(
    mixerLevels(asInvalid<Partial<Settings>>({ volume: 0.5, effectsVolume: -0.1, ambienceVolume: '0.5' })),
    { master: 0.5, effects: 0, ambience: 1 },
  );
  assert.deepEqual(mixerLevels(undefined), { master: 1, effects: 1, ambience: 1 });
});

test('listener axes face left at positive yaw and follow camera roll', () => {
  const { forward, up } = listenerAxes({ yaw: Math.PI / 2, pitch: 0, roll: Math.PI / 2 });
  function near(actual: number, expected: number): void {
    assert.ok(Math.abs(actual - expected) < 1e-10, `expected ${actual} near ${expected}`);
  }
  near(forward.x, -1);
  near(forward.y, 0);
  near(forward.z, 0);
  near(up.x, 0);
  near(up.y, 0);
  near(up.z, 1);
});

const position = { x: 1, y: 2, z: 3 };

test('the bank contains every cue and rejects unknown IDs', () => {
  const ids = [
    'rifle-shot', 'suppressed-shot', 'pistol-shot', 'dry-fire', 'reload',
    'door-creak', 'door-kick', 'body-fall', 'takedown',
    'guard-bark-mutter', 'guard-bark-question', 'guard-bark-shout',
    ...['gravel', 'concrete', 'wood'].flatMap(surface =>
      ['walk', 'slow-walk'].map(pace => `footstep-${surface}-${pace}`)),
  ];
  assert.deepEqual(Object.keys(audioBank).sort(), ids.sort());
  for (const id of ids) assert.ok(lookupCue(id)?.layers.length);
  assert.equal(lookupCue('constructor'), undefined);
  assert.equal(lookupCue('unknown'), undefined);
});

test('variation repeats by seed, varies between plays, and stays within its configured spread', () => {
  const sample = (seed: number): CueVariation[] => {
    const rng = createRng(seed);
    return Array.from({ length: 20 }, () => varyCue(rng));
  };
  const sequence = sample(8);
  assert.deepEqual(sequence, sample(8));
  assert.notDeepEqual(sequence[0], sequence[1]);
  for (const result of sequence) {
    for (const [key, spread] of Object.entries(audioPlayback.variation) as [keyof CueVariation, number][]) {
      assert.ok(result[key] >= 1 - spread && result[key] <= 1 + spread);
    }
  }
});

test('the creak gets higher and shorter as opening speed increases', () => {
  const variation: CueVariation = { pitch: 1, duration: 1, gain: 1 };
  const { minSpeed, defaultSpeed, maxSpeed } = audioPlayback.creak;
  const slow = varyOpeningSpeed(variation, minSpeed);
  const fast = varyOpeningSpeed(variation, maxSpeed);
  assert.ok(slow.pitch < 1 && slow.duration > 1);
  assert.ok(fast.pitch > 1 && fast.duration < 1);
  assert.deepEqual(varyOpeningSpeed(variation, defaultSpeed), variation);
  assert.deepEqual(varyOpeningSpeed(variation, 0), variation);
  assert.deepEqual(varyOpeningSpeed(variation, maxSpeed * 2), fast);
});

test('player shots play once, and enemy shots and reloads use their hearing event', () => {
  assert.deepEqual(cueForEvent('shot-fired', { weaponId: 'pistol-basic', origin: position, audioCueId: 'pistol-shot', noise: 'gunshot' }), {
    id: 'pistol-shot', position,
  });
  assert.equal(cueForEvent('shot-fired', { weaponId: 'rifle-basic', origin: position, audioCueId: 'rifle-shot', noise: 'gunshot' })?.id, 'rifle-shot');
  assert.equal(cueForEvent('shot-fired', { weaponId: 'custom-smg', origin: position, noise: 'suppressed-shot' })?.id, 'suppressed-shot');
  for (const type of ['gunshot', 'suppressed-shot']) {
    assert.equal(cueForEvent('sound', { type, source: 'player', position }), undefined);
  }
  assert.equal(cueForEvent('sound', { type: 'gunshot', source: 'guard-1', position })?.id, 'rifle-shot');
  assert.equal(cueForEvent('sound', { type: 'suppressed-shot', position })?.id, 'suppressed-shot');
  assert.equal(cueForEvent('reload-start', {}), undefined);
  assert.equal(cueForEvent('sound', { type: 'reload', source: 'player', position })?.id, 'reload');
  assert.deepEqual(cueForEvent('dry-fire'), { id: 'dry-fire' });
});

test('footsteps accept authored variations and recognize the legacy slow-walk radius', () => {
  const step = { type: 'footstep', position, loudness: audio.loudness.footstep * audio.slowWalkFootstepScale };
  assert.equal(cueForEvent('sound', step)?.id, 'footstep-concrete-slow-walk');
  assert.equal(cueForEvent('sound', { ...step, loudness: audio.loudness.footstep })?.id, 'footstep-concrete-walk');
  assert.equal(cueForEvent('sound', { ...step, surface: 'wood', pace: 'walk' })?.id, 'footstep-wood-walk');
  assert.equal(cueForEvent('sound', { ...step, surface: 'gravel' })?.id, 'footstep-gravel-slow-walk');
});

test('doors, takedowns, deaths and barks map to positioned cues', () => {
  const sound = { position, type: 'door-open', openingSpeed: 2 };
  assert.deepEqual(cueForEvent('sound', sound), { id: 'door-creak', position, openingSpeed: 2 });
  assert.equal(cueForEvent('sound', { ...sound, type: 'door-kick' })?.id, 'door-kick');
  assert.equal(cueForEvent('door-changed', { id: 'door-a' }), undefined);
  assert.equal(cueForEvent('sound', { ...sound, type: 'takedown' })?.id, 'takedown');
  assert.equal(cueForEvent('takedown', { entity: 'guard-1' }), undefined);
  assert.equal(cueForEvent('enemy-died', { enemy: { position } })?.id, 'body-fall');
  assert.equal(cueForEvent('civilian-died', { civilian: { position } })?.id, 'body-fall');
  assert.equal(cueForEvent('entity-died', { entity: 'guard-1' }), undefined);
  assert.equal(cueForEvent('guard-bark', { position, intensity: 'question' })?.id, 'guard-bark-question');
  assert.equal(cueForEvent('guard-bark', { position, intensity: 'whisper' }), undefined);
  assert.equal(cueForEvent('sound', { type: 'footstep' }), undefined);
  assert.equal(cueForEvent('sound', { type: 'unknown', position }), undefined);
});
