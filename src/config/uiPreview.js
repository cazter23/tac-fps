import { progression } from './progression.js';

const compound = {
  mapId: 'compound-a',
  timeOfDay: 'night',
  enemySpawns: [],
  civilianSpawns: [],
  insertionPoints: [
    { id: 'front', name: 'Front gate', exposure: 'high', position: { x: 14, y: 0, z: 24 } },
    { id: 'service', name: 'Service entrance', exposure: 'low', position: { x: -24, y: 0, z: 5 } },
    { id: 'roof', name: 'Roof access', exposure: 'medium', position: { x: 6, y: 4, z: -6 } },
  ],
  extractionPoint: { position: { x: 25, y: 0, z: -21 } },
};

export const previewMissions = [
  {
    ...compound,
    id: 'rescue-01',
    name: 'Nightfall',
    difficulty: 1,
    intel: { estimatedEnemies: '6–8', notes: 'A hostage is being held inside the compound. Confirm their location before committing to an entry.' },
    objectives: [{
      id: 'extract-hostage',
      type: 'rescue',
      target: 'hostage-1',
      optional: false,
      state: 'pending',
      completeOn: { event: 'entity-reached', entity: 'hostage-1', zone: 'extraction' },
      failOn: { event: 'entity-died', entity: 'hostage-1' },
    }],
  },
  {
    ...compound,
    id: 'intel-01',
    name: 'Cold Signal',
    difficulty: 2,
    intel: { estimatedEnemies: '8–12', notes: 'Recover the radio ledger and get out before the perimeter closes.' },
    objectives: [{
      id: 'extract-ledger',
      type: 'intel',
      target: 'radio-ledger',
      optional: false,
      state: 'pending',
      completeOn: { event: 'entity-reached', entity: 'radio-ledger', zone: 'extraction' },
    }],
  },
  {
    ...compound,
    id: 'hvt-01',
    name: 'Black Current',
    difficulty: 3,
    intel: { estimatedEnemies: 'Unknown', notes: 'Identify the field commander before entering the compound.' },
    objectives: [{
      id: 'neutralize-commander',
      type: 'hvt',
      target: 'commander',
      optional: false,
      state: 'pending',
      completeOn: { event: 'entity-died', entity: 'commander' },
    }],
  },
];

export const previewProfile = {
  ...progression.startingProfile,
  currency: 420,
  tierUnlocked: 2,
  unlockedGear: [...progression.startingProfile.unlockedGear, 'flashbang', 'breaching-charge'],
  unlockedPerks: ['hold-breath'],
  completedOps: [{ missionId: 'rescue-01', bestScore: 350, cleanClear: true }],
};

export const previewLoadout = {
  primary: 'rifle-basic',
  secondary: 'pistol-basic',
  gadgets: ['flashbang'],
};

export const previewDebriefs = {
  'rescue-01': {
    missionId: 'rescue-01',
    outcome: 'success',
    timeSeconds: 214,
    shotsFired: 41,
    hits: 33,
    accuracy: 33 / 41,
    civiliansKilled: 0,
    objectiveClean: true,
    currencyEarned: 350,
  },
  'intel-01': {
    missionId: 'intel-01',
    outcome: 'failed',
    timeSeconds: 147,
    shotsFired: 19,
    hits: 8,
    accuracy: 8 / 19,
    civiliansKilled: 1,
    objectiveClean: false,
    currencyEarned: 25,
  },
  'hvt-01': {
    missionId: 'hvt-01',
    outcome: 'success',
    timeSeconds: 268,
    shotsFired: 31,
    hits: 24,
    accuracy: 24 / 31,
    civiliansKilled: 0,
    objectiveClean: true,
    currencyEarned: 475,
  },
};
