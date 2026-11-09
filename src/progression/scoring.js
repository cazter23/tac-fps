import { scoring } from '../config/scoring.js';

export function scoreRun({ missionId, timeSeconds, shotsFired, hits, civiliansKilled, objectives, outcome }) {
  const required = objectives.filter(objective => !objective.optional);
  const success = outcome !== 'failed' && required.length > 0
    && required.every(objective => objective.state === 'complete');
  const accuracy = shotsFired === 0 ? 0 : hits / shotsFired;
  const objectiveClean = success && civiliansKilled === 0;
  const timeBonus = scoring.maxTimeBonus * Math.max(0, 1 - timeSeconds / scoring.timeBonusWindowSeconds);
  const reward = success
    ? scoring.successReward + scoring.maxAccuracyBonus * accuracy + timeBonus
      + (objectiveClean ? scoring.cleanBonus : 0)
    : scoring.failedReward;

  return {
    missionId,
    outcome: success ? 'success' : 'failed',
    timeSeconds,
    shotsFired,
    hits,
    accuracy,
    civiliansKilled,
    objectiveClean,
    currencyEarned: Math.max(0, Math.round(reward - civiliansKilled * scoring.civilianPenalty)),
  };
}
