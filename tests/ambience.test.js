import test from 'node:test';
import assert from 'node:assert/strict';
import { ambientGain, selectAmbience } from '../src/audio/ambience.js';
import { audioPlayback } from '../src/config/audioBank.js';

const point = { id: 'generator-a', kind: 'generator', position: { x: 0, y: 2, z: 0 }, radius: 10 };
const area = { id: 'rain-a', kind: 'rain', floor: 2, footprint: { minX: 0, minZ: 0, maxX: 20, maxZ: 20 } };

test('point emitter gain falls to zero at and beyond the radius in world metres', () => {
  assert.equal(ambientGain(point, point.position), 1);
  assert.equal(ambientGain({ ...point, gain: 0.4 }, { x: 0, y: 7, z: 0 }), 0.2);
  assert.equal(ambientGain(point, { x: 6, y: 2, z: 8 }), 0);
  assert.equal(ambientGain(point, { x: 11, y: 2, z: 0 }), 0);
  assert.equal(ambientGain(point), 0);
});

test('area gain is confined to its floor and fades inward from all footprint edges', () => {
  const listen = (x, z, floor = 2) => ({ x, y: 8, z, floor });
  const halfFade = audioPlayback.areaFadeMetres / 2;
  assert.equal(ambientGain(area, listen(10, 10)), 1);
  assert.equal(ambientGain(area, listen(10, 10, 1)), 0);
  for (const [x, z] of [[0, 10], [20, 10], [10, 0], [10, 20], [-1, 10], [10, 21]]) {
    assert.equal(ambientGain(area, listen(x, z)), 0);
  }
  assert.equal(ambientGain({ ...area, gain: 0.6 }, listen(halfFade, 10)), 0.3);
  assert.equal(ambientGain(area, listen(10, 20 - halfFade)), 0.5);
  const narrow = { ...area, footprint: { minX: 0, minZ: 0, maxX: halfFade, maxZ: 20 } };
  assert.equal(ambientGain(narrow, listen(halfFade / 2, 10)), 1);
  assert.equal(ambientGain({ ...area, floor: 0 }, { x: 10, y: 2, z: 10 }), 1);
});

test('ambience accepts MapGraph records and keeps hub and map selection separate', () => {
  const wind = { ...area, id: 'wind-a', kind: 'wind', gain: 1.2 };
  const tv = { ...point, id: 'tv-a', kind: 'tv', gain: 0.3 };
  const emitters = [point, area, tv, wind, null, { ...point, radius: 0 }, { ...area, floor: null }];
  const selected = selectAmbience({ emitters });
  assert.deepEqual(selected, [{ ...point, gain: 1 }, { ...area, gain: 1 }, tv, wind]);
  assert.notEqual(selected[0].position, point.position);
  assert.notEqual(selected[1].footprint, area.footprint);
  assert.deepEqual(selectAmbience({ emitters, hub: true }).map(emitter => emitter.kind), [
    'hub-fan', 'hub-traffic', 'hub-window-rain',
  ]);
  assert.deepEqual(selectAmbience(), []);
});
