export const codenameRules = {
  alertOrder: ['unaware', 'suspicious', 'alarm'],
  loudAlert: 'alarm',
  ghostFallbackAlert: 'unaware',
  // Highest priority first. An earned title only changes on promotion.
  titles: [
    { id: 'phantom', name: 'the Phantom', minimum: { ghostClears: 3 } },
    { id: 'hurricane', name: 'the Hurricane', minimum: { loudRuns: 3 }, maximum: { quietRuns: 0 } },
    { id: 'mediator', name: 'the Mediator', minimum: { nonLethalTakedowns: 3 }, dominates: ['nonLethalTakedowns', 'kills'] },
    { id: 'reaper', name: 'the Reaper', minimum: { kills: 3 }, dominates: ['kills', 'nonLethalTakedowns'] },
    { id: 'liability', name: 'the Liability', minimum: { civiliansKilled: 3 } },
  ],
};

export const startingCareer = {
  runs: 0, ghostClears: 0, peakAlert: null, quietRuns: 0, loudRuns: 0,
  kills: 0, nonLethalTakedowns: 0, civiliansKilled: 0, codename: null,
};
