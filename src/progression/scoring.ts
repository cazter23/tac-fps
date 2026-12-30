import { scoring } from '../config/scoring.ts';
import type { DebriefResult, MissionOutcome, RunStatsSnapshot } from '../types/index.ts';

export interface StealthBonusInput {
  outcome?: MissionOutcome;
  ghost?: boolean;
  strictGhost?: boolean;
  kills?: number;
  nonTargetKills?: number;
  civiliansKilled?: number;
  nonLethalTakedowns?: number;
}

export type ScoreRunInput = Omit<RunStatsSnapshot, 'outcome'> & {
  outcome?: MissionOutcome;
  ghost?: boolean;
  strictGhost?: boolean;
};

export function stealthBonusFraction({
  outcome, ghost, strictGhost, kills, nonTargetKills, civiliansKilled = 0, nonLethalTakedowns,
}: StealthBonusInput): number {
  if (outcome !== 'success') return 0;

  const fractions = scoring.stealthBonusFractions;
  const ghostBonus = strictGhost ? fractions.strictGhost : ghost ? fractions.ghost : 0;
  const noOtherKills = nonTargetKills === undefined
    ? kills === 0 && civiliansKilled === 0 : nonTargetKills === 0;
  const nonLethalBonus = nonLethalTakedowns !== undefined && nonLethalTakedowns > 0 && noOtherKills ? fractions.nonLethal : 0;
  return ghostBonus + nonLethalBonus;
}

export function scoreRun({
  missionId, timeSeconds, shotsFired, hits, civiliansKilled, collateralCivilians = 0, objectives, outcome,
  kills, killedEntities, nonLethalTakedowns, peakAlert, ghost, strictGhost,
}: ScoreRunInput): DebriefResult {
  const required = objectives.filter(objective => !objective.optional);
  const success = outcome !== 'failed' && required.length > 0
    && required.every(objective => objective.state === 'complete');
  const accuracy = shotsFired === 0 ? 0 : hits / shotsFired;
  const objectiveClean = success && civiliansKilled === 0;
  const reward = success
    ? scoring.successReward + (objectiveClean ? scoring.cleanBonus : 0)
    : scoring.failedReward;

  const eliminationTargets = new Set(objectives
    .filter(({ completeOn }) => completeOn?.event === 'entity-died')
    .map(({ completeOn }) => completeOn.entity));

  return {
    missionId,
    outcome: success ? 'success' : 'failed',
    timeSeconds,
    shotsFired,
    hits,
    accuracy,
    civiliansKilled,
    collateralCivilians,
    objectiveClean,
    ...(kills === undefined ? {} : { kills }),
    ...(killedEntities === undefined ? {} : {
      killedEntities: [...killedEntities],
      nonTargetKills: killedEntities.filter(entity => !eliminationTargets.has(entity)).length,
    }),
    ...(nonLethalTakedowns === undefined ? {} : { nonLethalTakedowns }),
    ...(peakAlert === undefined ? {} : { peakAlert }),
    ...(ghost === undefined ? {} : { ghost: success && ghost }),
    ...(strictGhost === undefined ? {} : { strictGhost: success && strictGhost }),
    currencyEarned: Math.max(0, Math.round(reward)),
  };
}
