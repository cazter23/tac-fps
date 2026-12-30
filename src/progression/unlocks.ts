import { progression } from '../config/progression.ts';
import type { FactionId, MissionData, OperationRequirements, ProgressionState } from '../types/index.ts';
import { grantGear } from './inventory.ts';

export interface CatalogEntry {
  cost: number;
  tier: number;
  faction?: FactionId;
  minimumTrust?: number;
  operationRequirements?: OperationRequirements;
}

export interface OperationEntry {
  tier: number;
  operationRequirements: OperationRequirements;
}

export type UnlockField = 'unlockedGear' | 'unlockedPerks';

export function canAccessMission(state: ProgressionState, mission: MissionData): boolean {
  return mission.difficulty <= state.tierUnlocked;
}

function operationCounts(state: ProgressionState): { ops: number; cleanClears: number } {
  const completed = new Set<string>();
  const clean = new Set<string>();
  for (const op of state.completedOps) {
    completed.add(op.missionId);
    if (op.cleanClear) clean.add(op.missionId);
  }
  return { ops: completed.size, cleanClears: clean.size };
}

export function unmetOperationRequirements(state: ProgressionState, entry: OperationEntry): string[] {
  const { ops = 0, cleanClears = 0 } = entry.operationRequirements;
  const counts = operationCounts(state);
  const unmet: string[] = [];
  if (counts.ops < ops) unmet.push(`Complete ${ops} distinct ops (${counts.ops}/${ops})`);
  if (state.tierUnlocked < entry.tier) unmet.push(`Reach tier ${entry.tier}`);
  if (counts.cleanClears < cleanClears) {
    unmet.push(`Clear ${cleanClears} distinct ops cleanly (${counts.cleanClears}/${cleanClears})`);
  }
  return unmet;
}

export function awardOperationUnlocks(state: ProgressionState): ProgressionState {
  const earnedIds = (catalog: object, owned: string[]): string[] => Object.keys(catalog).filter(id =>
    (catalog as Record<string, CatalogEntry | undefined>)[id]?.operationRequirements && !owned.includes(id)
    && unmetOperationRequirements(state, (catalog as Record<string, OperationEntry>)[id] as OperationEntry).length === 0,
  );
  const gear = earnedIds(progression.gear, state.unlockedGear);
  const perks = earnedIds(progression.perks, state.unlockedPerks);
  if (!gear.length && !perks.length) return state;
  return {
    ...(gear.length ? grantGear(state, gear) : state),
    unlockedPerks: perks.length ? [...state.unlockedPerks, ...perks] : state.unlockedPerks,
  };
}

export function purchaseUnlock(
  state: ProgressionState,
  id: string,
  catalog: object,
  field: UnlockField,
): ProgressionState {
  if (!Object.hasOwn(catalog, id)) return state;

  const { cost, tier, faction, minimumTrust } = (catalog as Record<string, CatalogEntry>)[id] as CatalogEntry;
  const owned = state[field];
  if (owned.includes(id) || state.tierUnlocked < tier || state.currency < cost) return state;
  if (faction && !(state.factionTrust?.[faction] >= (minimumTrust as number))) return state;
  if (field === 'unlockedGear' && state.lostExotics?.includes(id)) return state;

  const next: ProgressionState = { ...state, currency: state.currency - cost };
  return field === 'unlockedGear' ? grantGear(next, [id]) : { ...next, [field]: [...owned, id] };
}

export function unlockGear(state: ProgressionState, id: string): ProgressionState {
  return purchaseUnlock(state, id, progression.gear, 'unlockedGear');
}
