import type { BoxKind, ShotCastHit, Vec3 } from './common.ts';
import type { CivilianRecord, EnemyRecord } from './enemies.ts';
import type {
  AlertLevel,
  ConsequenceKind,
  FailureReason,
  MissionOutcome,
  MissionPhase,
  ObjectiveState,
  TagState,
} from './mission.ts';
import type { FireMode } from './progression.ts';
import type { DoorRecord } from './world.ts';

export type SoundType =
  | 'gunshot'
  | 'suppressed-shot'
  | 'footstep'
  | 'door-open'
  | 'door-kick'
  | 'reload'
  | 'takedown'
  | 'scream';

export type SoundSurface = 'gravel' | 'concrete' | 'wood';
export type FootstepPace = 'walk' | 'crouch-walk' | 'slow-walk';

export interface SoundEvent {
  position: Vec3;
  loudness: number;
  type: SoundType;
  source?: string;
  surface?: SoundSurface;
  pace?: FootstepPace;
  openingSpeed?: number;
}

export type EntityKind = 'enemy' | 'civilian' | 'hostage' | 'player';
export type BarkIntensity = 'mutter' | 'question' | 'shout';

export interface ShotFiredPayload {
  weaponId: string;
  origin: Vec3;
  dir: Vec3;
  ammo: number;
  noise?: 'gunshot' | 'suppressed-shot';
  audioCueId?: string;
}

export interface ShotResolvedPayload {
  weaponId: string;
  origin: Vec3;
  dir: Vec3;
  hit: ShotCastHit | null;
  noise?: 'gunshot' | 'suppressed-shot';
}

export type ShotHitPayload =
  | { weaponId: string; point: Vec3; normal: Vec3; distance: number; kind: BoxKind }
  | { enemyId: string; point: Vec3; normal: Vec3; distance: number; kind: BoxKind };

export type PlayerDamageCause = 'out-of-bounds' | { enemyId?: string } | string;

export interface EventMap {
  sound: SoundEvent;
  'entity-died': { entity: string; kind: EntityKind; source?: string; position?: Vec3 };
  'entity-reached': { entity: string; zone: string };
  'entity-captured': { entity: string }; // Planned
  'intel-extracted': { entity: string; zone: string }; // Planned
  'shot-fired': ShotFiredPayload;
  'shot-resolved': ShotResolvedPayload;
  'shot-hit': ShotHitPayload;
  'dry-fire': { weaponId: string };
  'reload-start': { weaponId: string; seconds: number };
  'reload-done': { weaponId: string };
  'reload-cancelled': { weaponId: string }; // Planned
  'weapon-switched': { from: string; to: string }; // Planned
  'fire-mode': { weaponId: string; mode: FireMode };
  'player-vault': { from: Vec3; to: Vec3 };
  'actor-hit': { weaponId?: string; actorId: string; damage: number; point: Vec3; distance?: number };
  'enemy-shot': { enemyId: string; origin: Vec3; dir: Vec3; end: Vec3; hitPlayer: boolean };
  'player-hit': { enemyId?: string; damage: number; point?: Vec3 };
  'enemy-spawned': { enemy: EnemyRecord };
  'enemy-removed': { enemy: EnemyRecord };
  'door-changed': { id: string; open: boolean; door: DoorRecord };
  'player-damaged': { amount: number; hp: number; max: number; cause: PlayerDamageCause };
  'player-died': { cause: PlayerDamageCause };
  'player-respawned': Record<string, never>;
  'enemy-died': { enemy: EnemyRecord };
  'civilian-spawned': { civilian: CivilianRecord };
  'civilian-removed': { civilian: CivilianRecord };
  'civilian-scared': { civilian: CivilianRecord; cause: SoundType | string };
  'civilian-died': { civilian: CivilianRecord; point?: Vec3 };
  'objective-changed': { id: string; state: ObjectiveState };
  'tag-placed': TagState;
  'phase-changed': { from: MissionPhase; to: MissionPhase; outcome?: MissionOutcome; reason?: FailureReason };
  'mission-ended': { outcome: MissionOutcome };
  'guard-bark': { position: Vec3; intensity: BarkIntensity }; // Planned
  'body-found': { entity: string; foundBy: string; position?: Vec3 }; // Planned
  'checkin-missed': { entity: string; position?: Vec3 }; // Planned
  'investigation-ended': { entity: string; foundCause: boolean; position?: Vec3 };
  'player-sight-lost': { entity: string; position?: Vec3 };
  'unsuppressed-shot-reacted': { entity: string; position?: Vec3 };
  'callin-started': { entity: string };
  'callin-interrupted': { entity: string };
  'callin-completed': { entity: string; position?: Vec3 };
  takedown: { entity: string; lethal: boolean }; // Planned
  'alert-changed': { level: AlertLevel; previous: AlertLevel; cause: string; position?: Vec3 };
  'alert-cause-updated': { cause: string; position: Vec3 };
  'consequence-warning': { kind: ConsequenceKind; target?: string };
  'consequence-triggered': { kind: ConsequenceKind; target?: string };
  'handler-radio': { line: string };
}

export type EventName = keyof EventMap;
export type EventListener<K extends EventName = EventName> = (payload: EventMap[K]) => void;

export interface EventBus {
  clear(): void;
  on<K extends EventName>(name: K, fn: EventListener<K>): () => void;
  onAny(names: readonly EventName[], fn: (name: EventName, payload: unknown) => void): () => void;
  off<K extends EventName>(name: K, fn: EventListener<K>): void;
  emit<K extends EventName>(name: K, payload: EventMap[K]): void;
}

export interface EventScope {
  add(unsubscribe: () => void): void;
  on<K extends EventName>(bus: EventBus, name: K, fn: EventListener<K>): void;
  onAny(bus: EventBus, names: readonly EventName[], fn: (name: EventName, payload: unknown) => void): void;
  dispose(): void;
}
