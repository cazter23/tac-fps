import { progression } from '../config/progression.ts';
import type { CompletedOp, ContractInvoice, DebriefResult, ProgressionState, StorageAdapter } from '../types/index.ts';
import { currencyFor } from './currency.ts';
import { normalizeDeskRecords } from './deskRecords.ts';
import { normalizeCareer, recordCareerRun } from './codename.ts';
import { normalizeFactionTrust } from './factions.ts';
import { isIntelPackage, migrateLegacyIntel } from './intel.ts';
import { normalizeInventory } from './inventory.ts';
import { migrateReputation, reputationFor, tierForReputation } from './reputation.ts';
import { awardOperationUnlocks } from './unlocks.ts';
import { createJsonStorage } from './storage.ts';

export interface ProfileStore {
  load(): ProgressionState;
  save(state: ProgressionState): void;
  exportJson(): string;
  importJson(json: string): ProgressionState;
  reset(): ProgressionState;
  settlementReceipt(id: string): ContractInvoice | null;
  saveSettlement(state: ProgressionState, id: string, invoice: ContractInvoice): void;
}

type RawProfile = Record<string, unknown> & {
  contractHistory?: unknown;
  intelArchive?: unknown;
  preferredLoadout?: unknown;
  career?: unknown;
  version?: unknown;
  purchasedIntel?: unknown;
  completedOps?: unknown;
  tierUnlocked?: unknown;
  settlementReceipts?: unknown;
};

function isNonnegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id => typeof id === 'string');
}

function isOpRecord(op: unknown): op is CompletedOp {
  const row = op as Record<string, unknown> | null | undefined;
  return Boolean(op) && typeof row?.missionId === 'string' && isNonnegativeInteger(row?.bestScore)
    && typeof row?.cleanClear === 'boolean';
}

const migrations: Record<number, (saved: RawProfile) => RawProfile> = {
  1: saved => ({ ...saved, version: 2 }),
  2: saved => ({ ...saved, version: 3, factionTrust: normalizeFactionTrust() }),
  3: saved => ({ ...saved, version: 4, purchasedIntel: migrateLegacyIntel(saved.purchasedIntel) }),
  4: saved => ({
    ...saved,
    version: 5,
    reputation: migrateReputation(
      Array.isArray(saved.completedOps) ? saved.completedOps.filter(isOpRecord) : [],
      isNonnegativeInteger(saved.tierUnlocked) ? saved.tierUnlocked : 1,
    ),
    intelArchive: Object.entries((saved.purchasedIntel ?? {}) as Record<string, unknown>).flatMap(([id, packets]) =>
      Array.isArray(packets) ? packets.filter((packet): packet is ProgressionState['intelArchive'][number] => isIntelPackage(packet) && packet.contractId === id) : [],
    ),
  }),
};

function migrateProfile(saved: unknown): RawProfile {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
    throw new TypeError('Expected a profile object');
  }
  const raw = saved as RawProfile;
  const version = Object.hasOwn(raw, 'version') ? raw.version : 1;
  const current = progression.startingProfile.version;
  if (!Number.isSafeInteger(version) || (version as number) < 1 || (version as number) > current) {
    throw new RangeError('Unsupported profile version');
  }

  let next = raw;
  for (let step = version as number; step < current; step++) {
    const migrate = migrations[step];
    if (!migrate) throw new RangeError(`Missing migration for profile version ${step}`);
    next = migrate(next);
  }
  return next;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value as Record<string, unknown>;
}

function normalizeProfile(
  saved: RawProfile,
  defaults: ProgressionState,
  { strict = false }: { strict?: boolean } = {},
): ProgressionState {
  const { currency, unlockedGear, unlockedPerks, completedOps, tierUnlocked } = saved;
  const reputation = isNonnegativeInteger(saved.reputation) ? saved.reputation : defaults.reputation;
  const validCurrency = isNonnegativeInteger(currency);
  const validGear = isIdList(unlockedGear);
  const validPerks = isIdList(unlockedPerks);
  const validTier = isNonnegativeInteger(tierUnlocked);
  const ops: CompletedOp[] = Array.isArray(completedOps) ? completedOps.filter(isOpRecord) : defaults.completedOps;
  if (strict && !(validCurrency && validGear && validPerks && validTier
    && isNonnegativeInteger(saved.reputation)
    && Array.isArray(completedOps) && ops.length === completedOps.length)) {
    throw new TypeError('Incomplete or invalid profile data');
  }

  return awardOperationUnlocks({
    version: defaults.version,
    factionTrust: normalizeFactionTrust(asRecord(saved.factionTrust) as ProgressionState['factionTrust'], strict),
    currency: validCurrency ? currency : defaults.currency,
    ...normalizeInventory(saved, validGear ? unlockedGear : defaults.unlockedGear, strict),
    ...normalizeDeskRecords(saved, strict),
    career: normalizeCareer(saved.career, strict),
    unlockedPerks: validPerks ? unlockedPerks : defaults.unlockedPerks,
    completedOps: ops,
    reputation,
    tierUnlocked: tierForReputation(reputation),
  });
}

export function createProfile(storage?: StorageAdapter, key = progression.storageKey): ProfileStore {
  const record = createJsonStorage(key, storage);
  const startingState = (): ProgressionState => structuredClone(progression.startingProfile);

  function readReceipts(): Record<string, ContractInvoice> | undefined {
    const raw = asRecord(record.read())?.settlementReceipts;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    return raw as Record<string, ContractInvoice>;
  }

  function load(): ProgressionState {
    const defaults = startingState();
    try {
      return normalizeProfile(migrateProfile(record.read()), defaults);
    } catch {
      return defaults;
    }
  }

  function save(state: ProgressionState): void {
    write(state, readReceipts());
  }

  function write(state: ProgressionState, settlementReceipts: unknown): void {
    record.write({ ...normalizeProfile(migrateProfile(state), startingState()), settlementReceipts });
  }

  function settlementReceipt(id: string): ContractInvoice | null {
    const receipts = readReceipts();
    return receipts && Object.hasOwn(receipts, id) ? receipts[id] : null;
  }

  function saveSettlement(state: ProgressionState, id: string, invoice: ContractInvoice): void {
    const entries = Object.entries(readReceipts() ?? {}).filter(([key]) => key !== id);
    entries.push([id, invoice]);
    const max = Math.max(0, progression.maxSettlementReceipts);
    write(state, Object.fromEntries(entries.slice(Math.max(0, entries.length - max))));
  }

  function exportJson(): string {
    return JSON.stringify(load(), null, 2);
  }

  function importJson(json: string): ProgressionState {
    const state = normalizeProfile(migrateProfile(JSON.parse(json) as unknown), startingState(), { strict: true });
    write(state, readReceipts());
    return state;
  }

  function reset(): ProgressionState {
    const state = startingState();
    write(state, undefined);
    return state;
  }

  return { load, save, exportJson, importJson, reset, settlementReceipt, saveSettlement };
}

export function awardDebrief(
  state: ProgressionState,
  result: DebriefResult,
  { paidCredits = result.currencyEarned }: { paidCredits?: number } = {},
): ProgressionState {
  const payout = currencyFor(result);
  const currency = state.currency + currencyFor({ currencyEarned: paidCredits });
  if (!Number.isSafeInteger(currency)) throw new RangeError('Profile currency exceeds its supported range');

  const reputation = (state.reputation ?? progression.startingProfile.reputation) + reputationFor(result);
  if (!Number.isSafeInteger(reputation)) throw new RangeError('Profile reputation exceeds its supported range');

  const next: ProgressionState = {
    ...state, currency, reputation, tierUnlocked: tierForReputation(reputation),
    career: recordCareerRun(state.career, result),
  };
  if (result.outcome !== 'success') return next;

  const { missionId, objectiveClean, civiliansKilled } = result;
  const prior = state.completedOps.find(op => op.missionId === missionId);
  const completedRecord: CompletedOp = {
    missionId,
    bestScore: Math.max(prior?.bestScore ?? payout, payout),
    cleanClear: Boolean(prior?.cleanClear || (objectiveClean && civiliansKilled === 0)),
  };

  next.completedOps = prior
    ? state.completedOps.map(op => op.missionId === missionId ? completedRecord : op)
    : [...state.completedOps, completedRecord];
  return awardOperationUnlocks(next);
}
