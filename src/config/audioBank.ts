import type { SoundSurface } from '../types/index.ts';

type ToneWave = 'sine' | 'triangle' | 'square' | 'sawtooth';
type NoiseFilter = 'bandpass' | 'highpass' | 'lowpass';

interface ToneLayer {
  wave: ToneWave;
  from: number;
  to: number;
  duration: number;
  gain: number;
  delay: number;
  attack: number;
}

interface NoiseLayer {
  filter: NoiseFilter;
  frequency: number;
  duration: number;
  gain: number;
  delay: number;
  q: number;
  attack: number;
}

type Layer = ToneLayer | NoiseLayer;

interface Cue {
  label?: string;
  layers: Layer[];
}

interface AudioCue extends Cue {
  label: string;
}

interface Wobble {
  frequency: number;
  depth: number;
}

interface LoopToneLayer {
  wave: ToneWave;
  frequency: number;
  gain: number;
  modulation?: Wobble;
}

interface LoopNoiseLayer {
  filter: NoiseFilter;
  frequency: number;
  gain: number;
  q: number;
  modulation?: Wobble;
}

type AmbienceLayer = LoopToneLayer | LoopNoiseLayer;

interface AmbienceCue {
  label?: string;
  layers: AmbienceLayer[];
}

interface AudioPlayback {
  seed: number;
  noiseSeed: number;
  noiseSeconds: number;
  gainSmoothingSeconds: number;
  settingsPollSeconds: number;
  panner: {
    panningModel: 'HRTF';
    distanceModel: 'inverse';
    refDistance: number;
    rolloffFactor: number;
  };
  ambiencePanner: {
    panningModel: 'HRTF';
    rolloffFactor: number;
  };
  areaFadeMetres: number;
  ambienceReleaseSeconds: number;
  variation: {
    pitch: number;
    gain: number;
    duration: number;
  };
  creak: {
    minSpeed: number;
    defaultSpeed: number;
    maxSpeed: number;
    minPitch: number;
    maxPitch: number;
  };
}

// Playback tuning. Hearing radii and stealth rules live in audio.js.
export const audioPlayback = {
  seed: 3379,
  noiseSeed: 6917,
  noiseSeconds: 7,
  gainSmoothingSeconds: 0.035,
  settingsPollSeconds: 0.1,
  panner: { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 2, rolloffFactor: 1 },
  ambiencePanner: { panningModel: 'HRTF', rolloffFactor: 0 },
  areaFadeMetres: 2,
  ambienceReleaseSeconds: 0.21,
  variation: { pitch: 0.07, gain: 0.09, duration: 0.06 },
  creak: { minSpeed: 0.55, defaultSpeed: 1.4, maxSpeed: 3, minPitch: 0.8, maxPitch: 1.25 },
} satisfies AudioPlayback;

const tone = (
  wave: ToneWave,
  from: number,
  to: number,
  duration: number,
  gain: number,
  delay = 0,
  attack = 0.003,
): ToneLayer => ({ wave, from, to, duration, gain, delay, attack });
const noise = (
  filter: NoiseFilter,
  frequency: number,
  duration: number,
  gain: number,
  delay = 0,
  q = 0.7,
  attack = 0.003,
): NoiseLayer => ({ filter, frequency, duration, gain, delay, q, attack });

const footsteps: Record<SoundSurface, Layer[]> = {
  gravel: [
    noise('bandpass', 680, 0.14, 0.24, 0, 1.1),
    noise('highpass', 1600, 0.083, 0.18, 0.021),
    noise('bandpass', 1100, 0.09, 0.11, 0.051, 2),
  ],
  concrete: [
    noise('bandpass', 460, 0.09, 0.2, 0, 1.4),
    noise('highpass', 2100, 0.042, 0.085),
    tone('sine', 108, 62, 0.073, 0.13),
  ],
  wood: [
    tone('triangle', 190, 83, 0.11, 0.22),
    noise('bandpass', 370, 0.12, 0.19, 0, 2.4),
    noise('bandpass', 1000, 0.1, 0.09, 0.034, 4),
  ],
};

const paceTuning = { gain: 0.44, duration: 1.22, pitch: 0.89 };
const stepCues: Record<string, AudioCue> = Object.fromEntries(
  Object.entries(footsteps).flatMap(([surface, layers]): [string, AudioCue][] => [
    [`footstep-${surface}-walk`, { label: `${surface} · walk`, layers }],
    [`footstep-${surface}-slow-walk`, {
      label: `${surface} · slow-walk`,
      layers: layers.map((layer): Layer => ({
        ...layer,
        ...('wave' in layer
          ? { from: layer.from * paceTuning.pitch, to: layer.to * paceTuning.pitch }
          : { frequency: layer.frequency * paceTuning.pitch }),
        gain: layer.gain * paceTuning.gain,
        duration: layer.duration * paceTuning.duration,
      })),
    }],
  ]),
);

const bark = (label: string, from: number, to: number, duration: number, gain: number): AudioCue => ({
  label, layers: [
    tone('triangle', from, to, duration, gain, 0, 0.033),
    tone('triangle', from * 3, to * 3, duration, gain * 0.26, 0, 0.027),
    noise('bandpass', 860, duration, gain * 0.48, 0.013, 3, 0.033),
    noise('bandpass', 1470, duration * 0.64, gain * 0.34, 0.017, 4, 0.028),
  ],
});

export const audioBank = {
  'rifle-shot': { label: 'Rifle shot', layers: [
    noise('highpass', 920, 0.071, 0.37),
    noise('lowpass', 560, 0.23, 0.24),
    tone('sine', 151, 46, 0.14, 0.32),
  ] },
  'suppressed-shot': { label: 'Suppressed shot', layers: [
    noise('bandpass', 1050, 0.081, 0.26, 0, 1.25),
    tone('sine', 124, 53, 0.088, 0.19),
    noise('highpass', 2600, 0.025, 0.12, 0.019),
  ] },
  'pistol-shot': { label: 'Pistol shot', layers: [
    noise('highpass', 1550, 0.075, 0.38),
    noise('bandpass', 490, 0.125, 0.19),
    tone('triangle', 207, 89, 0.085, 0.23),
  ] },
  'dry-fire': { label: 'Dry fire', layers: [
    noise('highpass', 2400, 0.024, 0.16),
    tone('triangle', 810, 330, 0.027, 0.07),
  ] },
  reload: { label: 'Reload', layers: [
    noise('bandpass', 1800, 0.067, 0.15, 0, 2),
    noise('lowpass', 510, 0.12, 0.17, 0.21),
    tone('triangle', 392, 193, 0.062, 0.14, 0.34),
    noise('highpass', 2300, 0.074, 0.15, 0.35),
    noise('bandpass', 1280, 0.093, 0.12, 0.48),
  ] },
  ...stepCues,
  'door-creak': { label: 'Door creak', layers: [
    noise('bandpass', 370, 0.17, 0.10, 0, 2),
    tone('triangle', 410, 273, 0.47, 0.15, 0.045, 0.066),
    tone('triangle', 188, 320, 0.38, 0.11, 0.22, 0.058),
    noise('bandpass', 660, 0.34, 0.095, 0.12, 4, 0.068),
    noise('highpass', 1200, 0.09, 0.07, 0.51),
  ] },
  'door-kick': { label: 'Door kick', layers: [
    tone('sine', 126, 38, 0.19, 0.32),
    noise('bandpass', 560, 0.23, 0.36, 0, 1.2),
    noise('highpass', 1250, 0.12, 0.19, 0.017),
    noise('bandpass', 520, 0.14, 0.13, 0.15, 1.8),
  ] },
  'body-fall': { label: 'Body fall', layers: [
    noise('lowpass', 760, 0.21, 0.15, 0, 0.7, 0.039),
    tone('sine', 100, 37, 0.17, 0.24, 0.115),
    noise('lowpass', 300, 0.2, 0.23, 0.115),
  ] },
  takedown: { label: 'Takedown', layers: [
    noise('bandpass', 600, 0.17, 0.18, 0, 0.8, 0.026),
    tone('sine', 120, 52, 0.10, 0.21, 0.056),
    noise('lowpass', 310, 0.23, 0.16, 0.12, 0.7, 0.022),
  ] },
  'guard-bark-mutter': bark('Guard mutter', 104, 82, 0.23, 0.17),
  'guard-bark-question': bark('Guard question', 113, 185, 0.36, 0.23),
  'guard-bark-shout': bark('Guard shout', 192, 122, 0.45, 0.36),
} satisfies Record<string, AudioCue>;

const loopTone = (wave: ToneWave, frequency: number, gain: number, modulation?: Wobble): LoopToneLayer =>
  ({ wave, frequency, gain, modulation });
const loopNoise = (
  filter: NoiseFilter,
  frequency: number,
  gain: number,
  q: number,
  modulation?: Wobble,
): LoopNoiseLayer => ({ filter, frequency, gain, q, modulation });
const wobble = (frequency: number, depth: number): Wobble => ({ frequency, depth });

export const ambienceBank = {
  generator: { label: 'Generator', layers: [
    loopTone('sine', 51, 0.085, wobble(5.1, 0.15)),
    loopTone('triangle', 102, 0.046, wobble(5.1, 0.11)),
    loopTone('sine', 153, 0.024),
    loopNoise('bandpass', 310, 0.045, 1.2, wobble(5.1, 0.28)),
  ] },
  tv: { label: 'Distant TV', layers: [
    loopTone('triangle', 129, 0.022, wobble(4.8, 0.91)),
    loopTone('triangle', 169, 0.017, wobble(6.1, 0.92)),
    loopNoise('bandpass', 590, 0.09, 3, wobble(4.8, 0.85)),
    loopNoise('bandpass', 1340, 0.055, 4, wobble(6.1, 0.9)),
    loopNoise('bandpass', 1920, 0.027, 2, wobble(0.79, 0.75)),
  ] },
  rain: { label: 'Rain', layers: [
    loopNoise('bandpass', 1450, 0.17, 0.6, wobble(0.23, 0.17)),
    loopNoise('highpass', 3200, 0.063, 0.7, wobble(0.91, 0.16)),
  ] },
  wind: { label: 'Night wind', layers: [
    loopNoise('lowpass', 240, 0.22, 0.9, wobble(0.16, 0.72)),
    loopNoise('bandpass', 590, 0.11, 1.3, wobble(0.27, 0.78)),
  ] },
  'hub-fan': { layers: [
    loopTone('sine', 72, 0.018, wobble(6, 0.17)),
    loopNoise('lowpass', 360, 0.073, 0.7, wobble(6, 0.13)),
  ] },
  'hub-traffic': { layers: [
    loopNoise('bandpass', 112, 0.13, 0.85, wobble(0.13, 0.84)),
    loopNoise('lowpass', 240, 0.065, 0.7, wobble(0.21, 0.73)),
  ] },
  'hub-window-rain': { layers: [
    loopNoise('bandpass', 870, 0.097, 0.75, wobble(0.37, 0.22)),
    loopNoise('bandpass', 2200, 0.043, 1.1, wobble(0.49, 0.35)),
  ] },
} satisfies Record<string, AmbienceCue>;
