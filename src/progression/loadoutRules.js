import { loadoutConfig } from '../config/loadout.js';
import { progression } from '../config/progression.js';
import { weapons } from '../config/weapons.js';

export function countGadgets(gadgets) {
  const counts = new Map();
  for (const id of gadgets) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

export function validateLoadout(loadout, state, mission) {
  const errors = [];
  const owned = new Set(state.unlockedGear);
  const restricted = new Set(mission.restrictedGear);
  const budget = loadoutConfig.budgetByDifficulty[mission.difficulty];
  const gadgetSlots = progression.gadgetSlots[mission.difficulty];
  let cost = 0;

  function checkGear(id, name, loadoutCost) {
    cost += loadoutCost;
    if (!owned.has(id)) errors.push(`${name} is locked.`);
    if (restricted.has(id)) errors.push(`${name} is prohibited on this operation.`);
  }

  for (const slot of ['primary', 'secondary']) {
    const id = loadout?.[slot];
    if (!Object.hasOwn(loadoutConfig.weapons, id) || loadoutConfig.weapons[id].slot !== slot) {
      errors.push(`Choose a valid ${slot} weapon.`);
      continue;
    }
    checkGear(id, weapons[id].name, loadoutConfig.weapons[id].loadoutCost);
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
      const { name, loadoutCost, kind } = progression.gear[id];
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
