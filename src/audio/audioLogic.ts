import { audio } from '../config/audio.ts';
import { audioBank, audioPlayback } from '../config/audioBank.ts';
import { settingsConfig } from '../config/settings.ts';
import { weapons } from '../config/weapons.ts';
import { clamp, dirFromYawPitch, lerp, rightFromYaw } from '../core/math.ts';
import type { EventMap, Settings, SoundEvent, Vec3, WeaponDef } from '../types/index.ts';
import type { Rng } from '../types/index.ts';
import type { CueVariation } from './synth.ts';

export type AudioCue = (typeof audioBank)[keyof typeof audioBank];

export interface MixerLevels {
  master: number;
  effects: number;
  ambience: number;
}

export interface ListenerOrientation {
  yaw: number;
  pitch: number;
  roll?: number;
}

export interface PlaybackCue {
  id: string;
  position?: Vec3;
  openingSpeed?: number;
}

export function lookupCue(id: string): AudioCue | undefined {
  return Object.hasOwn(audioBank, id) ? (audioBank as Record<string, AudioCue>)[id] : undefined;
}

export function varyCue(rng: Rng): CueVariation {
  return Object.fromEntries(Object.entries(audioPlayback.variation)
    .map(([key, spread]) => [key, 1 + (rng() * 2 - 1) * spread])) as unknown as CueVariation;
}

export function varyOpeningSpeed(variation: CueVariation, openingSpeed: number | undefined): CueVariation {
  if (!Number.isFinite(openingSpeed) || (openingSpeed as number) <= 0) return variation;
  const { minSpeed, defaultSpeed, maxSpeed, minPitch, maxPitch } = audioPlayback.creak;
  const speed = clamp(openingSpeed as number, minSpeed, maxSpeed);
  const pitch = speed < defaultSpeed
    ? lerp(minPitch, 1, (speed - minSpeed) / (defaultSpeed - minSpeed))
    : lerp(1, maxPitch, (speed - defaultSpeed) / (maxSpeed - defaultSpeed));
  return { ...variation, pitch: variation.pitch * pitch, duration: variation.duration * defaultSpeed / speed };
}

type VolumeKey = 'volume' | 'effectsVolume' | 'ambienceVolume';

export function mixerLevels(snapshot: Partial<Settings> | null | undefined): MixerLevels {
  const level = (name: VolumeKey): number => {
    const { min, max } = settingsConfig.sliders[name];
    const value = snapshot?.[name];
    return Number.isFinite(value) ? clamp(value as number, min, max) : settingsConfig.defaults[name];
  };
  return { master: level('volume'), effects: level('effectsVolume'), ambience: level('ambienceVolume') };
}

export function listenerAxes({ yaw, pitch, roll = 0 }: ListenerOrientation): { forward: Vec3; up: Vec3 } {
  const forward = dirFromYawPitch(yaw, pitch);
  const upright = dirFromYawPitch(yaw, pitch + Math.PI / 2);
  const right = rightFromYaw(yaw);
  const cosRoll = Math.cos(roll);
  const sinRoll = Math.sin(roll);
  const up: Vec3 = {
    x: upright.x * cosRoll - right.x * sinRoll,
    y: upright.y * cosRoll,
    z: upright.z * cosRoll - right.z * sinRoll,
  };
  return { forward, up };
}

export const isPosition = (point: unknown): point is Vec3 => {
  const record = point as Record<string, unknown> | null | undefined;
  return Number.isFinite(record?.x) && Number.isFinite(record?.y) && Number.isFinite(record?.z);
};

const soundCues: Record<string, string> = {
  gunshot: 'rifle-shot',
  'suppressed-shot': 'suppressed-shot',
  'door-open': 'door-creak',
  'door-kick': 'door-kick',
  reload: 'reload',
  takedown: 'takedown',
};

function soundCue(event: SoundEvent): PlaybackCue | undefined {
  const { type, source, position, openingSpeed } = event;
  // The core's synchronous weapon-noise adapter republishes player shots as sound events.
  if (source === 'player' && (type === 'gunshot' || type === 'suppressed-shot')) return undefined;
  if (type === 'footstep') {
    const surface = ['gravel', 'concrete', 'wood'].includes(event.surface as string) ? event.surface : 'concrete';
    const legacySlow = event.loudness === audio.loudness.footstep * audio.slowWalkFootstepScale;
    const pace = event.pace ?? (legacySlow ? 'slow-walk' : 'walk');
    return { id: `footstep-${surface}-${pace === 'slow-walk' ? 'slow-walk' : 'walk'}`, position };
  }
  if (Object.hasOwn(soundCues, type)) return { id: soundCues[type] as string, position, openingSpeed };
  return undefined;
}

type EventCueHandler = (payload: Record<string, unknown>) => PlaybackCue | undefined;

const eventCues: Record<string, EventCueHandler> = {
  'shot-fired': (payload) => {
    const { weaponId, origin } = payload as unknown as EventMap['shot-fired'];
    const weapon = Object.hasOwn(weapons, weaponId) ? (weapons as Record<string, WeaponDef>)[weaponId] : undefined;
    const suppressed = weapon?.suppressed || weapon?.noise === 'suppressed-shot';
    const id = suppressed ? 'suppressed-shot' : weaponId === 'pistol-basic' ? 'pistol-shot' : 'rifle-shot';
    return { id, position: origin };
  },
  sound: (payload) => soundCue(payload as unknown as SoundEvent),
  'dry-fire': () => ({ id: 'dry-fire' }),
  'enemy-died': (payload) => {
    const { enemy } = payload as unknown as EventMap['enemy-died'];
    return { id: 'body-fall', position: (enemy as { position?: Vec3 } | undefined)?.position };
  },
  'civilian-died': (payload) => {
    const { civilian } = payload as unknown as EventMap['civilian-died'];
    return { id: 'body-fall', position: (civilian as { position?: Vec3 } | undefined)?.position };
  },
  'guard-bark': (payload) => {
    const { position, intensity } = payload as unknown as EventMap['guard-bark'];
    return { id: `guard-bark-${intensity}`, position };
  },
};

export const playbackEvents: string[] = Object.keys(eventCues);

export function cueForEvent(name: string, payload?: unknown): PlaybackCue | undefined {
  if (!Object.hasOwn(eventCues, name)) return undefined;
  const cue = (eventCues[name] as EventCueHandler)((payload ?? {}) as Record<string, unknown>);
  if (cue && lookupCue(cue.id) && (name === 'dry-fire' || isPosition(cue.position))) return cue;
  return undefined;
}
