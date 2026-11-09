import { audioBank, audioPlayback } from '../config/audioBank.js';
import { settingsConfig } from '../config/settings.js';
import { clamp, dirFromYawPitch, rightFromYaw } from '../core/math.js';

export function lookupCue(id) {
  return Object.hasOwn(audioBank, id) ? audioBank[id] : undefined;
}

export function varyCue(rng) {
  return Object.fromEntries(Object.entries(audioPlayback.variation)
    .map(([key, spread]) => [key, 1 + (rng() * 2 - 1) * spread]));
}

export function mixerLevels(snapshot) {
  const level = (name) => {
    const { min, max } = settingsConfig.sliders[name];
    const value = snapshot?.[name];
    return Number.isFinite(value) ? clamp(value, min, max) : settingsConfig.defaults[name];
  };
  return { master: level('volume'), effects: level('effectsVolume'), ambience: level('ambienceVolume') };
}

export function listenerAxes({ yaw, pitch, roll = 0 }) {
  const forward = dirFromYawPitch(yaw, pitch);
  const upright = dirFromYawPitch(yaw, pitch + Math.PI / 2);
  const right = rightFromYaw(yaw);
  const cosRoll = Math.cos(roll);
  const sinRoll = Math.sin(roll);
  const up = {
    x: upright.x * cosRoll - right.x * sinRoll,
    y: upright.y * cosRoll,
    z: upright.z * cosRoll - right.z * sinRoll,
  };
  return { forward, up };
}

export const playbackEvents = ['shot-fired'];

export function cueForEvent(name, payload) {
  if (name === 'shot-fired' && payload?.origin) {
    return { id: 'rifle-shot', position: payload.origin };
  }
}
