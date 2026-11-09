export const footprint = (minX, minZ, maxX, maxZ) => ({ minX, minZ, maxX, maxZ });
export const point = (roomId, x, z, y = 0) => ({ roomId, position: { x, y, z } });
export const room = (id, bounds, { floor = 0, tags = ['interior'], ceilingHeight = 3 } = {}) =>
  ({ id, floor, footprint: bounds, ceilingHeight, tags });

export function exampleMap() {
  return {
    id: 'example', name: 'Example', wallThickness: 0.2, floors: [{ floor: 0, y: 0 }],
    rooms: [room('a', footprint(0, 0, 4, 4)), room('b', footprint(4, 0, 8, 4))],
    connections: [{ id: 'entry', kind: 'door', rooms: ['a', 'b'], at: 2, width: 1, top: 2, hinge: 'min' }],
    cover: [],
    enemySpawns: [{ id: 'guard', archetype: 'guard', ...point('b', 6, 2), patrolRoute: [point('b', 6, 3)] }],
    civilianSpawns: [{ id: 'hostage', behavior: 'cower', ...point('b', 7, 2) }],
    insertionPoints: [{ id: 'start', name: 'Start', exposure: 'low', ...point('a', 1, 1) }],
    extractionPoint: point('a', 2, 2),
    ambientEmitters: [],
  };
}
