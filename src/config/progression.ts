import type { FactionId, OperationRequirements, ProgressionState } from '../types/index.ts';
import { startingCareer } from './codename.ts';

interface FactionTrustRules {
  factions: FactionId[];
  min: number;
  max: number;
  initial: number;
  decent: number;
  high: number;
  cleanGain: number;
  messyGain: number;
  failureLoss: number;
  civilianClientLossPerKill: number;
  civilianClientLossCap: number;
  civilianGovernmentLossPerKill: number;
  civilianGovernmentLossCap: number;
  oppositionLoss: number;
  combinedResistance: number;
  extreme: number;
  corporateLoss: number;
}

type GearKind = 'consumable' | 'permanent' | 'exotic';

interface GearDef {
  name: string;
  description: string;
  cost: number;
  tier: number;
  loadoutCost: number;
  kind: GearKind;
  restockCost?: number;
  operationRequirements?: OperationRequirements;
  faction?: FactionId;
  minimumTrust?: number;
}

interface PerkDef {
  name: string;
  description: string;
  cost: number;
  tier: number;
  flags?: Record<string, boolean | string>;
  statMultipliers?: Record<string, Record<string, number>>;
  operationRequirements?: OperationRequirements;
}

interface ProgressionConfig {
  storageKey: string;
  startingProfile: ProgressionState;
  reputation: {
    points: Record<'ghost' | 'clean' | 'casualties' | 'failure', number>;
    legacyPoints: Record<'clean' | 'other', number>;
    tierThresholds: Record<number, number>;
  };
  gadgetSlots: Record<number, number>;
  gear: Record<string, GearDef>;
  perks: Record<string, PerkDef>;
}

export const factionTrust = {
  factions: ['government', 'corporate', 'underworld'],
  min: 0,
  max: 100,
  initial: 40,
  decent: 60,
  high: 75,
  cleanGain: 20,
  messyGain: 6,
  failureLoss: 5,
  civilianClientLossPerKill: 10,
  civilianClientLossCap: 30,
  civilianGovernmentLossPerKill: 5,
  civilianGovernmentLossCap: 15,
  oppositionLoss: 16,
  combinedResistance: 136,
  extreme: 85,
  corporateLoss: 3,
} satisfies FactionTrustRules;

// Progression tunables. DebriefResult supplies the actual payout per run.
export const progression = {
  storageKey: 'tac-fps.profile',
  startingProfile: {
    version: 5,
    reputation: 0,
    factionTrust: Object.fromEntries(
      factionTrust.factions.map((faction): [FactionId, number] => [faction, factionTrust.initial]),
    ) as Record<FactionId, number>,
    currency: 0,
    consumableStock: {},
    lostExotics: [],
    purchasedIntel: {},
    intelArchive: [],
    contractHistory: [],
    preferredLoadout: null,
    career: startingCareer,
    unlockedGear: ['rifle-basic', 'pistol-basic'],
    unlockedPerks: [],
    completedOps: [],
    tierUnlocked: 1,
  },
  reputation: {
    points: { ghost: 3, clean: 2, casualties: 1, failure: 0 },
    legacyPoints: { clean: 2, other: 1 },
    tierThresholds: { 2: 3, 3: 9 },
  },
  gadgetSlots: { 1: 1, 2: 2, 3: 3 },
  gear: {
    flashbang: {
      name: 'Flashbang', description: 'Disorient threats before entry.',
      cost: 150, tier: 1, loadoutCost: 1, kind: 'consumable', restockCost: 75,
      operationRequirements: { ops: 1 },
    },
    'smoke-grenade': {
      name: 'Smoke grenade', description: 'Screen an exposed crossing.',
      cost: 200, tier: 1, loadoutCost: 2, kind: 'consumable', restockCost: 100,
      operationRequirements: { ops: 1, cleanClears: 1 },
    },
    'breaching-charge': {
      name: 'Breaching charge', description: 'Open a reinforced entry.',
      cost: 250, tier: 2, loadoutCost: 3, kind: 'consumable', restockCost: 125,
      operationRequirements: { ops: 2, cleanClears: 1 },
    },
    rangefinder: {
      name: 'Rangefinder', description: 'Measure distance to a point of interest.',
      cost: 180, tier: 1, loadoutCost: 1, kind: 'permanent',
    },
    'arc-prototype': {
      name: 'Arc prototype', description: 'A limited-stock black market device.',
      cost: 700, tier: 2, loadoutCost: 2, kind: 'exotic',
      faction: 'underworld', minimumTrust: factionTrust.high,
    },
  },
  perks: {
    'hold-breath': {
      name: 'Hold breath', description: 'Adds a breath-hold action while aiming.',
      cost: 200, tier: 1, flags: { holdBreath: true },
      operationRequirements: { ops: 1, cleanClears: 1 },
    },
    'stun-kick': {
      name: 'Stun kick', description: 'Extends the stun when kicking a door.',
      cost: 300, tier: 2, flags: { stunKick: true },
      operationRequirements: { ops: 2, cleanClears: 1 },
    },
    'quick-peek': {
      name: 'Quick peek', description: 'Lean into and out of cover faster.',
      cost: 225, tier: 1, statMultipliers: { lean: { rate: 1.2 } }, flags: { peekStyle: 'quick' },
      operationRequirements: { ops: 1 },
    },
    'steady-peek': {
      name: 'Steady peek', description: 'Lean more slowly with less camera roll.',
      cost: 275, tier: 2, statMultipliers: { lean: { rate: 0.8, roll: 0.7 } }, flags: { peekStyle: 'steady' },
      operationRequirements: { ops: 2, cleanClears: 2 },
    },
  },
} satisfies ProgressionConfig;
