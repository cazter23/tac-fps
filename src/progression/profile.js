import { progression } from '../config/progression.js';
import { currencyFor } from './currency.js';
import { normalizeDeskRecords } from './deskRecords.js';
import { normalizeCareer, recordCareerRun } from './codename.js';
import { normalizeFactionTrust } from './factions.js';
import { isIntelPackage, migrateLegacyIntel } from './intel.js';
import { normalizeInventory } from './inventory.js';
import { migrateReputation, reputationFor, tierForReputation } from './reputation.js';
import { awardOperationUnlocks } from './unlocks.js';
import { createJsonStorage } from './storage.js';

function isNonnegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function isIdList(value) {
  return Array.isArray(value) && value.every(id => typeof id === 'string');
}

function isOpRecord(op) {
  return op && typeof op.missionId === 'string' && isNonnegativeInteger(op.bestScore)
    && typeof op.cleanClear === 'boolean';
}

const migrations = {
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
    intelArchive: Object.entries(saved.purchasedIntel ?? {}).flatMap(([id, packets]) =>
      Array.isArray(packets) ? packets.filter(packet => isIntelPackage(packet) && packet.contractId === id) : [],
    ),
  }),
};

function migrateProfile(saved) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
    throw new TypeError('Expected a profile object');
  }
  const version = Object.hasOwn(saved, 'version') ? saved.version : 1;
  const current = progression.startingProfile.version;
  if (!Number.isSafeInteger(version) || version < 1 || version > current) {
    throw new RangeError('Unsupported profile version');
  }

  let next = saved;
  for (let step = version; step < current; step++) next = migrations[step](next);
  return next;
}

function normalizeProfile(saved, defaults, { strict = false } = {}) {
  const { currency, unlockedGear, unlockedPerks, completedOps, tierUnlocked } = saved;
  const reputation = isNonnegativeInteger(saved.reputation) ? saved.reputation : defaults.reputation;
  const validCurrency = isNonnegativeInteger(currency);
  const validGear = isIdList(unlockedGear);
  const validPerks = isIdList(unlockedPerks);
  const validTier = isNonnegativeInteger(tierUnlocked);
  const ops = Array.isArray(completedOps) ? completedOps.filter(isOpRecord) : defaults.completedOps;
  if (strict && !(validCurrency && validGear && validPerks && validTier
    && isNonnegativeInteger(saved.reputation)
    && Array.isArray(completedOps) && ops.length === completedOps.length)) {
    throw new TypeError('Incomplete or invalid profile data');
  }

  return awardOperationUnlocks({
    version: defaults.version,
    factionTrust: normalizeFactionTrust(saved.factionTrust, strict),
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

export function createProfile(storage, key = progression.storageKey) {
  const record = createJsonStorage(key, storage);
  const startingState = () => structuredClone(progression.startingProfile);

  function load() {
    const defaults = startingState();
    try {
      return normalizeProfile(migrateProfile(record.read()), defaults);
    } catch {
      return defaults;
    }
  }

  function save(state) {
    write(state, record.read()?.settlementReceipts);
  }

  function write(state, settlementReceipts) {
    record.write({ ...normalizeProfile(migrateProfile(state), startingState()), settlementReceipts });
  }

  function settlementReceipt(id) {
    const receipts = record.read()?.settlementReceipts;
    return receipts && Object.hasOwn(receipts, id) ? receipts[id] : null;
  }

  function saveSettlement(state, id, invoice) {
    write(state, { ...record.read()?.settlementReceipts, [id]: invoice });
  }

  function exportJson() {
    return JSON.stringify(load(), null, 2);
  }

  function importJson(json) {
    const state = normalizeProfile(migrateProfile(JSON.parse(json)), startingState(), { strict: true });
    write(state, record.read()?.settlementReceipts);
    return state;
  }

  function reset() {
    const state = startingState();
    save(state);
    return state;
  }

  return { load, save, exportJson, importJson, reset, settlementReceipt, saveSettlement };
}

export function awardDebrief(state, result, { paidCredits = result.currencyEarned } = {}) {
  const payout = currencyFor(result);
  const currency = state.currency + currencyFor({ currencyEarned: paidCredits });
  if (!Number.isSafeInteger(currency)) throw new RangeError('Profile currency exceeds its supported range');

  const reputation = (state.reputation ?? progression.startingProfile.reputation) + reputationFor(result);
  if (!Number.isSafeInteger(reputation)) throw new RangeError('Profile reputation exceeds its supported range');

  const next = {
    ...state, currency, reputation, tierUnlocked: tierForReputation(reputation),
    career: recordCareerRun(state.career, result),
  };
  if (result.outcome !== 'success') return next;

  const { missionId, objectiveClean, civiliansKilled } = result;
  const prior = state.completedOps.find(op => op.missionId === missionId);
  const record = {
    missionId,
    bestScore: Math.max(prior?.bestScore ?? payout, payout),
    cleanClear: Boolean(prior?.cleanClear || (objectiveClean && civiliansKilled === 0)),
  };

  next.completedOps = prior
    ? state.completedOps.map(op => op.missionId === missionId ? record : op)
    : [...state.completedOps, record];
  return awardOperationUnlocks(next);
}
