import { intelRules as rules } from '../config/intel.js';
import { factionTrust } from '../config/progression.js';

export function quoteIntel(offer, trust) {
  const included = trust >= factionTrust.high || rules.includedMissions.includes(offer.missionId);
  return {
    id: offer.id + '-intel',
    contractId: offer.id,
    faction: offer.faction,
    price: included ? 0 : rules.price[offer.faction],
  };
}

function patrolSchedules(guards) {
  return guards.filter(guard => guard.patrolRoute?.length || guard.checkIn).map(guard => ({
    guardId: guard.id,
    patrolRoute: structuredClone(guard.patrolRoute ?? []),
    ...(guard.checkIn && { checkIn: { ...guard.checkIn } }),
  }));
}

export function buildBriefingIntel(mission, purchased, trust, rng) {
  const guards = mission.enemySpawns;
  const truth = {
    ...mission.intelTruth,
    estimatedEnemies: guards.length,
    patrolSchedules: patrolSchedules(guards),
  };
  if (!purchased) return { briefing: null, truth };

  const briefing = { ...purchased, ...structuredClone(truth) };
  if (purchased.faction === 'corporate') {
    briefing.estimatedEnemies = Math.max(0, guards.length - rules.corporateGuardOmission);
  }
  if (purchased.faction === 'underworld') {
    const errorChance = trust >= factionTrust.high
      ? rules.underworld.highErrorChance : rules.underworld.neutralErrorChance;
    if (rng() < errorChance) {
      briefing.estimatedEnemies = mission.intelMisinformation?.estimatedEnemies
        ?? Math.max(0, guards.length - rules.underworld.guardUndercount);
      briefing.floorPlanId = mission.intelMisinformation?.floorPlanId ?? truth.floorPlanId;
    }
  }
  if (briefing.estimatedEnemies < guards.length) {
    briefing.patrolSchedules = patrolSchedules(guards.slice(0, briefing.estimatedEnemies));
  }
  return { briefing, truth };
}
