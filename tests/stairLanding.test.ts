// A door or opening into a room with stairs must open onto a landing (or a walkway beside the
// run), never onto the open shaft upstairs or the side of the flight downstairs. Nightingale's
// east stairwell was authored with exactly that mistake; these tests pin the rule and the fix.
import assert from 'node:assert/strict';
import test from 'node:test';
import { feel } from '../src/config/feel.ts';
import { mapGraph } from '../src/config/mapGraph.ts';
import { nightingale } from '../src/config/maps/nightingale.ts';
import { validateMap } from '../src/mapgraph/validateMap.ts';
import { stairGeometry } from '../src/mapgraph/geometry.ts';
import type { MapGraph, MapGraphConnection } from '../src/types/index.ts';
import { stairwellMap } from './helpers/mapGraph.ts';

const ontoRun = (errors: string[]): string[] => errors.filter(error => /opens onto the stair run/.test(error));

test('side doors at the head and foot of a wall-to-wall flight are valid', () => {
  assert.deepEqual(validateMap(stairwellMap()), { errors: [], warnings: [] });
});

test('the original east stairwell fails: both side doors open onto the run', () => {
  const { errors } = validateMap(stairwellMap({ hall: -14, holding: -14, lowerZ: -15 }));
  const found = ontoRun(errors);
  assert.equal(found.length, 2, errors.join('\n'));
  assert.match(found[0], /"hall-door" opens onto the stair run "flight"/);
  assert.match(found[1], /"holding-door" opens onto the stair run "flight"/);
});

test('each floor is judged on its own door', () => {
  assert.match(ontoRun(validateMap(stairwellMap({ hall: -14 })).errors).join(), /^[^,]*"hall-door"[^,]*$/);
  assert.match(ontoRun(validateMap(stairwellMap({ holding: -12 })).errors).join(), /^[^,]*"holding-door"[^,]*$/);
});

test('a walkway a body wide beside the run makes a side door legal', () => {
  const widen = (map: MapGraph, maxX: number): MapGraph => {
    for (const id of ['stairs-up', 'stairs-down']) map.rooms.find(room => room.id === id)!.footprint.maxX = maxX;
    for (const stair of map.connections) {
      if (stair.kind !== 'stairs') continue;
      stair.lower.position.x = maxX - 1;
      stair.upper.position.x = maxX - 1;
    }
    return map;
  };
  const original = { hall: -14, holding: -14, lowerZ: -15 };
  // Run spans maxX − 1.6 .. maxX − 0.4; the walkway is what is left between it and the wall face.
  const clear = (maxX: number): number => maxX - 1.6 - 6 - 0.125;
  const diameter = 2 * feel.body.radius;
  const wide = 6 + 1.6 + 0.125 + diameter;
  assert.ok(clear(wide) >= diameter - 1e-9);
  assert.deepEqual(ontoRun(validateMap(widen(stairwellMap(original), wide + 0.01)).errors), []);
  assert.equal(ontoRun(validateMap(widen(stairwellMap(original), wide - 0.05)).errors).length, 2);
});

test('a door in the end wall needs a landing between it and the flight', () => {
  const map = stairwellMap();
  // The yard side of the stairhead: a door in the south end wall, straight ahead of the top step.
  map.rooms.push({ id: 'yard', floor: 0, footprint: { minX: -2, minZ: -8, maxX: 8, maxZ: -2 }, ceilingHeight: 2.4, tags: ['exterior'], allowSingleEntry: 'Fixture' });
  map.connections.push({ id: 'end-door', kind: 'door', rooms: ['yard', 'stairs-up'], at: 7, width: 1.2, top: 2.1, hinge: 'min' });
  assert.deepEqual(validateMap(map).errors, []);
  const flight = map.connections.find(entry => entry.id === 'flight');
  if (!flight || flight.kind !== 'stairs') throw new Error('expected stairs connection');
  flight.upper.position.z = -8.4;   // top step at the door
  assert.match(ontoRun(validateMap(map).errors).join(), /"end-door"/);
});

test('windows are not judged: they are not a walking route', () => {
  const map = stairwellMap({ hall: -14, holding: -14, lowerZ: -15 });
  Object.assign(map.connections[0], { kind: 'window', sill: 0.9, top: 2.2 });
  delete (map.connections[0] as { hinge?: unknown }).hinge;
  assert.equal(ontoRun(validateMap(map).errors).length, 1);
});

test('Nightingale: the authored east stairwell fails and the corrected map passes', () => {
  assert.deepEqual(validateMap(nightingale), { errors: [], warnings: [] });
  const original = structuredClone(nightingale);
  const connection = (id: string) => original.connections.find(entry => entry.id === id)!;
  const mainHallEast = connection('main-hall-east');
  const holdingEast = connection('holding-east');
  const eastStairs = connection('east-stairs');
  if (mainHallEast.kind === 'stairs' || holdingEast.kind === 'stairs' || eastStairs.kind !== 'stairs') {
    throw new Error('unexpected connection kind');
  }
  mainHallEast.at = -14;
  holdingEast.at = -14;
  eastStairs.lower.position.z = -15;
  const found = ontoRun(validateMap(original).errors);
  assert.equal(found.length, 2, found.join('\n'));
  assert.ok(found.some(error => /"main-hall-east" opens onto the stair run "east-stairs"/.test(error)));
  assert.ok(found.some(error => /"holding-east" opens onto the stair run "east-stairs"/.test(error)));
});

test('stairs steeper than a body can climb at pace get a warning', () => {
  const map = stairwellMap();
  const flight = map.connections.find(entry => entry.kind === 'stairs');
  if (!flight || flight.kind !== 'stairs') throw new Error('expected stairs connection');
  const { steps, riser, tread } = stairGeometry(flight);
  assert.ok(riser <= mapGraph.stairs.maxRiser + 1e-9 && riser <= feel.move.stepHeight);
  assert.ok(tread >= feel.body.radius);
  assert.equal(steps, 16);
  // Shorten the run until a tread is narrower than the body: it would stall on every riser.
  flight.lower.position.z = flight.upper.position.z - (steps * feel.body.radius - 0.2);
  const { errors, warnings } = validateMap(map);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some(warning => /"flight" is too steep/.test(warning)));
});

test('Nightingale stairs: riser, tread and pitch are inside the walking limits', () => {
  const report = Object.fromEntries(
    nightingale.connections
      .filter((entry): entry is Extract<MapGraphConnection, { kind: 'stairs' }> => entry.kind === 'stairs')
      .map(stair => [stair.id, stairGeometry(stair)]),
  );
  for (const { riser, tread, pitchDegrees } of Object.values(report)) {
    assert.ok(riser <= feel.move.stepHeight - 0.05, 'riser well under the step height');
    assert.ok(tread >= feel.body.radius, 'tread at least a body radius');
    assert.ok(pitchDegrees <= mapGraph.stairs.maxPitchDegrees);
  }
  assert.equal(report['west-stairs'].steps, 16);
  assert.equal(report['east-stairs'].steps, 16);
});
