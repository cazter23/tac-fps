import { loadoutConfig } from '../config/loadout.ts';
import { factionTrust } from '../config/progression.ts';
import type {
  ContractHistoryEntry,
  ContractInvoiceSummary,
  ContractOffer,
  ContractStyle,
  DebriefResult,
  FactionId,
  IntelPackage,
  Loadout,
  MissionOutcome,
  ProgressionState,
} from '../types/index.ts';
import { gearEntry } from './inventory.ts';
import { isIntelPackage } from './intel.ts';

export interface DeskRecords {
  contractHistory: ContractHistoryEntry[];
  intelArchive: IntelPackage[];
  preferredLoadout: Loadout | null;
}

export interface DeskRecordsInput {
  contractHistory?: unknown;
  intelArchive?: unknown;
  preferredLoadout?: unknown;
}

const styles: ContractStyle[] = ['ghost', 'loud', 'quiet', 'unknown'];
const outcomes: MissionOutcome[] = ['success', 'failed'];
const invoiceFields = ['deposit', 'balanceDue', 'total', 'intelCost', 'net'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function validSettlement(row: unknown): row is ContractHistoryEntry {
  if (!isRecord(row)) return false;
  return typeof row.contractId === 'string' && typeof row.missionId === 'string'
    && typeof row.client === 'string' && factionTrust.factions.includes(row.faction as FactionId)
    && outcomes.includes(row.outcome as MissionOutcome) && styles.includes(row.style as ContractStyle)
    && Number.isSafeInteger(row.civiliansKilled) && (row.civiliansKilled as number) >= 0
    && (row.newTier === null || Number.isSafeInteger(row.newTier) && (row.newTier as number) > 0)
    && invoiceFields.every(key => Number.isSafeInteger((row.invoice as Record<string, unknown> | undefined)?.[key]));
}

function validKit(kit: unknown): kit is Loadout | null {
  if (kit === null) return true;
  if (!isRecord(kit)) return false;
  const weaponsById = loadoutConfig.weapons as Record<string, { slot: string }>;
  return Boolean(kit && weaponsById[kit.primary as string]?.slot === 'primary'
    && weaponsById[kit.secondary as string]?.slot === 'secondary'
    && Array.isArray(kit.gadgets) && kit.gadgets.every(id => gearEntry(id as string)));
}

export function normalizeDeskRecords(saved: DeskRecordsInput, strict?: boolean): DeskRecords {
  function normalizeList<T>(value: unknown, valid: (row: unknown) => row is T): T[] {
    if (value === undefined) return [];
    if (strict && (!Array.isArray(value) || !value.every(valid))) throw new TypeError('Invalid desk records');
    return Array.isArray(value) ? value.filter(valid) : [];
  }

  const preferredLoadout = saved.preferredLoadout ?? null;
  if (strict && !validKit(preferredLoadout)) throw new TypeError('Invalid preferred loadout');
  return {
    contractHistory: normalizeList<ContractHistoryEntry>(saved.contractHistory, validSettlement),
    intelArchive: normalizeList<IntelPackage>(saved.intelArchive, isIntelPackage),
    preferredLoadout: validKit(preferredLoadout) ? preferredLoadout : null,
  };
}

type RunStyleResult = Pick<DebriefResult, 'outcome' | 'peakAlert' | 'ghost' | 'strictGhost'>;

export function runStyle(result: RunStyleResult): ContractStyle {
  if (result.peakAlert === 'alarm') return 'loud';
  const quiet = result.peakAlert === 'unaware' || result.peakAlert === 'suspicious';
  if (result.outcome === 'success' && (result.ghost ?? (result.strictGhost || quiet))) return 'ghost';
  return quiet ? 'quiet' : 'unknown';
}

export function recordSettlement(
  profile: ProgressionState,
  previousTier: number,
  contract: ContractOffer,
  result: DebriefResult,
  invoice: ContractInvoiceSummary,
): ProgressionState {
  const { id: contractId, client, faction, missionId } = contract;
  const row: ContractHistoryEntry = {
    contractId, client, faction, missionId, outcome: result.outcome,
    style: runStyle(result),
    civiliansKilled: result.civiliansKilled ?? 0,
    newTier: profile.tierUnlocked > previousTier ? profile.tierUnlocked : null,
    invoice: {
      deposit: invoice.deposit,
      balanceDue: invoice.balanceDue,
      total: invoice.total,
      intelCost: invoice.intelCost,
      net: invoice.net,
    },
  };
  return { ...profile, contractHistory: [...(profile.contractHistory ?? []), row] };
}

export function availableKit(kit: Loadout, profile: ProgressionState): Loadout {
  const remaining = { ...profile.consumableStock };
  return {
    ...kit,
    gadgets: kit.gadgets.filter(id => {
      if (!profile.unlockedGear.includes(id)) return false;
      if (gearEntry(id)!.kind !== 'consumable') return true;
      if (!remaining[id]) return false;
      remaining[id]--;
      return true;
    }),
  };
}
