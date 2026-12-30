import type { InputAdapter, Vec3 } from './common.ts';
import type { EventBus } from './events.ts';
import type { Settings } from './progression.ts';

export interface PlayerStats {
  health: {
    max: number;
  };
  interact: {
    reach: number;
    nearReach: number;
    facingDegrees: number;
  };
  doors: {
    openSeconds: number;
    kickSeconds: number;
    maxAngleDegrees: number;
    passableAngleDegrees: number;
    segments: number;
  };
  look: {
    sensitivity: number;
    pitchLimit: number;
  };
  move: {
    walkSpeed: number;
    slowWalkSpeed: number;
    crouchSpeedScale: number;
    accel: number;
    decel: number;
    gravity: number;
    stepHeight: number;
    stepSmoothRate: number;
  };
  body: {
    radius: number;
    headRadius: number;
    standHeight: number;
    crouchHeight: number;
    standEye: number;
    crouchEye: number;
    eyeRate: number;
    crouchToggle: boolean;
  };
  lean: {
    offset: number;
    roll: number;
    drop: number;
    rate: number;
    wallMargin: number;
  };
  vault: {
    minHeight: number;
    maxHeight: number;
    reach: number;
    overMaxDepth: number;
    maxDrop: number;
    railMaxDrop: number;
    duration: number;
    arc: number;
  };
}

export interface PlayerHealth {
  hp: number;
  max: number;
  god: boolean;
}

export interface PlayerSpawn {
  x: number;
  y?: number;
  z: number;
  yaw?: number;
}

export interface PlayerPrevState {
  x: number;
  y: number;
  z: number;
  eye: number;
  lean: number;
  leanReach: number;
  stepLift: number;
}

export interface VaultState {
  t: number;
  from: Vec3;
  to: Vec3;
  crossY: number;
  liftEnd: number;
  crossEnd: number;
  crouch: boolean;
  airborne: boolean;
}

export interface PlayerCameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

export type PlayerStance = 'standing' | 'crouched' | 'vaulting';

export interface PlayerState {
  stats: PlayerStats;
  pos: Vec3;
  vel: Vec3;
  prev: PlayerPrevState;
  yaw: number;
  pitch: number;
  crouched: boolean;
  wantCrouch: boolean;
  onGround: boolean;
  eye: number;
  lean: number;
  leanReach: number;
  stepLift: number;
  vault: VaultState | null;
  speed: number;
  height(): number;
  applySettings(settings: Pick<Settings, 'mouseSensitivity' | 'invertY' | 'crouchMode' | 'leanMode'>): void;
  addLook(dxPixels: number, dyPixels: number): void;
  addAim(dPitch: number, dYaw: number): void;
  respawn(at: PlayerSpawn): void;
  update(g: { input: InputAdapter; events: EventBus }, dt: number): void;
  cameraPose(alpha?: number): PlayerCameraPose;
  stance(): PlayerStance;
}
