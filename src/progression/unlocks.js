import { progression } from '../config/progression.js';
import { grantGear } from './inventory.js';

export function canAccessMission(state, mission) {
  return mission.difficulty <= state.tierUnlocked;
}

function operationCounts(state) {
  const completed = new Set();
  const clean = new Set();
  for (const op of state.completedOps) {
    completed.add(op.missionId);
    if (op.cleanClear) clean.add(op.missionId);
  }
  return { ops: completed.size, cleanClears: clean.size };
}

export function tierAfterClears(state) {
  const { cleanClears } = operationCounts(state);
  let tier = state.tierUnlocked;
  for (const [level, requiredClears] of Object.entries(progression.tierCleanClears)) {
    if (cleanClears >= requiredClears) tier = Math.max(tier, Number(level));
  }
  return tier;
}

export function unmetOperationRequirements(state, entry) {
  const { ops = 0, cleanClears = 0 } = entry.operationRequirements;
  const counts = operationCounts(state);
  const unmet = [];
  if (counts.ops < ops) unmet.push(`Complete ${ops} distinct ops (${counts.ops}/${ops})`);
  if (state.tierUnlocked < entry.tier) unmet.push(`Reach tier ${entry.tier}`);
  if (counts.cleanClears < cleanClears) {
    unmet.push(`Clear ${cleanClears} distinct ops cleanly (${counts.cleanClears}/${cleanClears})`);
  }
  return unmet;
}

export function awardOperationUnlocks(state) {
  const earnedIds = (catalog, owned) => Object.keys(catalog).filter(id =>
    catalog[id].operationRequirements && !owned.includes(id)
    && unmetOperationRequirements(state, catalog[id]).length === 0,
  );
  const gear = earnedIds(progression.gear, state.unlockedGear);
  const perks = earnedIds(progression.perks, state.unlockedPerks);
  if (!gear.length && !perks.length) return state;
  return {
    ...(gear.length ? grantGear(state, gear) : state),
    unlockedPerks: perks.length ? [...state.unlockedPerks, ...perks] : state.unlockedPerks,
  };
}

export function purchaseUnlock(state, id, catalog, field) {
  if (!Object.hasOwn(catalog, id)) return state;

  const { cost, tier, faction, minimumTrust } = catalog[id];
  const owned = state[field];
  if (owned.includes(id) || state.tierUnlocked < tier || state.currency < cost) return state;
  if (faction && !(state.factionTrust?.[faction] >= minimumTrust)) return state;
  if (field === 'unlockedGear' && state.lostExotics?.includes(id)) return state;

  const next = { ...state, currency: state.currency - cost };
  return field === 'unlockedGear' ? grantGear(next, [id]) : { ...next, [field]: [...owned, id] };
}

export function unlockGear(state, id) {
  return purchaseUnlock(state, id, progression.gear, 'unlockedGear');
}
