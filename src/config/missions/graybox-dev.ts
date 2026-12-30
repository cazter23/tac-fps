import type { MissionData } from '../../types/index.ts';

// yaw 0 faces −Z (north), π faces +Z (south). A patrolRoute is a loop of
// { x, y, z, wait?, yaw? } points: wait = seconds to stand there, yaw = facing while waiting.
export const grayboxDev = {
  id: 'graybox-dev',
  name: 'Graybox Rescue',
  mapId: 'graybox',
  difficulty: 1,
  timeOfDay: 'night',
  environment: 'Graybox compound',
  briefingText: 'Find the hostage in house B and escort them to the south gate extraction zone.',
  resultTitles: { success: 'Hostage extracted', failed: 'Operation failed', 'hostage-dead': 'Hostage lost', 'player-dead': 'You died' },
  objectives: [
    {
      id: 'rescue-hostage', label: 'Rescue hostage', type: 'rescue', target: 'hostage-1', optional: false, state: 'pending',
      completeOn: { event: 'entity-reached', entity: 'hostage-1', zone: 'extraction' },
      failOn: { event: 'entity-died', entity: 'hostage-1' },
    },
    {
      id: 'extract', label: 'Reach extraction together', type: 'extract', target: 'player', optional: false, state: 'pending',
      completeOn: { event: 'entity-reached', entity: 'player', zone: 'extraction' },
      failOn: { event: 'entity-died', entity: 'player' },
    },
  ],
  alertRules: [{ level: 'alarm', effect: 'reinforcements', target: 'east-breach', delaySeconds: 30 }],
  // One-way handler lines (HUD top centre). `reinforcements` is keyed by reinforcement site.
  handlerRadio: {
    suspicious: "They're looking for something. Stay low.",
    alarm: "You're made. Expect company.",
    reinforcements: { 'east-breach': 'Vehicles at the east breach. Two more coming in.' },
  },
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
  enemySpawns: [
    // House-a: walks between the back room and the front room through the (shut) inner door,
    // opening it each time.
    {
      id: 'guard-house-a',
      archetype: 'guard',
      position: { x: -5.5, y: 0, z: 3.6 },
      patrolRoute: [
        { x: -5.5, y: 0, z: 3.6, wait: 4, yaw: Math.PI },
        { x: -5.5, y: 0, z: 8.4, wait: 4, yaw: 0 },
      ],
    },
    // The shed, facing its doorway. Stands guard.
    { id: 'guard-shed', archetype: 'guard', position: { x: 12, y: 0, z: 13.2 }, yaw: 0 },
    // Yard loop between house-a and house-b, behind the crates.
    {
      id: 'guard-yard',
      archetype: 'guard',
      position: { x: 1.5, y: 0, z: -2 },
      patrolRoute: [
        { x: 1.5, y: 0, z: -2, wait: 1.5 },
        { x: 1.5, y: 0, z: 6 },
        { x: -1.5, y: 0, z: 6, wait: 2, yaw: Math.PI },
        { x: -1.5, y: 0, z: -2 },
      ],
    },
    // House-b's hallway, end to end.
    {
      id: 'guard-hall',
      archetype: 'guard',
      position: { x: 5, y: 0, z: -5 },
      patrolRoute: [
        { x: 5, y: 0, z: -5, wait: 2.5, yaw: -Math.PI / 2 },
        { x: 13.5, y: 0, z: -5, wait: 2.5, yaw: Math.PI / 2 },
      ],
    },
  ],
  // The hostage and a civilian are in house B's west room.
  civilianSpawns: [
    { id: 'civilian-1', archetype: 'civilian', position: { x: 4.6, y: 0, z: -10.8 }, yaw: Math.PI / 2, behavior: 'cower' },
    { id: 'hostage-1', role: 'hostage', position: { x: 6, y: 0, z: -9 }, behavior: 'cower' },
  ],
  insertionPoints: [
    { id: 'gate', name: 'South gate', position: { x: 0, y: 0, z: 34 }, yaw: 0, exposure: 'high' },
    { id: 'east', name: 'East breach', position: { x: 27, y: 0, z: -10 }, yaw: Math.PI / 2, exposure: 'low' },
  ],
  extractionPoint: { name: 'South gate extraction', position: { x: 0, y: 0, z: 34 } },
  intel: { estimatedEnemies: '4', notes: 'The hostage is in house B. A civilian is in the same room.' },
} satisfies MissionData;
