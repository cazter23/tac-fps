import type { Vec3 } from '../types/common.ts';
import type { SoundEvent } from '../types/events.ts';

export interface SoundListener {
  id: string;
  position: Vec3;
}

export interface SoundHearer {
  listenerId: string;
  position: Vec3;
}

// Pure logic. The radius in the event already includes any emitter-side modifiers.
export function hearersOf(soundEvent: Pick<SoundEvent, 'position' | 'loudness'>, listeners: SoundListener[]): SoundHearer[] {
  const { position, loudness } = soundEvent;
  if (loudness <= 0) return [];

  const hearers: SoundHearer[] = [];
  for (const listener of listeners) {
    const distance = Math.hypot(
      listener.position.x - position.x,
      listener.position.y - position.y,
      listener.position.z - position.z,
    );
    if (distance <= loudness) {
      hearers.push({ listenerId: listener.id, position: { ...position } });
    }
  }
  return hearers;
}
