// Sound loudness = effective hearing radius in metres, per SoundEvent.type (CONTRACTS.md).
// Unsuppressed shots carry beyond a guard's sight range. Suppressed shots stay local.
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
  crouchWalkFootstepScale: 0.65,
  slowWalkFootstepScale: 0.4,   // slow-walk footsteps are this fraction of a normal footstep
};
