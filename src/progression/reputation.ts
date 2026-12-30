import { progression } from '../config/progression.ts';
import type { CompletedOp, DebriefResult } from '../types/index.ts';
import { runStyle } from './deskRecords.ts';

const { points, legacyPoints, tierThresholds } = progression.reputation;

export function reputationFor(result: DebriefResult): number {
  if (result.outcome !== 'success') return points.failure;
  if (result.civiliansKilled > 0) return points.casualties;
  return runStyle(result) === 'ghost' ? points.ghost : points.clean;
}

export function tierForReputation(reputation: number): number {
  return Object.entries(tierThresholds).reduce((tier, [level, required]) =>
    reputation >= required ? Math.max(tier, Number(level)) : tier,
  progression.startingProfile.tierUnlocked);
}

export function migrateReputation(ops: CompletedOp[], tier: number): number {
  const weights = new Map<string, number>();
  for (const { missionId, cleanClear } of ops) {
    const weight = cleanClear ? legacyPoints.clean : legacyPoints.other;
    weights.set(missionId, Math.max(weights.get(missionId) ?? 0, weight));
  }
  const total = [...weights.values()].reduce((sum, value) => sum + value, 0);
  const floor = Object.entries(tierThresholds).reduce((score, [level, required]) =>
    tier >= Number(level) ? Math.max(score, required) : score, 0);
  return Math.max(total, floor);
}
