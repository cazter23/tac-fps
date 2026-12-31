// Turns shots and reloads into SoundEvents on the event bus (src/types/events.ts → SoundEvent).
// PURE LOGIC. Loudness comes from config/audio.ts (the effective hearing radius, metres).
// Footsteps live in player/footsteps.ts and doors in world/door.ts; all announce the same way.
//
//   player shot  : 'shot-resolved' -> payload.noise ('gunshot' or 'suppressed-shot');
//                  announced after the bullet's damage, so the guard it killed never hears it
//   reload       : 'reload-start'  -> 'reload'
//   enemy shot   : 'enemy-shot'    -> 'gunshot', with source = the enemy's id so it doesn't alert itself
import type { Vec3 } from '../types/common.ts';
import type { EventBus, SoundType } from '../types/events.ts';

export interface WeaponNoiseAudioConfig {
  loudness: Partial<Record<SoundType, number>>;
}

export interface CreateWeaponNoiseOptions {
  events: EventBus;
  audio: WeaponNoiseAudioConfig;
  listener: () => Vec3;
}

export function createWeaponNoise({ events, audio, listener }: CreateWeaponNoiseOptions): void {
  const emit = (type: SoundType, position: Vec3, source: string): void => {
    events.emit('sound', { position: { ...position }, loudness: audio.loudness[type] ?? 0, type, source });
  };

  events.on('shot-resolved', ({ origin, noise }) => {
    emit(noise ?? 'gunshot', origin, 'player');
  });
  events.on('reload-start', () => emit('reload', listener(), 'player'));
  events.on('enemy-shot', ({ enemyId, origin }) => emit('gunshot', origin, enemyId));
}
