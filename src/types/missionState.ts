import type { Vec3 } from './common.ts';

export type AlertLevel = 'unaware' | 'suspicious' | 'alarm';

export type ConsequenceKind =
  | 'hostage-execution'
  | 'intel-wiped'
  | 'reinforcements'
  | 'extraction-hot'
  | 'target-flees';

export type ObjectiveType = 'rescue' | 'hvt' | 'intel' | 'sabotage' | 'extract';
export type ObjectiveState = 'pending' | 'active' | 'complete' | 'failed';

export interface PatrolWaypoint {
  x: number;
  y: number;
  z: number;
  wait?: number;
  yaw?: number;
}

export type CivilianRole = 'hostage';
export type CivilianBehavior = 'cower' | 'flee';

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
