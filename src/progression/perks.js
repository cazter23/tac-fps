import { progression } from '../config/progression.js';
import { purchaseUnlock } from './unlocks.js';

export function applyPerks(stats, perkIds) {
  const result = structuredClone(stats);
  for (const id of new Set(perkIds)) {
    if (!Object.hasOwn(progression.perks, id)) continue;
    const { statMultipliers = {}, flags } = progression.perks[id];
    for (const [section, multipliers] of Object.entries(statMultipliers)) {
      for (const [key, multiplier] of Object.entries(multipliers)) {
        if (Number.isFinite(result[section]?.[key])) result[section][key] *= multiplier;
      }
    }
    if (flags) Object.assign(result.flags ??= {}, flags);
  }
  return result;
}

export function unlockPerk(state, id) {
  return purchaseUnlock(state, id, progression.perks, 'unlockedPerks');
}

export function hasPerk(state, id) {
  return state.unlockedPerks.includes(id);
}
