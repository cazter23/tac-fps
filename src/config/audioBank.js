// Playback tuning. Hearing radii and stealth rules live in audio.js.
export const audioPlayback = {
  seed: 3379,
  noiseSeed: 6917,
  noiseSeconds: 2,
  gainSmoothingSeconds: 0.035,
  settingsPollSeconds: 0.1,
  panner: { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 2, rolloffFactor: 1 },
  variation: { pitch: 0.07, gain: 0.09, duration: 0.06 },
};

const tone = (wave, from, to, duration, gain, delay = 0, attack = 0.003) =>
  ({ wave, from, to, duration, gain, delay, attack });
const noise = (filter, frequency, duration, gain, delay = 0, q = 0.7, attack = 0.003) =>
  ({ filter, frequency, duration, gain, delay, q, attack });

export const audioBank = {
  'rifle-shot': { label: 'Rifle shot', layers: [
    noise('highpass', 920, 0.071, 0.37),
    noise('lowpass', 560, 0.23, 0.24),
    tone('sine', 151, 46, 0.14, 0.32),
  ] },
};
