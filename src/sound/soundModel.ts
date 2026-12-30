import type { Vec3 } from '../types/common.ts';
import type { SoundEvent } from '../types/events.ts';

export interface SoundListener {
  id: string;
  position: Vec3;
}

export interface SoundHearer {
  enemyId: string;
  position: Vec3;
}

// Pure logic. The radius in the event already includes any emitter-side modifiers.
export function hearersOf(soundEvent: Pick<SoundEvent, 'position' | 'loudness'>, enemies: SoundListener[]): SoundHearer[] {
  const { position, loudness } = soundEvent;
  if (loudness <= 0) return [];

  const hearers: SoundHearer[] = [];
  for (const enemy of enemies) {
    const distance = Math.hypot(
      enemy.position.x - position.x,
      enemy.position.y - position.y,
      enemy.position.z - position.z,
    );
    if (distance <= loudness) {
      hearers.push({ enemyId: enemy.id, position: { ...position } });
    }
  }
  return hearers;
}
