import type { MissionData } from '../../types/index.ts';

const intel = {
  id: 'intel-01',
  name: 'Cold Signal',
  mapId: 'compound-a',
  difficulty: 2,
  timeOfDay: 'night',
  objectives: [{
    id: 'intel-target',
    type: 'intel',
    target: 'radio-ledger',
    optional: false,
    state: 'pending',
    completeOn: { event: 'intel-extracted', entity: 'radio-ledger', zone: 'extraction' },
  }],
  enemySpawns: [
    { id: 'gate-guard', archetype: 'guard', position: { x: 11, y: 0, z: 18 } },
    { id: 'yard-guard', archetype: 'guard', position: { x: -3, y: 0, z: -4 } },
  ],
  civilianSpawns: [],
  itemSpawns: [{ id: 'radio-ledger', position: { x: 8, y: 0, z: -10 } }],
  insertionPoints: [
    { id: 'front', name: 'Front gate', exposure: 'high', position: { x: 14, y: 0, z: 24 } },
    { id: 'service', name: 'Service entrance', exposure: 'low', position: { x: -24, y: 0, z: 5 } },
  ],
  extractionPoint: { position: { x: 25, y: 0, z: -21 } },
  intel: { estimatedEnemies: '2', notes: 'Recover the radio ledger and bring it to extraction.' },
} satisfies MissionData;

export default intel;
