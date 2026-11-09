import { loadoutConfig } from '../config/loadout.js';
import { progression } from '../config/progression.js';
import { weapons } from '../config/weapons.js';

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
    const uniqueGadgets = new Set(gadgets);
    for (const id of uniqueGadgets) {
      if (!Object.hasOwn(progression.gear, id)) {
        errors.push(`Unknown gadget ${String(id)}.`);
        continue;
      }
      const { name, loadoutCost } = progression.gear[id];
      checkGear(id, name, loadoutCost);
      if (owned.has(id) && progression.gear[id].kind === 'consumable'
          && state.consumableStock && !(state.consumableStock[id] > 0)) {
        errors.push(name + ' is out of stock.');
      }
    }
    if (uniqueGadgets.size !== gadgetsUsed) errors.push('Carry at most one of each gadget.');
  }

  if (budget === undefined || gadgetSlots === undefined) {
    errors.push('This operation has no loadout limits configured.');
  } else {
    if (gadgetsUsed > gadgetSlots) errors.push(`Too many gadgets (${gadgetsUsed}/${gadgetSlots} slots).`);
    if (cost > budget) errors.push(`Equipment budget exceeded (${cost}/${budget} points).`);
  }

  return { errors, cost, budget, gadgetsUsed, gadgetSlots };
}
