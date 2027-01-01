import type { Vec3 } from './common.ts';
import type { EventName } from './events.ts';
import type {
  AlertLevel,
  CivilianBehavior,
  CivilianRole,
  ConsequenceKind,
  ObjectiveState,
  ObjectiveType,
  PatrolWaypoint,
} from './missionState.ts';

export type * from './missionState.ts';

export interface AlertRule {
  level: AlertLevel;
  effect: ConsequenceKind;
  target?: string;
  delaySeconds?: number;
}

export interface ObjectiveCondition {
  event: EventName;
  [field: string]: unknown;
}

export interface ObjectiveDef {
  id: string;
  label?: string;
  type: ObjectiveType;
  target: string;
  optional: boolean;
  state: ObjectiveState;
  completeOn: ObjectiveCondition;
  failOn?: ObjectiveCondition;
}

export interface EnemySpawn {
  id?: string;
  archetype: string;
  position: Vec3;
  yaw?: number;
  patrolRoute?: PatrolWaypoint[];
  checkIn?: { intervalSeconds: number };
}

export interface CivilianSpawn {
  id: string;
  archetype?: string;
  position: Vec3;
  yaw?: number;
  role?: CivilianRole;
  behavior: CivilianBehavior;
}

export interface ItemSpawn {
  id: string;
  position: Vec3;
}

export type InsertionExposure = 'low' | 'medium' | 'high';

export interface InsertionPoint {
  id: string;
  name: string;
  position: Vec3;
  yaw?: number;
  exposure: InsertionExposure;
}

export interface ExtractionPoint {
  name?: string;
  position: Vec3;
}

export interface HandlerRadio {
  suspicious?: string;
  alarm?: string;
  reinforcements?: Record<string, string>;
}

export interface MissionIntel {
  estimatedEnemies: string;
  notes: string;
}

export interface MissionIntelTruth {
  floorPlanId?: string;
  targetLocation?: string;
}

export interface MissionIntelMisinformation {
  estimatedEnemies?: number;
  floorPlanId?: string;
  targetLocation?: string;
}

export interface MissionData {
  id: string;
  name: string;
  mapId: string;
  environment?: string;
  difficulty: number;
  timeOfDay: string;
  briefingText?: string;
  deploymentUnavailable?: string;
  restrictedGear?: string[];
  objectives: ObjectiveDef[];
  enemySpawns: EnemySpawn[];
  reinforcementSpawns?: Record<string, EnemySpawn[]>;
  civilianSpawns: CivilianSpawn[];
  itemSpawns?: ItemSpawn[];
  alertRules?: AlertRule[];
  handlerRadio?: HandlerRadio;
  resultTitles?: Record<string, string>;
  insertionPoints: InsertionPoint[];
  extractionPoint: ExtractionPoint;
  intel: MissionIntel;
  intelTruth?: MissionIntelTruth;
  intelMisinformation?: MissionIntelMisinformation;
}
