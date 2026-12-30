import type { MissionData } from '../../types/index.ts';

const rescue = {
  id: 'rescue-01',
  name: 'Nightfall',
  mapId: 'compound-a',
  difficulty: 1,
  timeOfDay: 'night',
  restrictedGear: ['breaching-charge'],
  objectives: [{
    id: 'rescue-target',
    type: 'rescue',
    target: 'hostage-1',
    optional: false,
    state: 'pending',
    completeOn: { event: 'entity-reached', entity: 'hostage-1', zone: 'extraction' },
    failOn: { event: 'entity-died', entity: 'hostage-1' },
  }],
  enemySpawns: [
    { id: 'gate-guard', archetype: 'guard', position: { x: 11, y: 0, z: 18 } },
    { id: 'yard-guard', archetype: 'guard', position: { x: -3, y: 0, z: -4 } },
  ],
  civilianSpawns: [{ id: 'hostage-1', role: 'hostage', position: { x: 4, y: 0, z: -10 }, behavior: 'cower' }],
  insertionPoints: [
    { id: 'front', name: 'Front gate', exposure: 'high', position: { x: 14, y: 0, z: 24 } },
    { id: 'service', name: 'Service entrance', exposure: 'low', position: { x: -24, y: 0, z: 5 } },
  ],
  extractionPoint: { position: { x: 25, y: 0, z: -21 } },
  intel: { estimatedEnemies: '2', notes: 'Escort the hostage out of the compound.' },
} satisfies MissionData;

export default rescue;
