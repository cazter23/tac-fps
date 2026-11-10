import { progression } from '../config/progression.js';
import { runStyle } from './deskRecords.js';

const { points, legacyPoints, tierThresholds } = progression.reputation;

export function reputationFor(result) {
  if (result.outcome !== 'success') return points.failure;
  if (result.civiliansKilled > 0) return points.casualties;
  return runStyle(result) === 'ghost' ? points.ghost : points.clean;
}

export function tierForReputation(reputation) {
  return Object.entries(tierThresholds).reduce((tier, [level, required]) =>
    reputation >= required ? Math.max(tier, Number(level)) : tier,
  progression.startingProfile.tierUnlocked);
}

export function migrateReputation(ops, tier) {
  const weights = new Map();
  for (const { missionId, cleanClear } of ops) {
    const weight = cleanClear ? legacyPoints.clean : legacyPoints.other;
    weights.set(missionId, Math.max(weights.get(missionId) ?? 0, weight));
  }
  const total = [...weights.values()].reduce((sum, value) => sum + value, 0);
  const floor = Object.entries(tierThresholds).reduce((score, [level, required]) =>
    tier >= Number(level) ? Math.max(score, required) : score, 0);
  return Math.max(total, floor);
}
