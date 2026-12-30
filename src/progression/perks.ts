import { progression } from '../config/progression.ts';
import type { ProgressionState } from '../types/index.ts';
import { purchaseUnlock } from './unlocks.ts';

export interface PerkableStats {
  flags?: Record<string, boolean | string>;
  [section: string]: unknown;
}

export function applyPerks<T extends PerkableStats>(stats: T, perkIds: string[]): T {
  const result = structuredClone(stats) as Record<string, unknown>;
  for (const id of new Set(perkIds)) {
    if (!Object.hasOwn(progression.perks, id)) continue;
    const perk = progression.perks[id as keyof typeof progression.perks] as {
      statMultipliers?: Record<string, Record<string, number>>;
      flags?: Record<string, boolean | string>;
    };
    const { statMultipliers = {}, flags } = perk;
    for (const [section, multipliers] of Object.entries(statMultipliers)) {
      for (const [key, multiplier] of Object.entries(multipliers)) {
        const target = result[section] as Record<string, unknown> | undefined;
        if (target && Number.isFinite(target[key])) target[key] = (target[key] as number) * multiplier;
      }
    }
    if (flags) Object.assign((result.flags ??= {}) as Record<string, boolean | string>, flags);
  }
  return result as T;
}

export function unlockPerk(state: ProgressionState, id: string): ProgressionState {
  return purchaseUnlock(state, id, progression.perks, 'unlockedPerks');
}

export function hasPerk(state: ProgressionState, id: string): boolean {
  return state.unlockedPerks.includes(id);
}
