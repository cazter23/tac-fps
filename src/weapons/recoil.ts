// Recoil. Each shot's kick is split in two:
//  - the permanent part moves the player's aim for real (returned by kick(); the weapon
//    applies it to the player), so sustained fire climbs and you pull down yourself;
//  - the recoverable part is a view offset that settles back after a short delay.
// Consecutive shots in a string kick harder (ramp), and drift sideways in one direction.
// Keeps last tick's offset so the camera can interpolate it. Config: config/weapons.ts → recoil.
import type { Rng } from '../types/common.ts';
import type { RecoilDef } from '../types/progression.ts';
import { damp, lerp } from '../core/math.ts';

export interface RecoilOffset {
  pitch: number;
  yaw: number;
}

export interface RecoilState {
  pitch: number;
  yaw: number;
  prevPitch: number;
  prevYaw: number;
  stringShots: number;
  kick(recoilDef: RecoilDef): RecoilOffset;
  reset(): void;
  resetString(): void;
  update(_g: unknown, dt: number): void;
  at(alpha: number): RecoilOffset;
}

export function createRecoil(rng: Rng): RecoilState {
  let def: RecoilDef | null = null;
  let sinceShot = Infinity;   // seconds since the last shot
  let drift = 1;              // sideways direction of the current string

  const r: RecoilState = {
    pitch: 0,                 // recoverable view offset
    yaw: 0,
    prevPitch: 0,
    prevYaw: 0,
    stringShots: 0,           // shots in the current string

    // Returns the permanent { pitch, yaw } to add to the player's aim.
    kick(recoilDef: RecoilDef): RecoilOffset {
      def = recoilDef;
      if (sinceShot > def.stringReset) {
        r.stringShots = 0;
        drift = rng() < 0.5 ? -1 : 1;
      }
      const scale = Math.min(def.maxScale, 1 + def.ramp * r.stringShots);
      r.stringShots += 1;
      sinceShot = 0;

      const up = def.pitch * scale;
      const side = (drift * def.yawDrift + (rng() * 2 - 1) * def.yawJitter) * scale;
      r.pitch += up * def.recover;
      r.yaw += side * def.recover;
      return { pitch: up * (1 - def.recover), yaw: side * (1 - def.recover) };
    },

    reset(): void {
      r.pitch = r.yaw = r.prevPitch = r.prevYaw = 0;
      r.stringShots = 0;
      sinceShot = Infinity;
    },

    // Ends the current burst without wiping the recoverable view offset.
    resetString(): void {
      r.stringShots = 0;
      sinceShot = Infinity;
    },

    update(_g: unknown, dt: number): void {
      r.prevPitch = r.pitch;
      r.prevYaw = r.yaw;
      sinceShot += dt;
      if (!def || sinceShot < def.recoverDelay) return;
      r.pitch = damp(r.pitch, 0, def.recoverRate, dt);
      r.yaw = damp(r.yaw, 0, def.recoverRate, dt);
    },

    at(alpha: number): RecoilOffset {
      return { pitch: lerp(r.prevPitch, r.pitch, alpha), yaw: lerp(r.prevYaw, r.yaw, alpha) };
    },
  };
  return r;
}
