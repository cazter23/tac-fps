import { contractRules as rules } from '../config/contracts.ts';
import { factionTrust } from '../config/progression.ts';
import type { ContractOffer, ContractOfferSeed, MissionData, ProgressionState, Rng } from '../types/index.ts';
import { normalizeFactionTrust } from './factions.ts';
import { canAccessMission } from './unlocks.ts';

function takeRandom<T>(offers: T[], rng: Rng): T {
  return offers.splice(Math.floor(rng() * offers.length), 1)[0] as T;
}

function resolveOffer(offer: ContractOfferSeed, trust: number, rng: Rng): ContractOffer {
  const high = trust >= factionTrust.high;
  const risk = offer.faction === 'underworld' && trust <= rules.underworldRiskMaxTrust;
  const roll = risk ? rng() : 1;
  const deduction = roll < rules.shortChance ? Math.round(offer.pay.base * rules.shortFraction) : 0;
  const withholdCleanBonus = risk && roll >= rules.shortChance
    && roll < rules.shortChance + rules.withholdCleanBonusChance;
  return {
    ...offer,
    pay: high ? { ...offer.pay, deposit: Math.round(offer.pay.base * rules.depositFraction) } : { ...offer.pay },
    terms: {
      payment: high ? 'deposit' : 'on-delivery',
      summary: high ? 'Deposit at deployment. Balance on completion.' : 'Payment on delivery.',
      payoutRisk: risk,
    },
    settlement: { deduction, withholdCleanBonus },
    intelQuality: high && offer.faction === 'corporate'
      ? rules.highTrustCorporateIntelQuality : rules.intelQuality[offer.faction],
    support: high ? structuredClone(offer.support ?? []) : [],
  };
}

export function generateContractBoard(
  pool: ContractOfferSeed[],
  missions: Record<string, MissionData>,
  profile: ProgressionState,
  rng: Rng,
): ContractOffer[] {
  const trust = normalizeFactionTrust(profile.factionTrust);
  const eligible = pool.filter(offer => {
    const mission = Object.hasOwn(missions, offer.missionId) ? missions[offer.missionId] : undefined;
    return mission && canAccessMission(profile, mission)
      && trust[offer.faction] >= (offer.minimumTrust ?? factionTrust.min);
  });

  const pinned = eligible.filter(offer => offer.pinned);
  const rotating = eligible.filter(offer => !offer.pinned);

  const selected: ContractOfferSeed[] = [];
  const priority = factionTrust.factions.filter(faction => trust[faction] >= factionTrust.high)
    .sort((a, b) => trust[b] - trust[a]);
  for (const faction of priority) {
    const candidates = rotating.filter(offer => offer.faction === faction);
    if (candidates.length === 0 || selected.length >= rules.boardSize) continue;
    const offer = takeRandom(candidates, rng);
    selected.push(offer);
    rotating.splice(rotating.indexOf(offer), 1);
  }
  while (rotating.length && selected.length < rules.boardSize) {
    selected.push(takeRandom(rotating, rng));
  }
  return [...pinned, ...selected].map(offer => resolveOffer(offer, trust[offer.faction], rng));
}
