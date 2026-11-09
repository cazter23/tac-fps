import assert from 'node:assert/strict';
import test from 'node:test';
import { feel } from '../src/config/feel.js';
import { mapGraph } from '../src/config/mapGraph.js';
import { validateMap } from '../src/mapgraph/validateMap.js';
import { exampleMap, footprint, point, room } from './helpers/mapGraph.js';

test('edge contact is allowed and a single door needs a stated exception in each room', () => {
  const map = exampleMap();
  for (const room of map.rooms) delete room.allowSingleEntry;
  assert.deepEqual(validateMap(map), {
    errors: ['Room "a" has fewer than two ways in', 'Room "b" has fewer than two ways in'], warnings: [],
  });
  map.rooms[0].allowSingleEntry = '  ';
  assert.ok(validateMap(map).errors.some(error => /nonempty reason/.test(error)));
  map.rooms[0].allowSingleEntry = 'Closet';
  map.rooms[1].allowSingleEntry = 'Utility room';
  assert.deepEqual(validateMap(map), { errors: [], warnings: [] });
});

test('intersecting same-floor rooms and disconnected rooms produce named errors', () => {
  const map = exampleMap();
  map.rooms.push(room('overlap', footprint(7, 1, 9, 3)), room('isolated', footprint(12, 0, 16, 4)));
  const { errors } = validateMap(map);
  assert.ok(errors.some(error => /overlap.*overlaps room "b"/.test(error)));
  assert.ok(errors.some(error => /isolated.*unreachable/.test(error)));
});

test('stacked footprints are legal and a valid stair links floors', () => {
  const map = exampleMap();
  map.floors.push({ floor: -1, y: -3.2 });
  map.rooms.push({ ...room('basement', map.rooms[1].footprint, { floor: -1 }), allowSingleEntry: 'Single stair fixture' });
  map.connections.push({ id: 'stairs', kind: 'stairs', lower: point('basement', 6, 1, -3.2), upper: point('b', 6, 3), width: 1 });
  assert.deepEqual(validateMap(map).errors, []);
  map.connections.at(-1).upper = point('b', 7, 3);
  assert.ok(validateMap(map).errors.some(error => /axis-aligned stair/.test(error)));
  map.connections.at(-1).upper = point('basement', 6, 3, -3.2);
  assert.ok(validateMap(map).errors.some(error => /distinct floors/.test(error)));
});

test('connections must refer to existing rooms that share a wall', () => {
  const map = exampleMap();
  map.connections[0].rooms[1] = 'missing';
  assert.ok(validateMap(map).errors.some(error => /entry.*missing room "missing"/.test(error)));
  map.connections[0].rooms = ['a', 'b'];
  map.rooms[1].footprint = footprint(5, 0, 9, 4);
  assert.ok(validateMap(map).errors.some(error => /entry.*shared wall/.test(error)));
});

test('a gap can span the whole wall but cannot exceed either edge or overlap another gap', () => {
  const map = exampleMap();
  const [door] = map.connections;
  door.width = 4;
  assert.deepEqual(validateMap(map).errors, []);
  for (const values of [{ width: 4.1, at: 2 }, { width: 1, at: 0.4 }]) {
    Object.assign(door, values);
    assert.ok(validateMap(map).errors.some(error => /entry.*does not fit/.test(error)));
  }
  Object.assign(door, { width: 2, at: 1 });
  map.connections.push({ ...door, id: 'second', at: 3 });
  assert.deepEqual(validateMap(map).errors, []);
  map.connections[1].at = 2.9;
  assert.ok(validateMap(map).errors.some(error => /second.*overlaps gap "entry"/.test(error)));
});

test('door hinge, window sill, and top must describe a usable geometry', () => {
  const map = exampleMap();
  map.connections[0].hinge = 'left';
  assert.ok(validateMap(map).errors.some(error => /min or max hinge/.test(error)));
  Object.assign(map.connections[0], { kind: 'window', sill: 1.8, top: 1.5 });
  assert.ok(validateMap(map).errors.some(error => /invalid sill or top/.test(error)));
});

test('window routes count only when the player can fit and clear the sill', () => {
  const map = exampleMap();
  map.connections[0] = {
    id: 'window', kind: 'window', rooms: ['a', 'b'], at: 2, width: 1,
    sill: feel.vault.maxHeight, top: feel.vault.maxHeight + feel.body.crouchHeight,
  };
  assert.deepEqual(validateMap(map).errors, []);
  for (const overrides of [
    { sill: feel.vault.maxHeight + 0.01, top: 2.8 },
    { top: map.connections[0].top - 0.01 },
    { width: 2 * feel.body.radius - 0.01 },
  ]) {
    const candidate = structuredClone(map);
    Object.assign(candidate.connections[0], overrides);
    const { errors, warnings } = validateMap(candidate);
    assert.deepEqual(errors, ['Room "b" is unreachable from \"a\"']);
    assert.deepEqual(warnings, []);
  }
  map.connections.push({ ...exampleMap().connections[0], at: 0.5 });
  assert.deepEqual(validateMap(map), { errors: [], warnings: [] });
});

test('spawn, patrol, insertion and extraction anchors must fit their room and floor', () => {
  const map = exampleMap();
  map.anchors[0].position.x = 10;
  map.anchors[1].position.y = -1;
  map.anchors[2].position.z = 5;
  map.anchors[3].position.x = -1;
  map.anchors[4].roomId = 'unknown';
  const { errors } = validateMap(map);
  for (const issue of [/guard.*outside room/, /patrol waypoint.*outside room/, /hostage.*outside room/,
    /start.*outside room/, /extractionPoint.*missing room/]) {
    assert.ok(errors.some(error => issue.test(error)), String(issue));
  }
});

test('corridor warnings include aligned segments, with side passages and turns breaking the run', () => {
  const map = exampleMap();
  const length = mapGraph.maxStraightCorridor;
  map.rooms = [room('a', footprint(0, 0, length, 4), { tags: ['interior', 'corridor'] })];
  map.connections = [];
  map.anchors = [];
  const warnings = () => validateMap(map).warnings.filter(warning => /runs straight/.test(warning));
  assert.deepEqual(warnings(), []);
  map.rooms.push(room('b', footprint(length, 0, length + 6, 4), { tags: ['interior', 'corridor'] }));
  map.connections.push({ ...exampleMap().connections[0] });
  assert.match(warnings()[0], /a → b/);
  map.rooms.push(room('branch', footprint(6, 4, 8, 6)));
  map.connections.push({ id: 'branch', kind: 'opening', rooms: ['a', 'branch'], at: 7, width: 1, top: 2 });
  assert.deepEqual(warnings(), []);
  map.rooms.pop();
  map.connections.pop();
  map.rooms[1].footprint = footprint(length, 0, length + 2, 6);
  assert.deepEqual(warnings(), []);
});

test('standable cover warnings use step, vault, and standing clearance limits', () => {
  const map = exampleMap();
  map.rooms[0].ceilingHeight = feel.body.standHeight + feel.vault.maxHeight;
  const { stepHeight } = feel.move;
  const { minHeight, maxHeight } = feel.vault;
  const cover = { roomId: 'a', footprint: footprint(1, 1, 2, 2), standable: true };
  const warnings = () => validateMap(map).warnings.filter(warning => /stand.*limits/.test(warning));
  map.cover = [
    { ...cover, id: 'step', height: stepHeight },
    { ...cover, id: 'height-gap', height: (stepHeight + minHeight) / 2 },
    { ...cover, id: 'vault-min', height: minHeight },
    { ...cover, id: 'vault-max', height: maxHeight },
    { ...cover, id: 'tall', height: maxHeight + 0.01 },
    { ...cover, id: 'decoration', height: maxHeight + 0.01, standable: false },
  ];
  assert.deepEqual(warnings().map(message => message.match(/"([^"]+)"/)[1]), ['height-gap', 'tall']);
  map.rooms[0].ceilingHeight -= 0.01;
  assert.ok(warnings().some(message => /vault-max/.test(message)));
});

test('all four emitter kinds are valid and gain can be omitted or zero', () => {
  const map = exampleMap();
  map.ambientEmitters = [
    { id: 'g', kind: 'generator', position: { x: 1, y: 0, z: 1 }, radius: 5 },
    { id: 'tv', kind: 'tv', position: { x: 6, y: 1, z: 1 }, radius: 2, gain: 0 },
    { id: 'r', kind: 'rain', floor: 0, footprint: footprint(0, 0, 4, 4) },
    { id: 'w', kind: 'wind', floor: 0, footprint: footprint(0, 0, 4, 4), gain: 1.5 },
  ];
  assert.deepEqual(validateMap(map).errors, []);
  map.ambientEmitters[0].position.x = Infinity;
  map.ambientEmitters[1].radius = 0;
  map.ambientEmitters[2].footprint.maxX = 0;
  map.ambientEmitters[3].floor = -1;
  map.ambientEmitters[3].gain = -1;
  map.ambientEmitters.push({ id: 'unknown', kind: 'unknown', gain: NaN });
  const { errors } = validateMap(map);
  for (const issue of [/"g".*position/, /"tv".*radius/, /"r".*footprint/, /"w".*floor/,
    /"w".*gain/, /"unknown".*gain/, /"unknown".*unknown emitter/]) {
    assert.ok(errors.some(error => issue.test(error)), String(issue));
  }
});

test('malformed maps report errors without throwing', () => {
  assert.equal(validateMap(null).errors.length, 1);
  const map = exampleMap();
  map.wallThickness = -1;
  map.floors.push({ floor: 0, y: 0 }, { floor: -1, y: 1 });
  map.rooms.push(null, { id: 'bad-room', floor: 0, footprint: footprint(1, 2, 1, 4) });
  map.cover = [{ id: 'bad-cover', roomId: 'a', footprint: footprint(-1, 1, 1, 2), height: 1, standable: true }];
  map.anchors[1] = null;
  map.ambientEmitters = undefined;
  const { errors } = validateMap(map);
  for (const issue of [/wallThickness/, /Duplicate floor/, /increase with floor index/, /rooms\[2\].*object/,
    /bad-room.*footprint/, /bad-cover.*outside room/, /anchors\[1\].*object/, /ambientEmitters must be an array/]) {
    assert.ok(errors.some(error => issue.test(error)), String(issue));
  }
});

for (const [kind, extra] of [['door', { hinge: 'min' }], ['window', { sill: feel.vault.maxHeight }]]) {
  test('a side ' + kind + ' preserves the long-corridor warning', () => {
    const map = exampleMap();
    const length = mapGraph.maxStraightCorridor + 2;
    map.rooms = [
      room('a', footprint(0, 0, length, 4), { tags: ['interior', 'corridor'] }),
      room('b', footprint(4, 4, 8, 8)),
    ].map(entry => ({ ...entry, allowSingleEntry: 'Side passage fixture' }));
    map.anchors = [];
    map.connections = [{
      id: 'side', kind, rooms: ['a', 'b'], at: length / 2, width: 1, top: 2.8, ...extra,
    }];
    const { errors, warnings } = validateMap(map);
    assert.deepEqual(errors, []);
    assert.ok(warnings.some(warning => warning.includes(`Corridor "a" runs straight for ${length} m`)));
  });
}
