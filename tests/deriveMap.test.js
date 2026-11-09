import assert from 'node:assert/strict';
import test from 'node:test';
import { derivePlan, deriveWalkableOutline, deriveWalls } from '../src/mapgraph/derive.js';
import { renderPlanSvg } from '../src/mapgraph/renderPlanSvg.js';
import { validateMap } from '../src/mapgraph/validateMap.js';
import { exampleMap, footprint, point, room } from './helpers/mapGraph.js';

test('a shared Z-running wall is emitted once, with a door gap below the lintel', () => {
  const map = exampleMap();
  const { segments, portals } = deriveWalls(map);
  const pieces = segments.filter(segment => segment.axis === 'z' && segment.at === 4);
  assert.deepEqual(pieces.map(({ from, to, minY, maxY, part }) => [from, to, minY, maxY, part]), [
    [0, 1.5, 0, 3, 'wall'],
    [1.5, 2.5, 2, 3, 'lintel'],
    [2.5, 4, 0, 3, 'wall'],
  ]);
  assert.ok(pieces.every(piece => piece.thickness === map.wallThickness && piece.roomIds.join() === 'a,b'));
  assert.deepEqual(portals[0], {
    id: 'entry', kind: 'door', floor: 0, rooms: ['a', 'b'], axis: 'z', at: 4, from: 1.5, to: 2.5,
    width: 1, minY: 0, maxY: 2, thickness: map.wallThickness, hinge: 'min',
  });
  map.connections[0].hinge = 'max';
  assert.equal(deriveWalls(map).portals[0].hinge, 'max');
});

test('partial shared X edges retain the wall outside the overlap and the window sill and lintel', () => {
  const map = exampleMap();
  map.rooms[1].footprint = footprint(1, 4, 3, 7);
  map.rooms[1].ceilingHeight = 4;
  map.connections[0] = { id: 'window', kind: 'window', rooms: ['a', 'b'], at: 2, width: 1, sill: 1, top: 2.5 };
  const pieces = deriveWalls(map).segments.filter(segment => segment.axis === 'x' && segment.at === 4);
  assert.deepEqual(pieces.map(({ from, to, minY, maxY, part }) => [from, to, minY, maxY, part]), [
    [0, 1, 0, 3, 'wall'],
    [1, 1.5, 0, 4, 'wall'],
    [1.5, 2.5, 0, 1, 'sill'],
    [1.5, 2.5, 2.5, 4, 'lintel'],
    [2.5, 3, 0, 4, 'wall'],
    [3, 4, 0, 3, 'wall'],
  ]);
  const plan = derivePlan(map);
  assert.ok(plan.some(shape => shape.type === 'window'));
  assert.ok(!plan.some(shape => shape.type === 'wall' && shape.from.z === 4 && shape.from.x === 1.5));
});

test('open-boundary approach has no exterior walls and a full-height opening clears the shared seam', () => {
  const map = exampleMap();
  map.rooms[1].tags = ['exterior', 'open-boundary'];
  Object.assign(map.connections[0], { kind: 'opening', width: 4, top: 3 });
  const { segments, portals } = deriveWalls(map);
  assert.equal(segments.length, 3);
  assert.ok(segments.every(segment => segment.roomIds.join() === 'a'));
  assert.deepEqual([portals[0].from, portals[0].to], [0, 4]);
});

test('basement walls use world Y; navigation supplies outlines, cover and typed traversable links', () => {
  const map = exampleMap();
  map.floors.push({ floor: -1, y: -4 });
  map.rooms.push({ ...room('basement', map.rooms[0].footprint, { floor: -1 }), allowSingleEntry: 'Single stair fixture' });
  map.connections.push(
    { id: 'stairs', kind: 'stairs', lower: point('basement', 2, 1, -4), upper: point('a', 2, 3), width: 1 },
    { id: 'high-window', kind: 'window', rooms: ['a', 'b'], at: 0.5, width: 1, sill: 1.5, top: 3 },
  );
  map.cover.push({ id: 'crate', roomId: 'basement', footprint: footprint(1, 1, 2, 2), height: 0.6, standable: true });
  assert.deepEqual(validateMap(map).errors, []);
  const before = structuredClone(map);
  const nav = deriveWalkableOutline(map);
  const basement = nav.rooms.find(entry => entry.id === 'basement');
  assert.deepEqual(basement, { id: 'basement', floor: -1, y: -4, outline: [
    { x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }, { x: 0, z: 4 },
  ] });
  assert.equal(nav.obstacles[0].floor, -1);
  assert.equal(nav.obstacles[0].height, 0.6);
  assert.deepEqual(nav.links.map(link => link.kind), ['door', 'stairs']);
  const walls = deriveWalls(map).segments.filter(segment => segment.floor === -1);
  assert.equal(walls.length, 4);
  assert.ok(walls.every(segment => segment.minY === -4 && segment.maxY === -1));
  const mission = { insertionPoints: [map.anchors[3]], extractionPoint: map.anchors[4] };
  const groundPlan = derivePlan(map, 0, mission);
  const basementPlan = derivePlan(map, -1, mission);
  assert.ok(groundPlan.some(shape => shape.type === 'window' && shape.id === 'high-window'));
  assert.ok(groundPlan.some(shape => shape.type === 'stairs-down'));
  assert.ok(groundPlan.some(shape => shape.type === 'insertion'));
  assert.ok(groundPlan.some(shape => shape.type === 'extraction'));
  assert.ok(basementPlan.some(shape => shape.type === 'stairs-up'));
  assert.ok(basementPlan.some(shape => shape.type === 'cover'));
  assert.ok(!basementPlan.some(shape => ['insertion', 'extraction'].includes(shape.type)));
  assert.ok(!groundPlan.some(shape => shape.id === 'guard' || shape.id === 'hostage'));
  nav.links[1].upper.position.x = 0;
  basementPlan[0].footprint.maxX = 5;
  assert.deepEqual(map, before);
});

test('SVG preserves the plan axes and escapes the title', () => {
  const svg = renderPlanSvg([{ type: 'insertion', position: { x: 1, z: -2 } }], 'A & B <Test>');
  assert.match(svg, /<title>A &amp; B &lt;Test&gt;<\/title>/);
  assert.match(svg, /<circle cx="1" cy="-2"/);
  assert.match(renderPlanSvg([]), /viewBox="0 0 1 1"/);
});
