import rescue from './rescue-01.js';
import intel from './intel-01.js';
import hvt from './hvt-01.js';
import { nightingale } from '../nightingale.js';

function previewMission(template, { guards, briefingText, floorPlanId, targetLocation, misinformation, ...mission }) {
  const copy = structuredClone(template);
  const enemySpawns = mission.enemySpawns ?? [
    ...copy.enemySpawns,
    ...Array.from({ length: guards - copy.enemySpawns.length }, (_, index) => {
      const x = (index + 1) * 3;
      return {
        id: 'patrol-' + (index + 1), archetype: 'guard', position: { x, y: 0, z: -6 },
        patrolRoute: [{ x, y: 0, z: -6, wait: 4 }, { x, y: 0, z: 6, wait: 8 }],
      };
    }),
  ];
  return {
    ...copy, ...mission, mapId: mission.mapId ?? mission.environment, briefingText,
    intelTruth: { floorPlanId, targetLocation },
    intelMisinformation: misinformation,
    enemySpawns,
    intel: { estimatedEnemies: String(guards), notes: briefingText },
  };
}

function missionAnchor({ roomId, position, ...entry }) {
  return { ...entry, position: { ...position } };
}

function missionGuard({ patrolRoute, ...guard }) {
  const spawn = missionAnchor(guard);
  if (!patrolRoute) return spawn;
  return {
    ...spawn,
    patrolRoute: patrolRoute.map(({ position, wait, yaw }) => ({
      ...position, ...(wait !== undefined && { wait }), ...(yaw !== undefined && { yaw }),
    })),
  };
}

const lullaby = previewMission(hvt, {
  id: 'lullaby', name: 'Lullaby', environment: 'residential', difficulty: 2, guards: 4,
  briefingText: 'Take the crime boss alive. His family is home.',
  floorPlanId: 'villa-upper-floor', targetLocation: 'Primary bedroom',
  civilianSpawns: [
    { id: 'family-1', position: { x: -4, y: 0, z: -4 }, behavior: 'cower' },
    { id: 'family-2', position: { x: -6, y: 0, z: -6 }, behavior: 'cower' },
  ],
});
lullaby.objectives[1].completeOn = { event: 'entity-captured', entity: 'commander' };
lullaby.objectives[1].failOn = { event: 'entity-died', entity: 'commander' };

export const contractMissions = [
  previewMission(rescue, {
    id: 'nightingale', name: nightingale.name, environment: 'compound', difficulty: 1,
    mapId: nightingale.id,
    guards: nightingale.enemySpawns.length,
    enemySpawns: nightingale.enemySpawns.map(missionGuard),
    civilianSpawns: nightingale.civilianSpawns.map(missionAnchor),
    insertionPoints: nightingale.insertionPoints.map(missionAnchor),
    extractionPoint: missionAnchor(nightingale.extractionPoint),
    briefingText: 'Recover an aid worker held by militia in a mountain compound.',
    floorPlanId: 'mountain-compound-survey', targetLocation: 'Main building basement',
  }),
  previewMission(rescue, {
    id: 'proxy', name: 'Proxy', environment: 'research-facility', difficulty: 1, guards: 6,
    briefingText: 'Extract a researcher from a rival lab. The client says she wants to leave.',
    floorPlanId: 'biotech-wing-as-built', targetLocation: 'West laboratory',
    civilianSpawns: [
      { id: 'hostage-1', position: { x: 4, y: 0, z: -10 }, behavior: 'flee' },
      { id: 'lab-tech', position: { x: 4, y: 0, z: -6 }, behavior: 'flee' },
    ],
  }),
  previewMission(intel, {
    id: 'ledger', name: 'Ledger', environment: 'warehouse', difficulty: 1, guards: 9, timeOfDay: 'dawn',
    briefingText: 'Recover a laptop from a dockside warehouse before the police raid.',
    floorPlanId: 'bonded-warehouse-current', targetLocation: 'Dispatch office',
    misinformation: { estimatedEnemies: 4, floorPlanId: 'bonded-warehouse-pre-renovation' },
  }),
  lullaby,
  previewMission(rescue, {
    id: 'breakwater', name: 'Breakwater', environment: 'warehouse', difficulty: 3, guards: 12,
    briefingText: 'Extract a port inspector held in a bonded warehouse.',
    floorPlanId: 'bonded-warehouse-annex', targetLocation: 'Cold-storage annex',
  }),
  previewMission(intel, {
    id: 'glasshouse', name: 'Glasshouse', environment: 'research-facility', difficulty: 2, guards: 8,
    briefingText: 'Retrieve prototype test logs from a secured development wing.',
    floorPlanId: 'prototype-wing-survey', targetLocation: 'Secure test lab',
  }),
  previewMission(intel, {
    id: 'switchback', name: 'Switchback', environment: 'compound', difficulty: 2, guards: 10,
    briefingText: 'Remove a ledger from a hilltop depot before a rival crew takes it.',
    floorPlanId: 'hilltop-depot-survey', targetLocation: 'Stores office',
    misinformation: { floorPlanId: 'hilltop-depot-pre-expansion' },
  }),
  previewMission(intel, {
    id: 'long-shadow', name: 'Long Shadow', environment: 'residential', difficulty: 3, guards: 9,
    briefingText: 'Recover a stolen data drive from a security consultant’s estate.',
    floorPlanId: 'consultant-estate-survey', targetLocation: 'Ground-floor study',
  }),
];
