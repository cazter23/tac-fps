import type { SoundType } from './audio.ts';
import type { Vec3, XZ } from './common.ts';
import type { AlertLevel, CivilianBehavior, CivilianRole, PatrolWaypoint } from './missionState.ts';
import type { NavWaypoint } from './world.ts';

export type EnemyState =
  | 'idle'
  | 'patrol'
  | 'alert'
  | 'investigate'
  | 'search'
  | 'return'
  | 'engage'
  | 'dead';

export type CivilianState = 'calm' | 'cower' | 'escort' | 'dead';

export interface VisionCone {
  fovDegrees: number;
  range: number;
}

export interface CompoundResponseTuning {
  suspiciousRadius: number;
  alarmResponders: number;
  lastKnownSeconds: number;
  searchSpacing: number;
  spreadSamples: number;
  spreadRings: number;
  maxSpreadPathChecks: number;
  retargetDistance: number;
  reassignSeconds: number;
}

export interface GuardNavDef {
  investigateSnap: number;
  patrolSnap: number;
  waypointRadius: number;
  goalShift: number;
  levelTolerance: number;
  minProgressFraction: number;
  stuckSeconds: number;
  maxRepaths: number;
  doorPauseSeconds: number;
  doorBlockedSeconds: number;
  doorLookahead: number;
  doorProbeRadius: number;
  doorNearRadius: number;
}

export interface GuardArchetypeDef {
  id: string;
  health: number;
  body: {
    radius: number;
    height: number;
    eye: number;
    stepHeight: number;
  };
  vision: VisionCone;
  reactionSeconds: number;
  forgetSeconds: number;
  loseSightSeconds: number;
  turnRate: number;
  compoundAlert: {
    suspiciousSpeedScale: number;
    alarmSpeedScale: number;
  };
  moveSpeed: number;
  fire: {
    rpm: number;
    damage: number;
    aimError: number;
    range: number;
    facingTolerance: number;
  };
  nav: GuardNavDef;
  patrol: {
    speed: number;
    waitSeconds: number;
    arriveRadius: number;
    turnFirstRadians: number;
  };
  hearing: {
    impactReactionRadius: number;
    callinSeconds: number;
    alertFacingTolerance: number;
    alertSeconds: number;
    arriveRadius: number;
    investigateTimeoutSeconds: number;
    lookSeconds: number;
    lookSweeps: number;
    lookSweep: number;
  };
}

export interface HostageEscortTuning {
  paceSampleMinFraction: number;
  catchUpMargin: number;
  catchUpPaceScale: number;
  catchUpWalkCap: number;
  followDistance: number;
  stepHeight: number;
  doorwayClearance: number;
  doorwayFollowDistance: number;
  doorApproachFraction: number;
  repathSeconds: number;
  navSnap: number;
  waypointRadius: number;
  levelTolerance: number;
}

export interface CivilianArchetypeDef {
  id: string;
  health: number;
  body: {
    radius: number;
    height: number;
    eye: number;
  };
  cowerHeight: number;
  vision: VisionCone;
  scaredBy: SoundType[];
}

export interface ReactionTimer {
  update(seen: boolean, dt: number): boolean;
  progress(): number;
  started(): boolean;
  reset(): void;
}

export type CompoundOrderKind = 'search' | 'hunt' | 'hold';

export interface CompoundOrder {
  level: AlertLevel;
  kind: CompoundOrderKind;
  position: Vec3;
  speedScale: number;
}

export interface EnemyCallin {
  secondsLeft: number;
  position: Vec3;
}

export interface EnemyPost extends Vec3 {
  yaw: number;
}

export interface EnemyRecord {
  id: string;
  def: GuardArchetypeDef;
  position: Vec3;
  yaw: number;
  post: EnemyPost;
  compoundOrder: CompoundOrder | null;
  followingOrder: boolean;
  compoundAlerted: boolean;
  reinforcement: boolean;
  playerVisible?: boolean;
  radius: number;
  height: number;
  health: number;
  alive: boolean;
  state: EnemyState;
  reaction: ReactionTimer;
  fireCooldown: number;
  lastSeen: Vec3 | null;
  lostTime: number;
  heardAt: Vec3 | null;
  callin: EnemyCallin | null;
  stateTime: number;
  stuckTime: number;
  searchYaw: number;
  route: PatrolWaypoint[] | null;
  routeIndex: number;
  path: (XZ | NavWaypoint)[] | null;
  pathGoal: { x: number; y?: number; z: number } | null;
  repaths: number;
  doorWait: number;
  patrolWait: number | null;
  eye(): Vec3;
  takeDamage(amount: number): boolean;
}

export interface CivilianRecord {
  id: string;
  def: CivilianArchetypeDef;
  behavior: CivilianBehavior;
  role?: CivilianRole;
  position: Vec3;
  yaw: number;
  radius: number;
  health: number;
  alive: boolean;
  state: CivilianState;
  readonly height: number;
  eye(): Vec3;
  scare(from: Vec3): boolean;
  takeDamage(amount: number, from?: Vec3): boolean;
}

export interface ActorHitVolume {
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
}

export interface EnemyPlayerAdapter {
  alive(): boolean;
  head(): Vec3;
  torso(): Vec3;
  hitVolumes(): ActorHitVolume[];
}

export interface CivilianPlayerAdapter {
  alive(): boolean;
  head(): Vec3;
  torso(): Vec3;
}

export interface EnemySpawnParams {
  archetype?: string;
  position: { x: number; y?: number; z: number };
  yaw?: number;
  id?: string;
  patrolRoute?: PatrolWaypoint[] | null;
}

export interface EnemySpawnOptions {
  reinforcement?: boolean;
}

export interface CivilianSpawnParams {
  archetype?: string;
  position: { x: number; y?: number; z: number };
  yaw?: number;
  id?: string;
  behavior?: CivilianBehavior;
  role?: CivilianRole;
}
