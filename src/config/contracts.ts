import type { ContractOfferSeed, FactionId, IntelQuality } from '../types/index.ts';

interface ContractRules {
  boardSize: number;
  depositFraction: number;
  underworldRiskMaxTrust: number;
  shortChance: number;
  withholdCleanBonusChance: number;
  shortFraction: number;
  intelQuality: Record<FactionId, IntelQuality>;
  highTrustCorporateIntelQuality: IntelQuality;
}

export const contractRules = {
  boardSize: 6,
  depositFraction: 0.25,
  underworldRiskMaxTrust: 50,
  shortChance: 0.25,
  withholdCleanBonusChance: 0.25,
  shortFraction: 0.25,
  intelQuality: { government: 'reliable', corporate: 'incomplete', underworld: 'unreliable' },
  highTrustCorporateIntelQuality: 'reliable',
} satisfies ContractRules;

export const operationsSeeds = { boardSeed: 12, intelSeed: 37 };

export const grayboxOffer = {
  id: 'graybox-rescue', missionId: 'graybox-dev', client: 'Office of Overseas Relief',
  faction: 'government', pay: { base: 500 }, pinned: true,
} satisfies ContractOfferSeed;

export const contractPool = [
  {
    id: 'nightingale-offer', missionId: 'nightingale', client: 'Office of Overseas Relief',
    faction: 'government', pay: { base: 500 }, support: [{ kind: 'extractionSniper' }],
  },
  {
    id: 'proxy-offer', missionId: 'proxy', client: 'Ashford Pharmaceuticals',
    faction: 'corporate', pay: { base: 650 }, support: [{ kind: 'camerasDisabledSeconds', seconds: 30 }],
  },
  {
    id: 'ledger-offer', missionId: 'ledger', client: 'Mara Vale',
    faction: 'underworld', pay: { base: 800 }, support: [{ kind: 'unlockedDoorIds', targets: ['loading-bay'] }],
  },
  {
    id: 'lullaby-offer', missionId: 'lullaby', client: 'Federal Organized Crime Bureau',
    faction: 'government', pay: { base: 700 }, minimumTrust: 45, support: [{ kind: 'extractionSniper' }],
  },
  {
    id: 'breakwater-offer', missionId: 'breakwater', client: 'Port Authority',
    faction: 'government', pay: { base: 950 }, minimumTrust: 65, support: [{ kind: 'extractionSniper' }],
  },
  {
    id: 'glasshouse-offer', missionId: 'glasshouse', client: 'Orison Defense',
    faction: 'corporate', pay: { base: 850 }, support: [{ kind: 'unlockedDoorIds', targets: ['service-door'] }],
  },
  {
    id: 'switchback-offer', missionId: 'switchback', client: 'Mara Vale',
    faction: 'underworld', pay: { base: 1000 }, support: [{ kind: 'escapeVehicle' }],
  },
  {
    id: 'long-shadow-offer', missionId: 'long-shadow', client: 'Ashford Pharmaceuticals',
    faction: 'corporate', pay: { base: 1100 }, minimumTrust: 65,
    support: [{ kind: 'camerasDisabledSeconds', seconds: 45 }, { kind: 'confirmedTarget' }],
  },
] satisfies ContractOfferSeed[];
