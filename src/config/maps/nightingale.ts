import type {
  Footprint,
  HingeSide,
  MapGraph,
  MapGraphAnchor,
  MapGraphConnection,
  MapGraphRoom,
} from '../../types/index.ts';

type Bounds = [number, number, number, number];
type RoomOptions = { floor?: number; tags?: string[]; ceilingHeight?: number };

const footprint = (minX: number, minZ: number, maxX: number, maxZ: number): Footprint =>
  ({ minX, minZ, maxX, maxZ });
const room = (
  id: string,
  bounds: Bounds,
  { floor = 0, tags = ['interior'], ceilingHeight = 3 }: RoomOptions = {},
): MapGraphRoom => ({ id, floor, footprint: footprint(...bounds), ceilingHeight, tags });
const yard = (id: string, bounds: Bounds): MapGraphRoom =>
  room(id, bounds, { tags: ['exterior'], ceilingHeight: 2.4 });
const approach = (id: string, bounds: Bounds): MapGraphRoom =>
  room(id, bounds, { tags: ['exterior', 'open-boundary'], ceilingHeight: 2.4 });
const anchor = (roomId: string, x: number, z: number, y = 0): MapGraphAnchor =>
  ({ roomId, position: { x, y, z } });
const opening = (
  id: string,
  a: string,
  b: string,
  at: number,
  width: number,
  top = 2.1,
): MapGraphConnection => ({ id, kind: 'opening', rooms: [a, b], at, width, top });
const seam = (a: string, b: string, from: number, to: number): MapGraphConnection =>
  opening(`${a}:${b}`, a, b, (from + to) / 2, to - from, 2.4);
const door = (
  id: string,
  a: string,
  b: string,
  at: number,
  hinge: HingeSide = 'min',
): MapGraphConnection => ({ id, kind: 'door', rooms: [a, b], at, width: 1.2, top: 2.1, hinge });
const window = (id: string, a: string, b: string, at: number): MapGraphConnection =>
  ({ id, kind: 'window', rooms: [a, b], at, width: 1.2, top: 2.3, sill: 0.85 });
const basementY = -3.2;

export const nightingale = {
  id: 'nightingale',
  name: 'Nightingale',
  wallThickness: 0.25,
  floors: [{ floor: 0, y: 0 }, { floor: -1, y: basementY }],
  rooms: [
    yard('yard-north', [-22, -20, 22, -16]),
    yard('yard-northwest', [-22, -16, -6, -8]),
    yard('yard-northeast', [8, -16, 22, -8]),
    yard('yard-west', [-22, -8, -18, 4]),
    yard('yard-center', [-10, -8, 22, 4]),
    yard('yard-crossing', [-22, 4, 22, 9]),
    yard('yard-southwest', [-22, 9, 10, 17]),
    yard('yard-southeast', [19, 9, 22, 17]),
    yard('yard-south', [-22, 17, 22, 22]),

    approach('front-approach', [8, 22, 20, 27]),
    approach('service-approach', [-28, -2, -22, 10]),
    approach('extraction-approach', [22, -24, 28, -14]),

    room('main-west', [-6, -16, -2, -8], { tags: ['interior', 'stairwell'] }),
    room('main-hall', [-2, -16, 6, -8]),
    room('main-east', [6, -16, 8, -8], { tags: ['interior', 'stairwell'] }),
    room('basement-west', [-6, -16, -2, -8], { floor: -1, tags: ['interior', 'stairwell'] }),
    room('holding-room', [-2, -16, 6, -8], { floor: -1 }),
    room('basement-east', [6, -16, 8, -8], { floor: -1, tags: ['interior', 'stairwell'] }),

    room('barracks-north', [-18, -8, -10, -4]),
    room('barracks-center', [-18, -4, -10, 0]),
    room('barracks-south', [-18, 0, -10, 4]),

    room('storage-west', [10, 9, 13, 17]),
    room('storage-center', [13, 9, 16, 17]),
    room('storage-east', [16, 9, 19, 17]),
  ],
  connections: [
    // Full-height seams make these rectangles one continuous yard around the buildings.
    seam('yard-north', 'yard-northwest', -22, -6),
    seam('yard-north', 'yard-northeast', 8, 22),
    seam('yard-northwest', 'yard-west', -22, -18),
    seam('yard-northwest', 'yard-center', -10, -6),
    seam('yard-northeast', 'yard-center', 8, 22),
    seam('yard-west', 'yard-crossing', -22, -18),
    seam('yard-center', 'yard-crossing', -10, 22),
    seam('yard-crossing', 'yard-southwest', -22, 10),
    seam('yard-crossing', 'yard-southeast', 19, 22),
    seam('yard-southwest', 'yard-south', -22, 10),
    seam('yard-southeast', 'yard-south', 19, 22),

    opening('front-gate', 'yard-south', 'front-approach', 14, 3, 2.4),
    door('front-postern', 'yard-south', 'front-approach', 18, 'max'),
    door('service-gate', 'yard-crossing', 'service-approach', 5, 'max'),
    opening('service-gap', 'yard-west', 'service-approach', 1, 1.5, 2.4),
    door('extraction-gate', 'yard-north', 'extraction-approach', -18),
    opening('extraction-gap', 'yard-northeast', 'extraction-approach', -15, 1, 2.4),

    // Stairwell doors hinge on the side away from the stairhead or foot, so an open leaf never lies across the way to the stairs.
    door('main-west-entry', 'yard-northwest', 'main-west', -13, 'max'),
    door('main-front-entry', 'yard-center', 'main-hall', 1),
    window('main-window', 'yard-center', 'main-hall', 4),
    door('main-east-entry', 'yard-center', 'main-east', 7, 'max'),
    door('main-hall-west', 'main-west', 'main-hall', -11, 'max'),
    // The east stairwell is 2 m wide, so its flight fills it wall to wall: the hall door sits at
    // the stairhead and the holding-room door at the foot (validateMap rejects a door onto the run).
    door('main-hall-east', 'main-hall', 'main-east', -8.9, 'max'),
    door('holding-west', 'basement-west', 'holding-room', -10),
    door('holding-east', 'holding-room', 'basement-east', -15.2),
    { id: 'west-stairs', kind: 'stairs', lower: anchor('basement-west', -4, -9, basementY), upper: anchor('main-west', -4, -15), width: 1.2 },
    { id: 'east-stairs', kind: 'stairs', lower: anchor('basement-east', 7, -14.5, basementY), upper: anchor('main-east', 7, -9.5), width: 1.2 },

    door('barracks-north-entry', 'yard-center', 'barracks-north', -6),
    door('barracks-side-entry', 'yard-west', 'barracks-center', -2, 'max'),
    door('barracks-south-entry', 'yard-center', 'barracks-south', 2),
    door('barracks-north-hall', 'barracks-north', 'barracks-center', -14),
    door('barracks-south-hall', 'barracks-center', 'barracks-south', -14, 'max'),

    door('storage-west-entry', 'yard-crossing', 'storage-west', 11.5),
    door('storage-center-entry', 'yard-crossing', 'storage-center', 14.5),
    door('storage-east-entry', 'yard-crossing', 'storage-east', 17.5, 'max'),
    door('storage-west-inner', 'storage-west', 'storage-center', 13),
    door('storage-east-inner', 'storage-center', 'storage-east', 13, 'max'),
  ],
  cover: [
    { id: 'truck', roomId: 'yard-southwest', footprint: footprint(-8, 11, -5, 16), height: 2, standable: false },
    { id: 'jeep', roomId: 'yard-south', footprint: footprint(13, 18.5, 16, 20.5), height: 1.45, standable: false },
    { id: 'crossing-crates', roomId: 'yard-crossing', footprint: footprint(-4, 5, -1, 7), height: 0.9, standable: true },
    { id: 'yard-crates', roomId: 'yard-center', footprint: footprint(-6, -2, -4, 0), height: 0.7, standable: true },
  ],
  anchors: [
    { id: 'gate-post', ...anchor('yard-south', 11, 18) },
    { id: 'yard-post', ...anchor('yard-center', -3, -4) },
    ...Array.from({ length: 7 }, (_, index) => index + 1).flatMap(patrol => {
      const x = patrol * 3;
      return [
        { id: `yard-lane-${patrol}-north`, ...anchor('yard-center', x, -6) },
        { id: `yard-lane-${patrol}-south`, ...anchor('yard-crossing', x, 6) },
      ];
    }),
    { id: 'holding-position', role: 'hostage', ...anchor('holding-room', 4, -10, basementY) },
    // PLACEHOLDER interior posts (task 004), so the building is not empty. Real mission design replaces them.
    { id: 'hall-post', ...anchor('main-hall', 2, -12) },
    { id: 'holding-post', ...anchor('holding-room', 0, -13, basementY) },
    { id: 'west-stair-top', ...anchor('main-west', -5.3, -10) },
    { id: 'west-stair-foot', ...anchor('basement-west', -2.8, -8.7, basementY) },
    { id: 'front-approach', ...anchor('front-approach', 14, 24) },
    { id: 'service-approach', ...anchor('service-approach', -24, 5) },
    { id: 'extraction-approach', ...anchor('extraction-approach', 25, -21) },
  ],
  ambientEmitters: [{ id: 'yard-generator', kind: 'generator', position: { x: -16, y: 0, z: -11 }, radius: 7 }],
} satisfies MapGraph;
