import { codenameRules as rules, startingCareer } from '../config/codename.js';

const count = value => Number.isSafeInteger(value) && value >= 0;

export function normalizeCareer(saved, strict = false) {
  const valid = (key, value) => {
    if (key === 'peakAlert') return value === null || rules.alertOrder.includes(value);
    if (key === 'codename') return value === null || rules.titles.some(title => title.id === value);
    return count(value);
  };
  if (strict && saved !== undefined && !Object.keys(startingCareer).every(key => valid(key, saved?.[key]))) {
    throw new TypeError('Invalid career data');
  }
  return Object.fromEntries(Object.entries(startingCareer).map(([key, fallback]) => [
    key, valid(key, saved?.[key]) ? saved[key] : fallback,
  ]));
}

function titleQualifies(title, career) {
  const meetsMinimum = Object.entries(title.minimum).every(([key, limit]) => career[key] >= limit);
  const meetsMaximum = Object.entries(title.maximum ?? {}).every(([key, limit]) => career[key] <= limit);
  return meetsMinimum && meetsMaximum
    && (!title.dominates || career[title.dominates[0]] > career[title.dominates[1]]);
}

export function codenameFor(career) {
  return rules.titles.find(title => title.id === career?.codename)?.name ?? null;
}

export function recordCareerRun(career, result) {
  const next = normalizeCareer(career);
  const alertRank = rules.alertOrder.indexOf(result.peakAlert);
  const ghost = result.ghost ?? result.peakAlert === rules.ghostFallbackAlert;

  next.runs++;
  if (result.outcome === 'success' && ghost === true) next.ghostClears++;
  if (alertRank >= 0) {
    if (result.peakAlert === rules.loudAlert) next.loudRuns++;
    else next.quietRuns++;
    if (alertRank > rules.alertOrder.indexOf(next.peakAlert)) next.peakAlert = result.peakAlert;
  }

  for (const field of ['kills', 'nonLethalTakedowns', 'civiliansKilled']) {
    if (count(result[field])) next[field] += result[field];
  }

  const earned = rules.titles.findIndex(title => titleQualifies(title, next));
  const previous = rules.titles.findIndex(title => title.id === next.codename);
  if (earned >= 0 && (previous < 0 || earned < previous)) next.codename = rules.titles[earned].id;
  return next;
}
