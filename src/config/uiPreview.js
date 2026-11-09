export const previewLoadout = {
  primary: 'rifle-basic',
  secondary: 'pistol-basic',
  gadgets: [],
};

export const hudPreview = {
  stepMs: 2200,
  frames: [
    { phase: 'recon', ammo: 30, noiseLevel: 0, compassBearing: 320,
      objectiveStates: ['active', 'pending'], tagMarkers: [] },
    { phase: 'recon', ammo: 30, noiseLevel: 0.08, compassBearing: 344,
      objectiveStates: ['active', 'pending'],
      tagMarkers: [
        { entity: 'guard', level: 'spotted', x: 0.41, y: 0.58 },
        { entity: 'commander', level: 'spotted', x: 0.68, y: 0.42 },
      ] },
    { phase: 'insertion', ammo: 30, noiseLevel: 0.16, compassBearing: 12,
      objectiveStates: ['complete', 'active'],
      tagMarkers: [
        { entity: 'guard', level: 'spotted', x: 0.38, y: 0.61 },
        { entity: 'commander', level: 'identified', x: 0.64, y: 0.48 },
      ] },
    { phase: 'op', ammo: 27, noiseLevel: 0.86, compassBearing: 44,
      objectiveStates: ['complete', 'active'],
      tagMarkers: [{ entity: 'commander', level: 'identified', x: 0.66, y: 0.52 }] },
    { phase: 'extraction', ammo: 25, noiseLevel: 0.24, compassBearing: 91,
      objectiveStates: ['complete', 'complete'], tagMarkers: [] },
    { phase: 'debrief', ammo: 0, noiseLevel: 0, compassBearing: 182,
      objectiveStates: ['failed', 'complete'], tagMarkers: [] },
  ],
};

export const operationsPreview = {
  boardSeed: 12,
  intelSeed: 37,
  outcomes: {
    success: {
      label: 'Success · quiet clear',
      timeSeconds: 214, shotsFired: 0, hits: 0, civiliansKilled: 0,
      peakAlert: 'unaware', kills: 0, nonLethalTakedowns: 1,
    },
    failed: {
      label: 'Failure · compound alarm',
      timeSeconds: 95, shotsFired: 12, hits: 4, civiliansKilled: 0,
      peakAlert: 'alarm', kills: 1, nonLethalTakedowns: 0,
    },
  },
};
