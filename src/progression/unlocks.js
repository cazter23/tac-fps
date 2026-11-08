import { progression } from '../config/progression.js';

export function canAccessMission(state, mission) {
  return mission.difficulty <= state.tierUnlocked;
}

export function tierAfterClears(state) {
  const cleanClears = new Set(state.completedOps.filter(op => op.cleanClear).map(op => op.missionId)).size;
  let tier = state.tierUnlocked;
  for (const [level, requiredClears] of Object.entries(progression.tierCleanClears)) {
    if (cleanClears >= requiredClears) tier = Math.max(tier, Number(level));
  }
  return tier;
}

export function purchaseUnlock(state, id, catalog, field) {
  if (!Object.hasOwn(catalog, id)) return state;

  const { cost, tier } = catalog[id];
  const owned = state[field];
  if (owned.includes(id) || state.tierUnlocked < tier || state.currency < cost) return state;

  return { ...state, currency: state.currency - cost, [field]: [...owned, id] };
}

export function unlockGear(state, id) {
  return purchaseUnlock(state, id, progression.gear, 'unlockedGear');
}
