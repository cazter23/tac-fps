import assert from 'node:assert/strict';
import test from 'node:test';
import { nightingale } from '../src/config/maps/nightingale.ts';
import rescue from '../src/config/missions/rescue-01.ts';
import { derivePlan, deriveWalkableOutline, deriveWalls } from '../src/mapgraph/derive.ts';
import { validateMap } from '../src/mapgraph/validateMap.ts';
import { loadMission } from '../src/mission/loadMission.ts';

test('Nightingale validates clean and every room has at least two traversable entrances', () => {
  assert.deepEqual(validateMap(nightingale), { errors: [], warnings: [] });
  const { links } = deriveWalkableOutline(nightingale);
  const count = new Map(nightingale.rooms.map(room => [room.id, 0]));
  for (const link of links) {
    const rooms = link.kind === 'stairs' ? [link.lower.roomId, link.upper.roomId] : link.rooms;
    for (const id of rooms) count.set(id, (count.get(id) ?? 0) + 1);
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
  const anchor = (id: string) => {
    const entry = nightingale.anchors.find(entry => entry.id === id);
    assert.ok(entry, id);
    return entry;
  };
  // Two posts and four lane patrols in the yard, then the PLACEHOLDER interior guards (task 004):
  // the ground hall, the holding room, and a patrol on the west stairs between floors.
  const anchors = ['gate-post', 'yard-post', ...[1, 2, 3, 4].map(lane => `yard-lane-${lane}-north`),
    'hall-post', 'holding-post', 'west-stair-top'];
  for (const [index, spawn] of mission.enemySpawns.entries()) {
    const id = anchors[index];
    assert.deepEqual(spawn.position, anchor(id).position);
    assert.ok(!Object.hasOwn(spawn, 'roomId'));
    if (index < 2 || index > 5) continue;
    const x = (index - 1) * 3;
    assert.equal(spawn.id, `patrol-${index - 1}`);
    assert.deepEqual(spawn.position, { x, y: 0, z: -6 });
    assert.deepEqual(spawn.patrolRoute, [{ x, y: 0, z: -6, wait: 4 }, { x, y: 0, z: 6, wait: 8 }]);
    assert.deepEqual(spawn.patrolRoute, [{ ...anchor(id).position, wait: 4 }, { ...anchor(id.replace('north', 'south')).position, wait: 8 }]);
  }
  const [hall, holding, stairs] = mission.enemySpawns.slice(6);
  const roomOf = (id: string) => {
    const room = nightingale.rooms.find(room => room.id === anchor(id).roomId);
    assert.ok(room, id);
    return room;
  };
  assert.deepEqual([hall.id, holding.id, stairs.id], ['hall-guard', 'holding-guard', 'stair-patrol']);
  assert.deepEqual([roomOf('hall-post').id, roomOf('hall-post').floor], ['main-hall', 0]);
  assert.deepEqual([roomOf('holding-post').id, holding.position.y], ['holding-room', -3.2]);
  assert.deepEqual(stairs.patrolRoute, [
    { ...anchor('west-stair-top').position, wait: 6 }, { ...anchor('west-stair-foot').position, wait: 6 },
  ]);
  assert.deepEqual(stairs.patrolRoute?.map(point => point.y), [0, -3.2]);
  assert.deepEqual(mission.insertionPoints, rescue.insertionPoints);
  assert.deepEqual(mission.insertionPoints.map(entry => entry.position), ['front-approach', 'service-approach'].map(id => anchor(id).position));
  assert.deepEqual(mission.extractionPoint, rescue.extractionPoint);
  assert.deepEqual(mission.extractionPoint.position, anchor('extraction-approach').position);
  const hostage = anchor('holding-position');
  assert.ok('role' in hostage);
  assert.equal(hostage.role, 'hostage');
  assert.equal(mission.civilianSpawns[0].role, hostage.role);
  assert.equal(nightingale.rooms.find(room => room.id === hostage.roomId)?.floor, -1);
  assert.deepEqual(mission.civilianSpawns[0].position, hostage.position);
  assert.equal(mission.objectives[0].target, mission.civilianSpawns[0].id);
});

test('Nightingale floor plans show separate floors, stairs and ground-level markers', () => {
  const mission = loadMission('nightingale');
  const ground = derivePlan(nightingale, 0, mission);
  const basement = derivePlan(nightingale, -1, mission);
  assert.equal(ground.filter(shape => shape.type === 'stairs-down').length, 2);
  assert.equal(ground.filter(shape => shape.type === 'insertion').length, 2);
  assert.equal(ground.filter(shape => shape.type === 'extraction').length, 1);
  assert.equal(basement.filter(shape => shape.type === 'stairs-up').length, 2);
  assert.ok(basement.some(shape => shape.id === 'holding-room'));
  assert.ok(!ground.some(shape => shape.id === 'holding-room'));
  assert.ok(![...ground, ...basement].some(shape => shape.id === 'hostage-1'));
});
