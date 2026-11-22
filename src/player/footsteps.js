// Footstep noise: one 'footstep' SoundEvent per stride walked. PURE LOGIC; a system run by
// createGame after the controller. The pace sets the loudness (config/audio.js): slow-walk
// (Shift held) is quietest, crouch-walking sits between it and walking. Standing still,
// airborne and vaulting are silent. The radius in the event already includes that scale
// (soundModel just compares distances), and the event carries `pace` for playback.

// 'slow-walk' | 'crouch-walk' | 'walk' for a moving player (slow-walk wins when both apply).
export function footstepPace(player, slow) {
  if (slow) return 'slow-walk';
  return player.crouched ? 'crouch-walk' : 'walk';
}

// Loudness multiplier for a pace.
export function footstepScale(audio, pace) {
  if (pace === 'slow-walk') return audio.slowWalkFootstepScale;
  if (pace === 'crouch-walk') return audio.crouchWalkFootstepScale;
  return 1;
}

export function createFootsteps({ events, audio }) {
  let walked = 0;   // metres since the last step

  return {
    update(g) {
      const p = g.player;
      if (p.vault || !p.onGround || p.speed < audio.footstepMinSpeed) {
        if (p.speed < audio.footstepMinSpeed) walked = 0;
        return;
      }
      walked += p.speed * g.dt;
      if (walked < audio.footstepStride) return;
      walked -= audio.footstepStride;
      const pace = footstepPace(p, g.input.actionDown('slow-walk'));
      events.emit('sound', {
        position: { x: p.pos.x, y: p.pos.y, z: p.pos.z },
        loudness: audio.loudness.footstep * footstepScale(audio, pace),
        type: 'footstep',
        source: 'player',
        pace,
      });
    },
  };
}
