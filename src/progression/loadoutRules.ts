import { loadoutConfig } from '../config/loadout.ts';
import { progression } from '../config/progression.ts';
import { weapons } from '../config/weapons.ts';
import type { Loadout, LoadoutValidation, MissionData, ProgressionState, WeaponDef } from '../types/index.ts';

export function countGadgets(gadgets: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of gadgets) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

export function validateLoadout(
  loadout: Loadout | null | undefined,
  state: ProgressionState,
  mission: MissionData,
): LoadoutValidation {
  const errors: string[] = [];
  const owned = new Set(state.unlockedGear);
  const restricted = new Set(mission.restrictedGear);
  const budget = (loadoutConfig.budgetByDifficulty as Record<number, number>)[mission.difficulty];
  const gadgetSlots = (progression.gadgetSlots as Record<number, number>)[mission.difficulty];
  let cost = 0;

  function checkGear(id: string, name: string, loadoutCost: number): void {
    cost += loadoutCost;
    if (!owned.has(id)) errors.push(`${name} is locked.`);
    if (restricted.has(id)) errors.push(`${name} is prohibited on this operation.`);
  }

  for (const slot of ['primary', 'secondary'] as const) {
    const id = loadout?.[slot];
    if (typeof id !== 'string') {
      errors.push(`Choose a valid ${slot} weapon.`);
      continue;
    }
    const weaponConfig = Object.hasOwn(loadoutConfig.weapons, id)
      ? (loadoutConfig.weapons as Record<string, { slot: string; loadoutCost: number }>)[id] : undefined;
    const weaponDef = Object.hasOwn(weapons, id)
      ? (weapons as Record<string, WeaponDef>)[id] : undefined;
    if (!weaponConfig || !weaponDef || weaponConfig.slot !== slot) {
      errors.push(`Choose a valid ${slot} weapon.`);
      continue;
    }
    checkGear(id, weaponDef.name, weaponConfig.loadoutCost);
  }

  const gadgets = loadout?.gadgets;
  const gadgetsUsed = Array.isArray(gadgets) ? gadgets.length : 0;
  if (!Array.isArray(gadgets)) {
    errors.push('Choose gadgets from the equipment list.');
  } else {
    for (const [id, count] of countGadgets(gadgets)) {
      if (!Object.hasOwn(progression.gear, id)) {
        errors.push(`Unknown gadget ${String(id)}.`);
        continue;
      }
      const { name, loadoutCost, kind } = progression.gear[id as keyof typeof progression.gear];
      checkGear(id, name, loadoutCost * count);
      if (kind === 'consumable' && owned.has(id) && count > (state.consumableStock?.[id] ?? 0)) {
        errors.push(`Not enough ${name} stock (${count}/${state.consumableStock?.[id] ?? 0}).`);
      }
      if (kind !== 'consumable' && count > 1) errors.push(`Carry at most one ${name}.`);
    }
  }

  const perks = loadout?.perks;
  if (Array.isArray(perks) && perks.includes('quick-peek') && perks.includes('steady-peek')) {
    errors.push('Quick Peek and Steady Peek cannot be equipped together.');
  }

  if (budget === undefined || gadgetSlots === undefined) {
    errors.push('This operation has no loadout limits configured.');
  } else {
    if (gadgetsUsed > gadgetSlots) errors.push(`Too many gadgets (${gadgetsUsed}/${gadgetSlots} slots).`);
    if (cost > budget) errors.push(`Equipment budget exceeded (${cost}/${budget} points).`);
  }

  return { errors, cost, budget, gadgetsUsed, gadgetSlots };
}
