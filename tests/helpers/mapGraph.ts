import type { Footprint } from '../../src/types/common.ts';
import type { MapGraph, MapGraphAnchor, MapGraphConnection, MapGraphRoom } from '../../src/types/world.ts';

export interface RoomOptions {
  floor?: number;
  tags?: string[];
  ceilingHeight?: number;
  allowSingleEntry?: string;
}

export interface StairwellMapOptions {
  hall?: number;
  holding?: number;
  lowerZ?: number;
}

export const footprint = (minX: number, minZ: number, maxX: number, maxZ: number): Footprint => ({
  minX,
  minZ,
  maxX,
  maxZ,
});

export const point = (roomId: string, x: number, z: number, y = 0): MapGraphAnchor => ({
  roomId,
  position: { x, y, z },
});

export const room = (
  id: string,
  bounds: Footprint,
  { floor = 0, tags = ['interior'], ceilingHeight = 3, allowSingleEntry }: RoomOptions = {},
): MapGraphRoom => ({
  id,
  floor,
  footprint: bounds,
  ceilingHeight,
  tags,
  ...(allowSingleEntry !== undefined ? { allowSingleEntry } : {}),
});

// A hall beside a 2 m wide stairwell, stacked over a holding room and its stairwell: the shape of
// Nightingale's east stairs. The straight flight fills the stairwell wall to wall, so a side door
// only works at the head (ground floor) or the foot (basement) of the run.
//   doors: { hall, holding } = the Z centre of each side door      lowerZ = the foot of the run
export function stairwellMap({ hall = -8.9, holding = -15.2, lowerZ = -14.5 }: StairwellMapOptions = {}): MapGraph {
  const single = (entry: MapGraphRoom): MapGraphRoom => ({ ...entry, allowSingleEntry: 'Stairwell fixture' });
  const door = (id: string, a: string, b: string, at: number): MapGraphConnection => ({
    id,
    kind: 'door',
    rooms: [a, b],
    at,
    width: 1.2,
    top: 2.1,
    hinge: 'max',
  });
  return {
    id: 'stairwell',
    name: 'Stairwell',
    wallThickness: 0.25,
    floors: [{ floor: 0, y: 0 }, { floor: -1, y: -3.2 }],
    rooms: [
      room('hall', footprint(-2, -16, 6, -8)),
      room('stairs-up', footprint(6, -16, 8, -8), { tags: ['interior', 'stairwell'] }),
      room('holding', footprint(-2, -16, 6, -8), { floor: -1 }),
      room('stairs-down', footprint(6, -16, 8, -8), { floor: -1, tags: ['interior', 'stairwell'] }),
    ].map(single),
    connections: [
      door('hall-door', 'hall', 'stairs-up', hall),
      door('holding-door', 'holding', 'stairs-down', holding),
      { id: 'flight', kind: 'stairs', lower: point('stairs-down', 7, lowerZ, -3.2), upper: point('stairs-up', 7, -9.5), width: 1.2 },
    ],
    cover: [],
    anchors: [
      { id: 'hall-post', ...point('hall', 2, -12) },
      { id: 'holding-post', ...point('holding', 2, -12, -3.2) },
    ],
    ambientEmitters: [],
  };
}

export function exampleMap(): MapGraph {
  return {
    id: 'example',
    name: 'Example',
    wallThickness: 0.2,
    floors: [{ floor: 0, y: 0 }],
    rooms: [room('a', footprint(0, 0, 4, 4)), room('b', footprint(4, 0, 8, 4))]
      .map((entry): MapGraphRoom => ({ ...entry, allowSingleEntry: 'Two-room geometry fixture' })),
    connections: [{ id: 'entry', kind: 'door', rooms: ['a', 'b'], at: 2, width: 1, top: 2, hinge: 'min' }],
    cover: [],
    anchors: [
      { id: 'guard', ...point('b', 6, 2) },
      { id: 'patrol waypoint', ...point('b', 6, 3) },
      { id: 'hostage', ...point('b', 7, 2) },
      { id: 'start', ...point('a', 1, 1) },
      { id: 'extractionPoint', ...point('a', 2, 2) },
    ],
    ambientEmitters: [],
  };
}
