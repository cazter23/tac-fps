import { scoring } from '../config/scoring.ts';
import { factionTrust } from '../config/progression.ts';
import type {
  ContractInvoiceSummary,
  ContractOffer,
  DebriefResult,
  FactionId,
  IntelPackage,
  Loadout,
  ProgressionState,
} from '../types/index.ts';
import { currencyFor } from './currency.ts';
import { recordSettlement } from './deskRecords.ts';
import { applyMissionToTrust, normalizeFactionTrust } from './factions.ts';
import { isIntelPackage, quoteIntel } from './intel.ts';
import { gearEntry } from './inventory.ts';
import { countGadgets } from './loadoutRules.ts';
import { awardDebrief } from './profile.ts';
import { stealthBonusFraction } from './scoring.ts';

export interface SettlementInvoice extends ContractInvoiceSummary {
  basePay: number;
  performanceAward: number;
  stealthBonus: number;
  payoutDeduction: number;
  cleanBonusWithheld: number;
  civilianPenalty: number;
  trustChanges: Partial<Record<FactionId, number>>;
  consumablesSpent: Record<string, number>;
  lostExotics: string[];
}

export interface Settlement {
  profile: ProgressionState;
  invoice: SettlementInvoice;
}

export function restockConsumable(profile: ProgressionState, id: string, quantity = 1): ProgressionState {
  const gear = gearEntry(id);
  if (gear?.kind !== 'consumable' || !profile.unlockedGear.includes(id)
      || !Number.isSafeInteger(quantity) || quantity <= 0) return profile;

  const cost = gear.restockCost! * quantity;
  const count = (profile.consumableStock[id] ?? 0) + quantity;
  if (profile.currency < cost || !Number.isSafeInteger(count)) return profile;
  return {
    ...profile,
    currency: profile.currency - cost,
    consumableStock: { ...profile.consumableStock, [id]: count },
  };
}

export function purchaseIntel(profile: ProgressionState, contract: ContractOffer, packet: IntelPackage): ProgressionState {
  if (!isIntelPackage(packet) || packet.contractId !== contract.id || packet.faction !== contract.faction) return profile;
  const bought = Object.hasOwn(profile.purchasedIntel, contract.id) ? profile.purchasedIntel[contract.id] as IntelPackage[] : [];
  if (bought.some(entry => entry.kind === packet.kind) || profile.currency < packet.price) return profile;
  const quote = quoteIntel(contract, profile.factionTrust[contract.faction]).find(entry => entry.kind === packet.kind);
  if (packet.price !== quote!.price) return profile;

  const receipt = structuredClone(packet);
  return {
    ...profile,
    currency: profile.currency - receipt.price,
    purchasedIntel: { ...profile.purchasedIntel, [contract.id]: [...bought, receipt] },
    intelArchive: [...(profile.intelArchive ?? []), receipt],
  };
}

interface InventorySettlement {
  profile: ProgressionState;
  spent: Record<string, number>;
  lostExotics: string[];
}

function settleInventory(
  profile: ProgressionState,
  loadout: Loadout,
  result: DebriefResult,
  success: boolean,
): InventorySettlement {
  const gadgets = loadout?.gadgets;
  if (!Array.isArray(gadgets)) throw new RangeError('Expected a deployed gadget list');

  const carried = new Map<string, number>();
  const lostExotics: string[] = [];
  for (const [id, count] of countGadgets(gadgets)) {
    const gear = gearEntry(id);
    if (!gear || !profile.unlockedGear.includes(id)) throw new RangeError('Carried gear is unavailable');
    if (gear.kind === 'consumable') {
      if (count > (profile.consumableStock[id] ?? 0)) throw new RangeError('Insufficient consumable stock');
      carried.set(id, count);
    } else {
      if (count > 1) throw new RangeError('Non-consumable gear can only be carried once');
      if (!success && gear.kind === 'exotic') lostExotics.push(id);
    }
  }

  const used: Record<string, number> = result.consumablesUsed ?? {};
  if (typeof used !== 'object' || Array.isArray(used)) throw new RangeError('Invalid consumable usage');
  for (const [id, count] of Object.entries(used)) {
    if (!carried.has(id) || !Number.isSafeInteger(count) || count < 0 || count > (carried.get(id) as number)) {
      throw new RangeError('Consumable usage exceeds deployed loadout');
    }
  }

  const spent: Record<string, number> = {};
  const stock = { ...profile.consumableStock };
  for (const [id, carriedCount] of carried) {
    const count = success ? used[id] ?? 0 : carriedCount;
    if (count === 0) continue;
    stock[id] = (stock[id] as number) - count;
    spent[id] = count;
  }

  return {
    profile: {
      ...profile,
      consumableStock: stock,
      unlockedGear: profile.unlockedGear.filter(id => !lostExotics.includes(id)),
      lostExotics: [...profile.lostExotics, ...lostExotics],
    },
    spent,
    lostExotics,
  };
}

export function settleContract(
  profile: ProgressionState,
  result: DebriefResult,
  contract: ContractOffer,
  loadout: Loadout,
): Settlement {
  if (result.missionId !== contract.missionId) throw new RangeError('Debrief and contract mission differ');
  const success = result.outcome === 'success';
  const deposit = contract.pay.deposit ?? 0;
  const basePay = success ? contract.pay.base : 0;
  const performanceAward = success ? currencyFor(result) : 0;
  const stealthBonus = Math.round(basePay * stealthBonusFraction(result));
  const payoutDeduction = success ? Math.min(basePay, contract.settlement!.deduction) : 0;
  const cleanBonusWithheld = success && result.objectiveClean && result.civiliansKilled === 0
    && contract.settlement!.withholdCleanBonus ? Math.min(scoring.cleanBonus, performanceAward) : 0;
  const earned = success ? basePay + performanceAward + stealthBonus - payoutDeduction - cleanBonusWithheld : deposit;
  const civilianPenalty = Math.min(
    Math.round(basePay * scoring.civilianPenaltyFraction * (result.civiliansKilled ?? 0)),
    Math.max(0, earned - deposit),
  );
  const total = earned - civilianPenalty;

  const inventory = settleInventory(profile, loadout, result, success);
  const beforeTrust = normalizeFactionTrust(profile.factionTrust);
  const trusted = applyMissionToTrust(inventory.profile, result, contract);
  const trustChanges = Object.fromEntries(factionTrust.factions.map(faction => [
    faction, trusted.factionTrust[faction] - beforeTrust[faction],
  ])) as Partial<Record<FactionId, number>>;
  const purchasedIntel = { ...trusted.purchasedIntel };
  const receipts = Object.hasOwn(purchasedIntel, contract.id) ? purchasedIntel[contract.id] as IntelPackage[] : [];
  const intelCost = receipts.reduce((total, packet) => total + packet.price, 0);
  delete purchasedIntel[contract.id];

  const invoice: SettlementInvoice = {
    basePay, deposit, performanceAward, stealthBonus, payoutDeduction, cleanBonusWithheld, civilianPenalty,
    balanceDue: total - deposit, total, intelCost, net: total - intelCost, trustChanges,
    consumablesSpent: inventory.spent, lostExotics: inventory.lostExotics,
  };
  const awarded = awardDebrief({ ...trusted, purchasedIntel }, result, { paidCredits: total });
  return { profile: recordSettlement(awarded, profile.tierUnlocked, contract, result, invoice), invoice };
}
