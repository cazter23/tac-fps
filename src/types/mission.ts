import type { Vec3 } from './common.ts';
import type { EventName } from './events.ts';

export type AlertLevel = 'unaware' | 'suspicious' | 'alarm';

export type ConsequenceKind =
  | 'hostage-execution'
  | 'intel-wiped'
  | 'reinforcements'
  | 'extraction-hot'
  | 'target-flees';

export interface AlertRule {
  level: AlertLevel;
  effect: ConsequenceKind;
  target?: string;
  delaySeconds?: number;
}

export type ObjectiveType = 'rescue' | 'hvt' | 'intel' | 'sabotage' | 'extract';
export type ObjectiveState = 'pending' | 'active' | 'complete' | 'failed';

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

export interface PatrolWaypoint {
  x: number;
  y: number;
  z: number;
  wait?: number;
  yaw?: number;
}

export interface EnemySpawn {
  id?: string;
  archetype: string;
  position: Vec3;
  yaw?: number;
  patrolRoute?: PatrolWaypoint[];
  checkIn?: { intervalSeconds: number };
}

export type CivilianRole = 'hostage';
export type CivilianBehavior = 'cower' | 'flee';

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

export type MissionPhase = 'briefing' | 'recon' | 'insertion' | 'op' | 'extraction' | 'debrief';
export type MissionOutcome = 'success' | 'failed';
export type DeathReason = 'player-dead' | 'hostage-dead';
export type FailureReason = DeathReason | 'objective-failed';

export type TagLevel = 'spotted' | 'identified';

export interface TagState {
  entity: string;
  position: Vec3;
  level: TagLevel;
}
