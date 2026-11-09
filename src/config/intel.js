export const intelPackages = {
  guards: { label: 'Guard count', field: 'estimatedEnemies', price: { government: 35, corporate: 25, underworld: 15 } },
  patrols: { label: 'Patrol schedules', field: 'patrolSchedules', price: { government: 40, corporate: 35, underworld: 20 } },
  'floor-plan': { label: 'Floor plan', field: 'floorPlanId', price: { government: 30, corporate: 25, underworld: 15 } },
  objective: { label: 'Objective location', field: 'targetLocation', price: { government: 20, corporate: 15, underworld: 10 } },
};

export const intelRules = {
  includedMissions: ['nightingale'],
  corporateGuardOmission: 2,
  underworld: { neutralErrorChance: 0.7, highErrorChance: 0.1, guardUndercount: 3 },
};
