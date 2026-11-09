import { progression } from '../config/progression.js';
import { isIntelPackage } from './intel.js';

export function gearEntry(id) {
  return Object.hasOwn(progression.gear, id) ? progression.gear[id] : undefined;
}

export function grantGear(state, ids) {
  const stock = { ...state.consumableStock };
  for (const id of ids) {
    if (gearEntry(id)?.kind === 'consumable') stock[id] = (stock[id] ?? 0) + 1;
  }
  return { ...state, unlockedGear: [...state.unlockedGear, ...ids], consumableStock: stock };
}

function normalizeMap(value, valid, strict) {
  const object = value && typeof value === 'object' && !Array.isArray(value);
  const entries = object ? Object.entries(value) : [];
  const accepted = entries.filter(([id, item]) => valid(id, item));
  if (strict && value !== undefined && (!object || accepted.length !== entries.length)) {
    throw new TypeError('Invalid inventory data');
  }
  return Object.fromEntries(accepted);
}

export function normalizeInventory(saved, unlockedGear, strict) {
  const legacyStock = Object.fromEntries(unlockedGear
    .filter(id => gearEntry(id)?.kind === 'consumable').map(id => [id, 1]));
  const consumableStock = normalizeMap(saved.consumableStock === undefined ? legacyStock : saved.consumableStock,
    (id, count) => unlockedGear.includes(id) && gearEntry(id)?.kind === 'consumable'
      && Number.isSafeInteger(count) && count >= 0, strict);
  const lost = saved.lostExotics;
  const lostExotics = Array.isArray(lost) ? lost.filter(id => gearEntry(id)?.kind === 'exotic') : [];
  if (strict && lost !== undefined && (!Array.isArray(lost) || lostExotics.length !== lost.length)) {
    throw new TypeError('Invalid exotic history');
  }
  const purchasedIntel = normalizeMap(saved.purchasedIntel,
    (id, packets) => Array.isArray(packets)
      && packets.every(packet => isIntelPackage(packet) && packet.contractId === id)
      && new Set(packets.map(packet => packet.kind)).size === packets.length, strict);

  return {
    unlockedGear: unlockedGear.filter(id => !lostExotics.includes(id)),
    consumableStock,
    lostExotics: [...new Set(lostExotics)],
    purchasedIntel,
  };
}
