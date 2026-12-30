import type { MissionData } from '../../types/index.ts';

const hvt = {
  id: 'hvt-01',
  name: 'Black Current',
  mapId: 'compound-a',
  difficulty: 3,
  timeOfDay: 'night',
  objectives: [{
    id: 'identify-commander',
    type: 'hvt',
    target: 'commander',
    optional: false,
    state: 'pending',
    completeOn: { event: 'tag-placed', entity: 'commander', level: 'identified' },
    failOn: { event: 'entity-died', entity: 'commander' },
  }, {
    id: 'hvt-target',
    type: 'hvt',
    target: 'commander',
    optional: false,
    state: 'pending',
    completeOn: { event: 'entity-died', entity: 'commander' },
  }],
  enemySpawns: [
    { id: 'gate-guard', archetype: 'guard', position: { x: 11, y: 0, z: 18 } },
    { id: 'commander', archetype: 'guard', position: { x: -3, y: 0, z: -4 } },
  ],
  civilianSpawns: [],
  insertionPoints: [
    { id: 'front', name: 'Front gate', exposure: 'high', position: { x: 14, y: 0, z: 24 } },
    { id: 'service', name: 'Service entrance', exposure: 'low', position: { x: -24, y: 0, z: 5 } },
  ],
  extractionPoint: { position: { x: 25, y: 0, z: -21 } },
  intel: { estimatedEnemies: '2', notes: 'Identify and neutralize the commander inside the compound.' },
} satisfies MissionData;

export default hvt;
