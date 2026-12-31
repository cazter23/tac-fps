import type {
  CivilianRole,
  EnemySpawn,
  MissionData,
  MissionIntelMisinformation,
  NamedMapGraphAnchor,
  Vec3,
} from '../../types/index.ts';
import rescue from './rescue-01.ts';
import intel from './intel-01.ts';
import hvt from './hvt-01.ts';
import { nightingale } from '../maps/nightingale.ts';

type PreviewOptions = Omit<Partial<MissionData>, 'briefingText' | 'intel'> & {
  guards: number;
  briefingText: string;
  floorPlanId?: string;
  targetLocation?: string;
  misinformation?: MissionIntelMisinformation;
};

function previewMission(template: MissionData, {
  guards, briefingText, floorPlanId, targetLocation, misinformation, ...mission
}: PreviewOptions): MissionData {
  const copy = structuredClone(template);
  const enemySpawns: EnemySpawn[] = mission.enemySpawns ?? [
    ...copy.enemySpawns,
    ...Array.from({ length: guards - copy.enemySpawns.length }, (_, index): EnemySpawn => {
      const x = (index + 1) * 3;
      return {
        id: 'patrol-' + (index + 1), archetype: 'guard', position: { x, y: 0, z: -6 },
        patrolRoute: [{ x, y: 0, z: -6, wait: 4 }, { x, y: 0, z: 6, wait: 8 }],
      };
    }),
  ];
  return {
    ...copy, ...mission, mapId: (mission.mapId ?? mission.environment) as string, briefingText,
    intelTruth: { floorPlanId, targetLocation },
    intelMisinformation: misinformation,
    enemySpawns,
    intel: { estimatedEnemies: String(guards), notes: briefingText },
  };
}

type AnchorSelection = { position: Vec3; role?: CivilianRole };

function missionAnchor(anchorId: string): AnchorSelection {
  const found = nightingale.anchors.find(anchor => anchor.id === anchorId) as NamedMapGraphAnchor | undefined;
  const { position, role } = found!;
  return { position: { ...position }, ...(role && { role }) };
}

const nightingaleGuards: EnemySpawn[] = [
  { id: 'gate-guard', archetype: 'guard', ...missionAnchor('gate-post') },
  { id: 'yard-guard', archetype: 'guard', ...missionAnchor('yard-post') },
  ...Array.from({ length: 4 }, (_, index) => {
    const id = index + 1;
    const north = missionAnchor(`yard-lane-${id}-north`).position;
    const south = missionAnchor(`yard-lane-${id}-south`).position;
    return {
      id: `patrol-${id}`, archetype: 'guard', position: north,
      patrolRoute: [{ ...north, wait: 4 }, { ...south, wait: 8 }],
    };
  }),
  // PLACEHOLDER layout (task 004, owner decision 2026-11-09): three of the yard patrols moved
  // indoors so the building can be played. One in the ground hall watching the front door, one in
  // the holding room beside the hostage, one walking the west stairs between floors. This is NOT
  // the mission's design; real guard placement and patrols replace it (and the yard lanes above,
  // which are still a generated row).
  { id: 'hall-guard', archetype: 'guard', ...missionAnchor('hall-post'), yaw: Math.PI },
  { id: 'holding-guard', archetype: 'guard', ...missionAnchor('holding-post'), yaw: -Math.PI / 2 },
  (() => {
    const top = missionAnchor('west-stair-top').position;
    const foot = missionAnchor('west-stair-foot').position;
    return {
      id: 'stair-patrol', archetype: 'guard', position: top,
      patrolRoute: [{ ...top, wait: 6 }, { ...foot, wait: 6 }],
    };
  })(),
];

const lullaby = previewMission(hvt, {
  id: 'lullaby', name: 'Lullaby', environment: 'residential', difficulty: 2, guards: 4,
  briefingText: 'Take the crime boss alive. His family is home.',
  floorPlanId: 'villa-upper-floor', targetLocation: 'Primary bedroom',
  deploymentUnavailable: 'Live deployment unavailable. Capturing a target is planned.',
  alertRules: [{ level: 'alarm', effect: 'target-flees', target: 'commander' }],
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
    guards: nightingaleGuards.length,
    enemySpawns: nightingaleGuards,
    civilianSpawns: [{ id: 'hostage-1', behavior: 'cower', ...missionAnchor('holding-position') }],
    insertionPoints: [
      { id: 'front', name: 'Front gate', exposure: 'high', ...missionAnchor('front-approach') },
      { id: 'service', name: 'Service entrance', exposure: 'low', ...missionAnchor('service-approach') },
    ],
    extractionPoint: missionAnchor('extraction-approach'),
    // The rescue template's objective, plus leaving together (as Graybox Rescue has).
    objectives: [
      { ...rescue.objectives[0], label: 'Rescue the aid worker' },
      {
        id: 'extract', label: 'Reach extraction together', type: 'extract', target: 'player', optional: false, state: 'pending',
        completeOn: { event: 'entity-reached', entity: 'player', zone: 'extraction' },
        failOn: { event: 'entity-died', entity: 'player' },
      },
    ],
    resultTitles: { success: 'Aid worker extracted', failed: 'Operation failed', 'hostage-dead': 'Aid worker lost', 'player-dead': 'You died' },
    alertRules: [{ level: 'alarm', effect: 'reinforcements', delaySeconds: 30 }],
    handlerRadio: {
      suspicious: "They're looking for something. Stay low.",
      alarm: "You're made. Expect company.",
      reinforcements: { 'front-approach': 'Vehicles at the front gate. Two more coming in.' },
    },
    // The Alarm's reinforcements come in by the front gate (owner decision 2026-11-09).
    reinforcementSpawns: {
      'front-approach': [0, 2].map(offset => {
        const { position } = missionAnchor('front-approach');
        return { archetype: 'guard', position: { ...position, x: position.x + offset }, yaw: 0 };
      }),
    },
    briefingText: 'Recover an aid worker held by militia in a mountain compound.',
    floorPlanId: 'mountain-compound-survey', targetLocation: 'Main building basement',
  }),
  previewMission(rescue, {
    id: 'proxy', name: 'Proxy', environment: 'research-facility', difficulty: 1, guards: 6,
    briefingText: 'Extract a researcher from a rival lab. The client says she wants to leave.',
    floorPlanId: 'biotech-wing-as-built', targetLocation: 'West laboratory',
    civilianSpawns: [
      { id: 'hostage-1', role: 'hostage', position: { x: 4, y: 0, z: -10 }, behavior: 'flee' },
      { id: 'lab-tech', position: { x: 4, y: 0, z: -6 }, behavior: 'flee' },
    ],
  }),
  previewMission(intel, {
    id: 'ledger', name: 'Ledger', environment: 'warehouse', difficulty: 1, guards: 9, timeOfDay: 'dawn',
    alertRules: [{ level: 'alarm', effect: 'intel-wiped', target: 'radio-ledger' }],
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
] satisfies MissionData[];
