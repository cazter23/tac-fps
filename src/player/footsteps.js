// Footstep noise: one 'footstep' SoundEvent per stride walked. PURE LOGIC; a system run by
// createGame after the controller. Slow-walk (Shift held) is quieter by
// config/audio.js → slowWalkFootstepScale; standing still, airborne and vaulting are silent.
// The radius in the event already includes that scale (soundModel just compares distances).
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
      const slow = g.input.actionDown('slow-walk');
      events.emit('sound', {
        position: { x: p.pos.x, y: p.pos.y, z: p.pos.z },
        loudness: audio.loudness.footstep * (slow ? audio.slowWalkFootstepScale : 1),
        type: 'footstep',
        source: 'player',
      });
    },
  };
}
