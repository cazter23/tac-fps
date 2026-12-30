import { intelPackages, intelRules as rules } from '../config/intel.ts';
import { factionTrust } from '../config/progression.ts';
import type {
  ContractOffer,
  EnemySpawn,
  FactionId,
  IntelKind,
  IntelPackage,
  MissionData,
  MissionIntelTruth,
  PatrolSchedule,
  Rng,
} from '../types/index.ts';

export interface BriefingIntel {
  briefing: IntelPackage[];
  truth: MissionIntelTruth & {
    estimatedEnemies: number;
    patrolSchedules: PatrolSchedule[];
  };
}

const kinds = Object.keys(intelPackages) as IntelKind[];
const packageId = (contractId: string, kind: string): string => contractId + '-intel-' + kind;
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const optionalText = (value: unknown): boolean => value === undefined || typeof value === 'string';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

export function quoteIntel(offer: ContractOffer, trust: number): IntelPackage[] {
  const included = trust >= factionTrust.high || rules.includedMissions.includes(offer.missionId);
  return kinds.map(kind => ({
    id: packageId(offer.id, kind),
    contractId: offer.id,
    faction: offer.faction,
    kind,
    price: included ? 0 : intelPackages[kind].price[offer.faction],
  }));
}

function validIdentity(packet: unknown): packet is IntelPackage {
  return isRecord(packet) && typeof packet.contractId === 'string'
    && factionTrust.factions.includes(packet.faction as FactionId) && count(packet.price);
}

function validPatrols(value: unknown): boolean {
  return value === undefined || (Array.isArray(value) && value.every(row => {
    const patrol = row as Record<string, unknown> | null;
    return isRecord(row) && typeof patrol?.guardId === 'string' && Array.isArray(patrol.patrolRoute)
    && patrol.patrolRoute.every(point => {
      const waypoint = point as Record<string, unknown> | null;
      return isRecord(point) && Number.isFinite(waypoint?.x) && Number.isFinite(waypoint?.z);
    })
    && (patrol.checkIn === undefined || Number.isFinite((patrol.checkIn as Record<string, unknown> | undefined)?.intervalSeconds));
  }));
}

function validDisclosure(kind: string, value: unknown): boolean {
  if (kind === 'guards') return value === undefined || count(value);
  if (kind === 'patrols') return validPatrols(value);
  return optionalText(value);
}

export function isIntelPackage(packet: unknown): packet is IntelPackage {
  if (!validIdentity(packet)) return false;
  const row = packet as unknown as Record<string, unknown>;
  return Boolean(kinds.includes(row.kind as IntelKind)
    && row.id === packageId(row.contractId as string, row.kind as string)
    && validDisclosure(row.kind as string, row[intelPackages[row.kind as IntelKind].field]));
}

export function migrateLegacyIntel(purchases: unknown): unknown {
  if (!purchases || typeof purchases !== 'object' || Array.isArray(purchases)) return purchases;
  return Object.fromEntries(Object.entries(purchases as Record<string, unknown>).map(([contractId, legacy]) => {
    const row = legacy as Record<string, unknown> | null;
    const faction = row?.faction as FactionId;
    const valid = validIdentity(legacy) && row?.contractId === contractId && row.id === contractId + '-intel'
      && kinds.every(kind => validDisclosure(kind, row[intelPackages[kind].field]));
    if (!valid) return [contractId, legacy];

    let remaining = row.price as number;
    const packets: IntelPackage[] = kinds.map((kind, index) => {
      const { field, price } = intelPackages[kind];
      const paid = index === kinds.length - 1 ? remaining : Math.min(remaining, price[faction]);
      remaining -= paid;
      return {
        id: packageId(contractId, kind), contractId, faction, kind, price: paid,
        ...(row[field] !== undefined && { [field]: row[field] }),
      } as IntelPackage;
    });
    return [contractId, packets];
  }));
}

function patrolSchedules(guards: EnemySpawn[]): PatrolSchedule[] {
  return guards.filter(guard => guard.patrolRoute?.length || guard.checkIn).map(guard => ({
    guardId: guard.id as string,
    patrolRoute: structuredClone(guard.patrolRoute ?? []),
    ...(guard.checkIn && { checkIn: { ...guard.checkIn } }),
  }));
}

export function resolveIntelPackage(mission: MissionData, quote: IntelPackage, trust: number, rng: Rng): IntelPackage {
  const packet: IntelPackage = { ...quote };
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

export function buildBriefingIntel(mission: MissionData, packets: IntelPackage[] = []): BriefingIntel {
  const guards = mission.enemySpawns;
  const truth: BriefingIntel['truth'] = {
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
