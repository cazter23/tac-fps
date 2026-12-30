import type { Loadout } from '../types/index.ts';

interface LoadoutWeaponConfig {
  slot: 'primary' | 'secondary';
  loadoutCost: number;
}

interface LoadoutConfig {
  budgetByDifficulty: Record<number, number>;
  weapons: Record<string, LoadoutWeaponConfig>;
}

// Equipment points are spent on the entire loadout, including both weapons.
export const loadoutConfig = {
  budgetByDifficulty: { 1: 6, 2: 7, 3: 8 },
  weapons: {
    'rifle-basic': { slot: 'primary', loadoutCost: 3 },
    'pistol-basic': { slot: 'secondary', loadoutCost: 1 },
  },
} satisfies LoadoutConfig;

export const starterLoadout = { primary: 'rifle-basic', secondary: 'pistol-basic', gadgets: [] } satisfies Loadout;
