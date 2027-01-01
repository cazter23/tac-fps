import type {
  CivilianRecord,
  CivilianSpawnParams,
  EnemyRecord,
  EnemySpawnOptions,
  EnemySpawnParams,
} from './actors.ts';
import type { InputAdapter, Vec3 } from './common.ts';
import type { PlayerState } from './player.ts';

export type * from './actors.ts';

export interface EnemyManager {
  list: EnemyRecord[];
  spawn(params: EnemySpawnParams, options?: EnemySpawnOptions): EnemyRecord;
  clear(): void;
  damage(e: EnemyRecord, amount: number, source?: string): void;
  resetAlert(): void;
  alive(): EnemyRecord[];
  hitTargets(): EnemyRecord[];
  update(g: unknown, dt: number): void;
}

export interface CivilianManager {
  list: CivilianRecord[];
  spawn(params: CivilianSpawnParams): CivilianRecord;
  clear(): void;
  damage(c: CivilianRecord, amount: number, point?: Vec3, from?: Vec3, source?: string): void;
  alive(): CivilianRecord[];
  hitTargets(): CivilianRecord[];
  recruitTarget(controller: PlayerState): CivilianRecord | null;
  recruit(hostage: CivilianRecord): void;
  update(g: { input: InputAdapter; player: PlayerState }, dt: number): void;
}

export interface HostageEscort {
  target(civilians: CivilianRecord[], player: PlayerState, eye: Vec3): CivilianRecord | null;
  recruit(hostage: CivilianRecord): void;
  update(hostage: CivilianRecord, player: PlayerState, slow: boolean, dt: number): void;
}
