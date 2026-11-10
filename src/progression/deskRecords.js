import { loadoutConfig } from '../config/loadout.js';
import { factionTrust } from '../config/progression.js';
import { gearEntry } from './inventory.js';
import { isIntelPackage } from './intel.js';

const styles = ['ghost', 'loud', 'quiet', 'unknown'];
const outcomes = ['success', 'failed'];
const invoiceFields = ['deposit', 'balanceDue', 'total', 'intelCost', 'net'];

function validSettlement(row) {
  return row && typeof row.contractId === 'string' && typeof row.missionId === 'string'
    && typeof row.client === 'string' && factionTrust.factions.includes(row.faction)
    && outcomes.includes(row.outcome) && styles.includes(row.style)
    && Number.isSafeInteger(row.civiliansKilled) && row.civiliansKilled >= 0
    && (row.newTier === null || Number.isSafeInteger(row.newTier) && row.newTier > 0)
    && invoiceFields.every(key => Number.isSafeInteger(row.invoice?.[key]));
}

function validKit(kit) {
  return kit === null || (kit && loadoutConfig.weapons[kit.primary]?.slot === 'primary'
    && loadoutConfig.weapons[kit.secondary]?.slot === 'secondary'
    && Array.isArray(kit.gadgets) && kit.gadgets.every(id => gearEntry(id)));
}

export function normalizeDeskRecords(saved, strict) {
  function normalizeList(value, valid) {
    if (value === undefined) return [];
    if (strict && (!Array.isArray(value) || !value.every(valid))) throw new TypeError('Invalid desk records');
    return Array.isArray(value) ? value.filter(valid) : [];
  }

  const preferredLoadout = saved.preferredLoadout ?? null;
  if (strict && !validKit(preferredLoadout)) throw new TypeError('Invalid preferred loadout');
  return {
    contractHistory: normalizeList(saved.contractHistory, validSettlement),
    intelArchive: normalizeList(saved.intelArchive, isIntelPackage),
    preferredLoadout: validKit(preferredLoadout) ? preferredLoadout : null,
  };
}

export function runStyle(result) {
  if (result.peakAlert === 'alarm') return 'loud';
  const quiet = result.peakAlert === 'unaware' || result.peakAlert === 'suspicious';
  if (result.outcome === 'success' && (result.ghost ?? (result.strictGhost || quiet))) return 'ghost';
  return quiet ? 'quiet' : 'unknown';
}

export function recordSettlement(profile, previousTier, contract, result, invoice) {
  const { id: contractId, client, faction, missionId } = contract;
  const row = {
    contractId, client, faction, missionId, outcome: result.outcome,
    style: runStyle(result),
    civiliansKilled: result.civiliansKilled ?? 0,
    newTier: profile.tierUnlocked > previousTier ? profile.tierUnlocked : null,
    invoice: Object.fromEntries(invoiceFields.map(key => [key, invoice[key]])),
  };
  return { ...profile, contractHistory: [...(profile.contractHistory ?? []), row] };
}

export function availableKit(kit, profile) {
  const remaining = { ...profile.consumableStock };
  return {
    ...kit,
    gadgets: kit.gadgets.filter(id => {
      if (!profile.unlockedGear.includes(id)) return false;
      if (gearEntry(id).kind !== 'consumable') return true;
      if (!remaining[id]) return false;
      remaining[id]--;
      return true;
    }),
  };
}
