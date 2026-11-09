import { intelPackages, intelRules as rules } from '../config/intel.js';
import { factionTrust } from '../config/progression.js';

const kinds = Object.keys(intelPackages);
const packageId = (contractId, kind) => contractId + '-intel-' + kind;
const count = value => Number.isSafeInteger(value) && value >= 0;
const optionalText = value => value === undefined || typeof value === 'string';

export function quoteIntel(offer, trust) {
  const included = trust >= factionTrust.high || rules.includedMissions.includes(offer.missionId);
  return kinds.map(kind => ({
    id: packageId(offer.id, kind),
    contractId: offer.id,
    faction: offer.faction,
    kind,
    price: included ? 0 : intelPackages[kind].price[offer.faction],
  }));
}

function validIdentity(packet) {
  return packet && typeof packet.contractId === 'string'
    && factionTrust.factions.includes(packet.faction) && count(packet.price);
}

function validPatrols(value) {
  return value === undefined || (Array.isArray(value) && value.every(row =>
    row && typeof row.guardId === 'string' && Array.isArray(row.patrolRoute)
    && row.patrolRoute.every(point => point && Number.isFinite(point.x) && Number.isFinite(point.z))
    && (row.checkIn === undefined || Number.isFinite(row.checkIn?.intervalSeconds)),
  ));
}

function validDisclosure(kind, value) {
  if (kind === 'guards') return value === undefined || count(value);
  if (kind === 'patrols') return validPatrols(value);
  return optionalText(value);
}

export function isIntelPackage(packet) {
  return Boolean(validIdentity(packet) && kinds.includes(packet.kind)
    && packet.id === packageId(packet.contractId, packet.kind)
    && validDisclosure(packet.kind, packet[intelPackages[packet.kind].field]));
}

export function migrateLegacyIntel(purchases) {
  if (!purchases || typeof purchases !== 'object' || Array.isArray(purchases)) return purchases;
  return Object.fromEntries(Object.entries(purchases).map(([contractId, legacy]) => {
    const valid = validIdentity(legacy) && legacy.contractId === contractId && legacy.id === contractId + '-intel'
      && kinds.every(kind => validDisclosure(kind, legacy[intelPackages[kind].field]));
    if (!valid) return [contractId, legacy];

    let remaining = legacy.price;
    const packets = kinds.map((kind, index) => {
      const { field, price } = intelPackages[kind];
      const paid = index === kinds.length - 1 ? remaining : Math.min(remaining, price[legacy.faction]);
      remaining -= paid;
      return {
        id: packageId(contractId, kind), contractId, faction: legacy.faction, kind, price: paid,
        ...(legacy[field] !== undefined && { [field]: legacy[field] }),
      };
    });
    return [contractId, packets];
  }));
}

function patrolSchedules(guards) {
  return guards.filter(guard => guard.patrolRoute?.length || guard.checkIn).map(guard => ({
    guardId: guard.id,
    patrolRoute: structuredClone(guard.patrolRoute ?? []),
    ...(guard.checkIn && { checkIn: { ...guard.checkIn } }),
  }));
}

export function resolveIntelPackage(mission, quote, trust, rng) {
  const packet = { ...quote };
  const guards = mission.enemySpawns;
  const { kind, faction } = quote;
  const chance = trust >= factionTrust.high ? rules.underworld.highErrorChance : rules.underworld.neutralErrorChance;
  const canMislead = faction === 'underworld' && (kind === 'guards' || kind === 'floor-plan');
  const misleading = canMislead && rng() < chance;

  switch (kind) {
    case 'guards':
      packet.estimatedEnemies = guards.length;
      if (faction === 'corporate' && trust < factionTrust.high) {
        packet.estimatedEnemies = Math.max(0, guards.length - rules.corporateGuardOmission);
      } else if (misleading) {
        packet.estimatedEnemies = mission.intelMisinformation?.estimatedEnemies
          ?? Math.max(0, guards.length - rules.underworld.guardUndercount);
      }
      break;
    case 'patrols':
      packet.patrolSchedules = patrolSchedules(guards);
      break;
    case 'floor-plan':
      packet.floorPlanId = (misleading ? mission.intelMisinformation?.floorPlanId : undefined)
        ?? mission.intelTruth?.floorPlanId;
      break;
    case 'objective':
      packet.targetLocation = mission.intelTruth?.targetLocation;
      break;
    default:
      throw new RangeError('Unknown intel package kind');
  }
  return packet;
}

export function buildBriefingIntel(mission, packets = []) {
  const guards = mission.enemySpawns;
  const truth = {
    ...mission.intelTruth,
    estimatedEnemies: guards.length,
    patrolSchedules: patrolSchedules(guards),
  };
  const briefing = structuredClone(packets);
  const reportedCount = briefing.find(packet => packet.kind === 'guards')?.estimatedEnemies;
  const patrols = briefing.find(packet => packet.kind === 'patrols');
  if (reportedCount !== undefined && patrols?.patrolSchedules && reportedCount < guards.length) {
    const reportedGuards = new Set(guards.slice(0, reportedCount).map(guard => guard.id));
    patrols.patrolSchedules = patrols.patrolSchedules.filter(patrol => reportedGuards.has(patrol.guardId));
  }
  return { briefing, truth };
}
