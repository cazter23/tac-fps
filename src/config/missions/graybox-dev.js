// Dev mission for the gray box: just enough Mission data (CONTRACTS.md → "Mission") to place
// guards, patrol routes and a civilian. No objectives yet; the mission runner arrives in M5.
// yaw 0 faces −Z (north), π faces +Z (south). A patrolRoute is a loop of
// { x, z, wait?, yaw? } points: wait = seconds to stand there, yaw = facing while waiting.
export const grayboxDev = {
  id: 'graybox-dev',
  name: 'Gray Box (dev)',
  mapId: 'graybox',
  difficulty: 1,
  timeOfDay: 'night',
  objectives: [],
  enemySpawns: [
    // House-a: walks between the back room and the front room through the (shut) inner door,
    // opening it each time.
    {
      id: 'guard-house-a',
      archetype: 'guard',
      position: { x: -5.5, z: 3.6 },
      patrolRoute: [
        { x: -5.5, z: 3.6, wait: 4, yaw: Math.PI },
        { x: -5.5, z: 8.4, wait: 4, yaw: 0 },
      ],
    },
    // The shed, facing its doorway. Stands guard.
    { id: 'guard-shed', archetype: 'guard', position: { x: 12, z: 13.2 }, yaw: 0 },
    // Yard loop between house-a and house-b, behind the crates.
    {
      id: 'guard-yard',
      archetype: 'guard',
      position: { x: 1.5, z: -2 },
      patrolRoute: [
        { x: 1.5, z: -2, wait: 1.5 },
        { x: 1.5, z: 6 },
        { x: -1.5, z: 6, wait: 2, yaw: Math.PI },
        { x: -1.5, z: -2 },
      ],
    },
    // House-b's hallway, end to end.
    {
      id: 'guard-hall',
      archetype: 'guard',
      position: { x: 5, z: -5 },
      patrolRoute: [
        { x: 5, z: -5, wait: 2.5, yaw: -Math.PI / 2 },
        { x: 13.5, z: -5, wait: 2.5, yaw: Math.PI / 2 },
      ],
    },
  ],
  // One civilian cowering in house-b's west room, off the hallway the hall guard walks.
  civilianSpawns: [
    { id: 'civilian-1', archetype: 'civilian', position: { x: 4.6, z: -10.8 }, yaw: Math.PI / 2, behavior: 'cower' },
  ],
  insertionPoints: [{ id: 'gate', name: 'South gate', position: { x: 0, z: 34 }, exposure: 'high' }],
  extractionPoint: { position: { x: 0, z: 34 } },
  intel: { estimatedEnemies: '4', notes: 'One civilian in the area' },
};
