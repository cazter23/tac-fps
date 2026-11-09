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

export function isIntelPackage(packet) {
  const count = value => Number.isSafeInteger(value) && value >= 0;
  const optionalText = value => value === undefined || typeof value === 'string';
  return Boolean(packet && typeof packet.id === 'string' && typeof packet.contractId === 'string'
    && packet.id === packet.contractId + '-intel'
    && factionTrust.factions.includes(packet.faction) && count(packet.price)
    && (packet.estimatedEnemies === undefined || count(packet.estimatedEnemies))
    && [packet.floorPlanId, packet.targetLocation, packet.notes].every(optionalText)
    && (packet.patrolSchedules === undefined || (Array.isArray(packet.patrolSchedules)
      && packet.patrolSchedules.every(row => row && typeof row.guardId === 'string'
        && Array.isArray(row.patrolRoute)
        && row.patrolRoute.every(point => point && Number.isFinite(point.x) && Number.isFinite(point.z))
        && (row.checkIn === undefined || Number.isFinite(row.checkIn?.intervalSeconds))))));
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
