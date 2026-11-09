// M1 gray box: a walled compound with three box buildings, doorways, a window to vault
// through, and low cover outside. Map shape: CONTRACTS.md → "Map". −Z is "north".
const door = (at, width = 1.0) => ({ at, width, height: 2.1 });
// 1.3 m tall opening: too short to stand through, tall enough to vault crouched (1.15 m).
const window_ = (at, width = 1.2) => ({ at, width, sill: 0.9, height: 2.2 });

export const graybox = {
  id: 'graybox',
  name: 'Gray Box',
  size: 120,
  playerSpawn: { x: 0, z: 34, yaw: 0 },

  ambientEmitters: [
    { id: 'shed-generator', kind: 'generator', position: { x: 12, y: 0, z: 12 }, radius: 12 },
    { id: 'yard-wind', kind: 'wind', floor: 0, footprint: { minX: -22, minZ: -22, maxX: 22, maxZ: 22 }, gain: 0.55 },
  ],

  reinforcementSpawns: {
    'east-breach': [{
      archetype: 'guard',
      position: { x: 25, y: 0, z: -10 },
      yaw: Math.PI / 2,
    }, {
      archetype: 'guard',
      position: { x: 27, y: 0, z: -10 },
      yaw: Math.PI / 2,
    }],
  },

  // Freestanding walls: compound perimeter + low cover.
  walls: [
    // Perimeter (2.4 m, 0.3 thick). Gate in the south wall, a side door west, a breach gap east.
    { x1: -22, z1: 22, x2: 22, z2: 22, height: 2.4, thickness: 0.3, openings: [{ at: 0, width: 4, height: 2.4 }] },
    { x1: -22, z1: -22, x2: 22, z2: -22, height: 2.4, thickness: 0.3 },
    { x1: -22, z1: -22, x2: -22, z2: 22, height: 2.4, thickness: 0.3, openings: [door(8)] },
    { x1: 22, z1: -22, x2: 22, z2: 22, height: 2.4, thickness: 0.3, openings: [{ at: -10, width: 2, height: 2.4 }] },
    // Low walls to vault over.
    { x1: -7, z1: 28, x2: -2.5, z2: 28, height: 0.9, thickness: 0.3 },
    { x1: 5, z1: 16, x2: 9, z2: 16, height: 1.0, thickness: 0.3 },
  ],

  buildings: [
    {
      id: 'house-a', x: -8, z: 6, width: 10, depth: 8, height: 3, wall: 0.2, roof: true,
      openings: { south: [door(-2)], east: [window_(2)], north: [door(3)] },
      interior: [
        { x1: -5, z1: 0, x2: 5, z2: 0, openings: [door(2.5)] },          // front / back rooms
        { x1: 0.5, z1: -4, x2: 0.5, z2: 0, openings: [door(-2, 0.9)] },  // splits the back room
      ],
    },
    {
      id: 'house-b', x: 9, z: -8, width: 12, depth: 9, height: 3, wall: 0.2, roof: true,
      openings: { south: [door(3)], west: [door(2)], north: [window_(-3)], east: [window_(-1.5, 1.0)] },
      interior: [
        { x1: -6, z1: 1.5, x2: 6, z2: 1.5, openings: [door(-3), door(3)] },  // hallway along the south
        { x1: 0, z1: -4.5, x2: 0, z2: 1.5, openings: [] },                   // two rooms off it
      ],
    },
    {
      id: 'shed', x: 12, z: 12, width: 4, depth: 4, height: 2.6, wall: 0.2, roof: true,
      openings: { north: [door(0)] },
      interior: [],
    },
  ],

  // Doors sit in existing doorways (x/z = slab centre, axis = which way the width runs).
  // Closed to start; F opens, the kick key kicks (loud). See world/door.js.
  doors: [
    { id: 'house-a-front', x: -10, z: 9.9, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' },   // house-a south
    { id: 'house-a-inner', x: -5.5, z: 6, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' },    // between its two rooms
    { id: 'shed', x: 12, z: 10.1, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' },            // shed north
  ],

  // Loose boxes: x/z = centre, y = base (default 0).
  boxes: [
    { x: 4, z: 28, width: 1.2, depth: 1.2, height: 0.6, kind: 'prop' },    // climb onto
    { x: 7, z: 30, width: 1.0, depth: 1.0, height: 1.5, kind: 'prop' },    // too tall to vault
    { x: -12, z: 30, width: 2.4, depth: 2.4, height: 1.1, kind: 'prop' },  // climb onto, look over
    { x: 0, z: 2, width: 1.2, depth: 1.2, height: 0.9, kind: 'prop' },     // cover in the yard
    { x: -2, z: 14, width: 2.0, depth: 0.8, height: 1.0, kind: 'prop' },
    { x: 16, z: 4, width: 1.0, depth: 1.0, height: 1.0, kind: 'prop' },
  ],
};
