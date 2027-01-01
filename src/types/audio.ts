import type { Vec3 } from './common.ts';

export type SoundType =
  | 'gunshot'
  | 'suppressed-shot'
  | 'footstep'
  | 'door-open'
  | 'door-kick'
  | 'reload'
  | 'takedown'
  | 'scream';

export type SoundSurface = 'gravel' | 'concrete' | 'wood';
export type FootstepPace = 'walk' | 'crouch-walk' | 'slow-walk';

export interface SoundEvent {
  position: Vec3;
  loudness: number;
  type: SoundType;
  source?: string;
  surface?: SoundSurface;
  pace?: FootstepPace;
  openingSpeed?: number;
}

export type ToneWave = 'sine' | 'triangle' | 'square' | 'sawtooth';
export type NoiseFilter = 'bandpass' | 'highpass' | 'lowpass';

export interface ToneLayer {
  wave: ToneWave;
  from: number;
  to: number;
  duration: number;
  gain: number;
  delay: number;
  attack: number;
}

export interface NoiseLayer {
  filter: NoiseFilter;
  frequency: number;
  duration: number;
  gain: number;
  delay: number;
  q: number;
  attack: number;
}

export type PlaybackLayer = ToneLayer | NoiseLayer;

export interface AudioCue {
  label: string;
  layers: PlaybackLayer[];
}

export interface Wobble {
  frequency: number;
  depth: number;
}

export interface LoopToneLayer {
  wave: ToneWave;
  frequency: number;
  gain: number;
  modulation?: Wobble;
}

export interface LoopNoiseLayer {
  filter: NoiseFilter;
  frequency: number;
  gain: number;
  q: number;
  modulation?: Wobble;
}

export type LoopLayer = LoopToneLayer | LoopNoiseLayer;

export interface AmbienceCue {
  label?: string;
  layers: LoopLayer[];
}

export interface CueVariation {
  pitch: number;
  gain: number;
  duration: number;
}
