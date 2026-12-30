type LoudnessKey =
  | 'gunshot'
  | 'suppressed-shot'
  | 'footstep'
  | 'door-open'
  | 'door-kick'
  | 'reload';

interface AudioConfig {
  loudness: Record<LoudnessKey, number>;
  hostageFootstepLoudnessScale: number;
  hostageHurryLoudnessScale: number;
  footstepStride: number;
  footstepMinSpeed: number;
  crouchWalkFootstepScale: number;
  slowWalkFootstepScale: number;
}

// Sound loudness = effective hearing radius in metres, per SoundEvent.type (src/types/events.ts).
// Tuning these IS tuning the stealth game. An unsuppressed shot carries well beyond a guard's
// sight (config/enemies.js → vision.range), so a long-range kill is still answered; a suppressed
// one stays local. The rest keep the ordering shot > kick > suppressed > step > door > reload.
export const audio = {
  loudness: {
    'gunshot': 60,
    'suppressed-shot': 5,
    'footstep': 4,
    'door-open': 3,
    'door-kick': 25,
    'reload': 2,
  },
  hostageFootstepLoudnessScale: 1.5,
  hostageHurryLoudnessScale: 1.35,
  footstepStride: 1.7,          // metres walked per footstep sound (player/footsteps.js)
  footstepMinSpeed: 0.4,        // m/s: slower than this is standing still, silent
  crouchWalkFootstepScale: 0.65, // crouch-walking footsteps: quieter than walking, louder than slow-walk
  slowWalkFootstepScale: 0.4,   // slow-walk footsteps are this fraction of a normal footstep
} satisfies AudioConfig;
