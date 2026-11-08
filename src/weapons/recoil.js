// Recoil: a view kick (pitch up + random yaw) per shot that settles back to zero.
// Added on top of the player's look, for both the camera and the next shot's aim.
// Keeps last tick's values so the camera can interpolate the kick.
import { damp, lerp } from '../core/math.js';

export function createRecoil(rng) {
  const r = {
    pitch: 0,
    yaw: 0,
    prevPitch: 0,
    prevYaw: 0,
    rate: 0,          // recovery rate of the weapon that last kicked

    kick(recoilDef) {
      r.pitch += recoilDef.pitch;
      r.yaw += (rng() * 2 - 1) * recoilDef.yawJitter;
      r.rate = recoilDef.recoverRate;
    },

    update(_g, dt) {
      r.prevPitch = r.pitch;
      r.prevYaw = r.yaw;
      r.pitch = damp(r.pitch, 0, r.rate, dt);
      r.yaw = damp(r.yaw, 0, r.rate, dt);
    },

    at(alpha) {
      return { pitch: lerp(r.prevPitch, r.pitch, alpha), yaw: lerp(r.prevYaw, r.yaw, alpha) };
    },
  };
  return r;
}
