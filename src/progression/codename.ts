import { codenameRules as rules, startingCareer } from '../config/codename.ts';
import type { CareerStats, DebriefResult } from '../types/index.ts';

type CareerCounterKey = {
  [K in keyof CareerStats]: CareerStats[K] extends number ? K : never;
}[keyof CareerStats];

const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

export function normalizeCareer(saved: unknown, strict = false): CareerStats {
  const record = saved as Record<string, unknown> | null | undefined;
  const valid = (key: string, value: unknown): boolean => {
    if (key === 'peakAlert') return value === null || rules.alertOrder.includes(value as CareerStats['peakAlert'] & string);
    if (key === 'codename') return value === null || rules.titles.some(title => title.id === value);
    return count(value);
  };
  if (strict && saved !== undefined && !Object.keys(startingCareer).every(key => valid(key, record?.[key]))) {
    throw new TypeError('Invalid career data');
  }
  return Object.fromEntries(Object.entries(startingCareer).map(([key, fallback]) => [
    key, valid(key, record?.[key]) ? record?.[key] : fallback,
  ])) as unknown as CareerStats;
}

function titleQualifies(title: (typeof rules.titles)[number], career: CareerStats): boolean {
  const meetsMinimum = Object.entries(title.minimum).every(([key, limit]) => career[key as CareerCounterKey] >= (limit as number));
  const meetsMaximum = Object.entries(title.maximum ?? {}).every(([key, limit]) => career[key as CareerCounterKey] <= (limit as number));
  return meetsMinimum && meetsMaximum
    && (!title.dominates || career[title.dominates[0] as CareerCounterKey] > career[title.dominates[1] as CareerCounterKey]);
}

export function codenameFor(career: CareerStats | null | undefined): string | null {
  return rules.titles.find(title => title.id === career?.codename)?.name ?? null;
}

export function recordCareerRun(career: CareerStats | null | undefined, result: DebriefResult): CareerStats {
  const next = normalizeCareer(career);
  const alertRank = rules.alertOrder.indexOf(result.peakAlert as CareerStats['peakAlert'] & string);
  const ghost = result.ghost ?? result.peakAlert === rules.ghostFallbackAlert;

  next.runs++;
  if (result.outcome === 'success' && ghost === true) next.ghostClears++;
  if (alertRank >= 0) {
    if (result.peakAlert === rules.loudAlert) next.loudRuns++;
    else next.quietRuns++;
    if (alertRank > rules.alertOrder.indexOf(next.peakAlert as CareerStats['peakAlert'] & string)) next.peakAlert = result.peakAlert as CareerStats['peakAlert'];
  }

  for (const field of ['kills', 'nonLethalTakedowns', 'civiliansKilled'] as const) {
    if (count(result[field])) next[field] += result[field] as number;
  }

  const earned = rules.titles.findIndex(title => titleQualifies(title, next));
  const previous = rules.titles.findIndex(title => title.id === next.codename);
  if (earned >= 0 && (previous < 0 || earned < previous)) next.codename = rules.titles[earned]?.id ?? null;
  return next;
}
