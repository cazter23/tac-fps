// Footstep noise: one 'footstep' SoundEvent per stride walked. PURE LOGIC; a system run by
// createGame after the controller. The pace sets the loudness (config/audio.ts): slow-walk
// (Shift held) is quietest, crouch-walking sits between it and walking. Standing still,
// airborne and vaulting are silent. The radius in the event already includes that scale
// (soundModel just compares distances), and the event carries `pace` and `surface` for playback.
import type { EventBus, FootstepPace, InputAdapter, PlayerState } from '../types/index.ts';
import { surfaceAt } from '../world/surface.ts';
import type { SurfaceWorld } from '../world/surface.ts';

export interface FootstepAudioConfig {
  loudness: { footstep: number };
  footstepStride: number;
  footstepMinSpeed: number;
  crouchWalkFootstepScale: number;
  slowWalkFootstepScale: number;
}

export interface FootstepGame {
  player: PlayerState;
  input: InputAdapter;
  dt: number;
}

// 'slow-walk' | 'crouch-walk' | 'walk' for a moving player (slow-walk wins when both apply).
export function footstepPace(player: Pick<PlayerState, 'crouched'>, slow: boolean): FootstepPace {
  if (slow) return 'slow-walk';
  return player.crouched ? 'crouch-walk' : 'walk';
}

// Loudness multiplier for a pace.
export function footstepScale(audio: Pick<FootstepAudioConfig, 'slowWalkFootstepScale' | 'crouchWalkFootstepScale'>, pace: FootstepPace): number {
  if (pace === 'slow-walk') return audio.slowWalkFootstepScale;
  if (pace === 'crouch-walk') return audio.crouchWalkFootstepScale;
  return 1;
}

export function createFootsteps({ events, audio, world }: {
  events: EventBus;
  audio: FootstepAudioConfig;
  world?: SurfaceWorld;
}): { update(g: FootstepGame, dt?: number): void; reset(): void } {
  let walked = 0;   // metres since the last step

  return {
    reset(): void {
      walked = 0;
    },

    update(g: FootstepGame, dt = g.dt): void {
      const p = g.player;
      if (p.vault || !p.onGround || p.speed < audio.footstepMinSpeed) {
        if (p.speed < audio.footstepMinSpeed) walked = 0;
        return;
      }
      walked += p.speed * dt;
      if (walked < audio.footstepStride) return;
      walked -= audio.footstepStride;
      const pace = footstepPace(p, g.input.actionDown('slow-walk'));
      events.emit('sound', {
        position: { x: p.pos.x, y: p.pos.y, z: p.pos.z },
        loudness: audio.loudness.footstep * footstepScale(audio, pace),
        type: 'footstep',
        source: 'player',
        pace,
        surface: surfaceAt(world, p.pos),
      });
    },
  };
}
