import { progression } from '../config/progression.js';
import { currencyFor } from './currency.js';
import { awardOperationUnlocks, tierAfterClears } from './unlocks.js';

const browserStorage = {
  getItem: key => globalThis.localStorage.getItem(key),
  setItem: (key, value) => globalThis.localStorage.setItem(key, value),
};

function isNonnegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function isIdList(value) {
  return Array.isArray(value) && value.every(id => typeof id === 'string');
}

function isOpRecord(op) {
  return op && typeof op.missionId === 'string' && isNonnegativeInteger(op.bestScore)
    && typeof op.cleanClear === 'boolean';
}

export function createProfile(storage = browserStorage) {
  return {
    load() {
      const defaults = structuredClone(progression.startingProfile);
      try {
        const saved = JSON.parse(storage.getItem(progression.storageKey));
        if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return defaults;

        return awardOperationUnlocks({
          currency: isNonnegativeInteger(saved.currency) ? saved.currency : defaults.currency,
          unlockedGear: isIdList(saved.unlockedGear) ? saved.unlockedGear : defaults.unlockedGear,
          unlockedPerks: isIdList(saved.unlockedPerks) ? saved.unlockedPerks : defaults.unlockedPerks,
          completedOps: Array.isArray(saved.completedOps) ? saved.completedOps.filter(isOpRecord) : defaults.completedOps,
          tierUnlocked: isNonnegativeInteger(saved.tierUnlocked)
            ? Math.max(defaults.tierUnlocked, saved.tierUnlocked)
            : defaults.tierUnlocked,
        });
      } catch {
        return defaults;
      }
    },
    save(state) {
      storage.setItem(progression.storageKey, JSON.stringify(state));
    },
  };
}

export function awardDebrief(state, result) {
  const payout = currencyFor(result);
  const currency = state.currency + payout;
  if (!Number.isSafeInteger(currency)) throw new RangeError('Profile currency exceeds its supported range');

  const next = { ...state, currency };
  if (result.outcome !== 'success') return next;

  const { missionId, objectiveClean, civiliansKilled } = result;
  const prior = state.completedOps.find(op => op.missionId === missionId);
  const record = {
    missionId,
    bestScore: Math.max(prior?.bestScore ?? payout, payout),
    cleanClear: Boolean(prior?.cleanClear || (objectiveClean && civiliansKilled === 0)),
  };

  next.completedOps = prior
    ? state.completedOps.map(op => op.missionId === missionId ? record : op)
    : [...state.completedOps, record];
  next.tierUnlocked = tierAfterClears(next);
  return awardOperationUnlocks(next);
}
