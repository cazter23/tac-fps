import type { AlertLevel, MissionPhase, ObjectiveState, TagLevel } from './missionState.ts';

export type HotspotId = 'laptop' | 'locker' | 'map' | 'phone' | 'corkboard' | 'safe';

export interface HudObjective {
  id: string;
  label: string;
  state: ObjectiveState;
}

export interface HudTagMarker {
  entity: string;
  level: TagLevel;
  x: number;
  y: number;
}

export interface HudState {
  ammo: number;
  magazine: number;
  objectives: HudObjective[];
  phase: MissionPhase;
  alertLevel: AlertLevel;
  extraction?: string;
  prompt?: string;
  reloading?: boolean;
  weapon?: string;
  radioLine?: string | null;
  noiseLevel: number;
  compassBearing: number;
  tagMarkers: HudTagMarker[];
}
