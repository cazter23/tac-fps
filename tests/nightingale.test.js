import assert from 'node:assert/strict';
import test from 'node:test';
import { nightingale } from '../src/config/nightingale.js';
import rescue from '../src/config/missions/rescue-01.js';
import { derivePlan, deriveWalkableOutline, deriveWalls } from '../src/mapgraph/derive.js';
import { validateMap } from '../src/mapgraph/validateMap.js';
import { loadMission } from '../src/mission/loadMission.js';

test('Nightingale validates clean and every room has at least two traversable entrances', () => {
  assert.deepEqual(validateMap(nightingale), { errors: [], warnings: [] });
  const { links } = deriveWalkableOutline(nightingale);
  const count = new Map(nightingale.rooms.map(room => [room.id, 0]));
  for (const link of links) {
    const rooms = link.kind === 'stairs' ? [link.lower.roomId, link.upper.roomId] : link.rooms;
    for (const id of rooms) count.set(id, count.get(id) + 1);
  }
  for (const [id, entrances] of count) assert.ok(entrances >= 2, id);
  assert.equal(links.filter(link => link.kind === 'stairs').length, 2);
  const walls = deriveWalls(nightingale).segments;
  assert.ok(walls.some(segment => segment.floor === 0 && segment.axis === 'x' && segment.at === -20
    && segment.from === -22 && segment.to === 22));
  assert.ok(walls.some(segment => segment.floor === 0 && segment.axis === 'z' && segment.at === -22));
  assert.equal(nightingale.ambientEmitters[0].kind, 'generator');
});

test('Nightingale mission gets positions from the graph and retains its guard and entry coordinates', () => {
  const mission = loadMission('nightingale');
  assert.equal(mission.mapId, nightingale.id);
  assert.equal(mission.enemySpawns.length, 9);
  assert.deepEqual(mission.enemySpawns.slice(0, 2), rescue.enemySpawns);
  for (const [index, spawn] of mission.enemySpawns.entries()) {
    const anchor = nightingale.enemySpawns[index];
    assert.equal(spawn.id, anchor.id);
    assert.deepEqual(spawn.position, anchor.position);
    assert.ok(!Object.hasOwn(spawn, 'roomId'));
    if (index < 2) continue;
    const x = (index - 1) * 3;
    assert.equal(spawn.id, `patrol-${index - 1}`);
    assert.deepEqual(spawn.position, { x, y: 0, z: -6 });
    assert.deepEqual(spawn.patrolRoute, [{ x, y: 0, z: -6, wait: 4 }, { x, y: 0, z: 6, wait: 8 }]);
    assert.deepEqual(spawn.patrolRoute, anchor.patrolRoute.map(({ position, wait }) => ({ ...position, wait })));
  }
  assert.deepEqual(mission.insertionPoints, rescue.insertionPoints);
  assert.deepEqual(mission.insertionPoints.map(entry => entry.position), nightingale.insertionPoints.map(entry => entry.position));
  assert.deepEqual(mission.extractionPoint, rescue.extractionPoint);
  assert.deepEqual(mission.extractionPoint.position, nightingale.extractionPoint.position);
  const [hostage] = nightingale.civilianSpawns;
  assert.equal(nightingale.rooms.find(room => room.id === hostage.roomId).floor, -1);
  assert.deepEqual(mission.civilianSpawns[0].position, hostage.position);
  assert.equal(mission.objectives[0].target, hostage.id);
});

test('Nightingale floor plans show separate floors, stairs and ground-level markers', () => {
  const ground = derivePlan(nightingale, 0);
  const basement = derivePlan(nightingale, -1);
  assert.equal(ground.filter(shape => shape.type === 'stairs-down').length, 2);
  assert.equal(ground.filter(shape => shape.type === 'insertion').length, 2);
  assert.equal(ground.filter(shape => shape.type === 'extraction').length, 1);
  assert.equal(basement.filter(shape => shape.type === 'stairs-up').length, 2);
  assert.ok(basement.some(shape => shape.id === 'holding-room'));
  assert.ok(!ground.some(shape => shape.id === 'holding-room'));
  assert.ok(![...ground, ...basement].some(shape => shape.id === 'hostage-1'));
});
