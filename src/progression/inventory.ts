import { progression } from '../config/progression.ts';
import type { IntelPackage, ProgressionState } from '../types/index.ts';
import { isIntelPackage } from './intel.ts';

export type GearEntry = (typeof progression.gear)[keyof typeof progression.gear];

export interface InventoryRecords {
  unlockedGear: string[];
  consumableStock: Record<string, number>;
  lostExotics: string[];
  purchasedIntel: Record<string, IntelPackage[]>;
}

export interface InventoryInput {
  consumableStock?: unknown;
  lostExotics?: unknown;
  purchasedIntel?: unknown;
}

export function gearEntry(id: string): GearEntry | undefined {
  return Object.hasOwn(progression.gear, id) ? progression.gear[id as keyof typeof progression.gear] : undefined;
}

export function grantGear(state: ProgressionState, ids: string[]): ProgressionState {
  const stock = { ...state.consumableStock };
  for (const id of ids) {
    if (gearEntry(id)?.kind === 'consumable') stock[id] = (stock[id] ?? 0) + 1;
  }
  return { ...state, unlockedGear: [...state.unlockedGear, ...ids], consumableStock: stock };
}

function normalizeMap<T>(
  value: unknown,
  valid: (id: string, item: unknown) => boolean,
  strict?: boolean,
): Record<string, T> {
  const object = Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const entries = object ? Object.entries(value as Record<string, unknown>) : [];
  const accepted = entries.filter(([id, item]) => valid(id, item));
  if (strict && value !== undefined && (!object || accepted.length !== entries.length)) {
    throw new TypeError('Invalid inventory data');
  }
  return Object.fromEntries(accepted) as Record<string, T>;
}

export function normalizeInventory(
  saved: InventoryInput,
  unlockedGear: string[],
  strict?: boolean,
): InventoryRecords {
  const legacyStock = Object.fromEntries(unlockedGear
    .filter(id => gearEntry(id)?.kind === 'consumable').map(id => [id, 1]));
  const consumableStock = normalizeMap<number>(saved.consumableStock === undefined ? legacyStock : saved.consumableStock,
    (id, count) => unlockedGear.includes(id) && gearEntry(id)?.kind === 'consumable'
      && Number.isSafeInteger(count) && (count as number) >= 0, strict);
  const lost = saved.lostExotics;
  const lostExotics: string[] = Array.isArray(lost) ? lost.filter(id => gearEntry(id as string)?.kind === 'exotic') as string[] : [];
  if (strict && lost !== undefined && (!Array.isArray(lost) || lostExotics.length !== lost.length)) {
    throw new TypeError('Invalid exotic history');
  }
  const purchasedIntel = normalizeMap<IntelPackage[]>(saved.purchasedIntel,
    (id, packets) => Array.isArray(packets)
      && packets.every(packet => isIntelPackage(packet) && packet.contractId === id)
      && new Set(packets.map(packet => (packet as IntelPackage).kind)).size === packets.length, strict);

  return {
    unlockedGear: unlockedGear.filter(id => !lostExotics.includes(id)),
    consumableStock,
    lostExotics: [...new Set(lostExotics)],
    purchasedIntel,
  };
}
