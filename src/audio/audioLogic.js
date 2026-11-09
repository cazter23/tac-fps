import { audio } from '../config/audio.js';
import { audioBank, audioPlayback } from '../config/audioBank.js';
import { settingsConfig } from '../config/settings.js';
import { weapons } from '../config/weapons.js';
import { clamp, dirFromYawPitch, lerp, rightFromYaw } from '../core/math.js';

export function lookupCue(id) {
  return Object.hasOwn(audioBank, id) ? audioBank[id] : undefined;
}

export function varyCue(rng) {
  return Object.fromEntries(Object.entries(audioPlayback.variation)
    .map(([key, spread]) => [key, 1 + (rng() * 2 - 1) * spread]));
}

export function varyOpeningSpeed(variation, openingSpeed) {
  if (!Number.isFinite(openingSpeed) || openingSpeed <= 0) return variation;
  const { minSpeed, defaultSpeed, maxSpeed, minPitch, maxPitch } = audioPlayback.creak;
  const speed = clamp(openingSpeed, minSpeed, maxSpeed);
  const pitch = speed < defaultSpeed
    ? lerp(minPitch, 1, (speed - minSpeed) / (defaultSpeed - minSpeed))
    : lerp(1, maxPitch, (speed - defaultSpeed) / (maxSpeed - defaultSpeed));
  return { ...variation, pitch: variation.pitch * pitch, duration: variation.duration * defaultSpeed / speed };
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

export const isPosition = (point) => Number.isFinite(point?.x) && Number.isFinite(point.y) && Number.isFinite(point.z);

const soundCues = {
  gunshot: 'rifle-shot',
  'suppressed-shot': 'suppressed-shot',
  'door-open': 'door-creak',
  'door-kick': 'door-kick',
  reload: 'reload',
  takedown: 'takedown',
};

function soundCue(event) {
  const { type, source, position, openingSpeed } = event;
  // The core's synchronous weapon-noise adapter republishes player shots as sound events.
  if (source === 'player' && (type === 'gunshot' || type === 'suppressed-shot')) return;
  if (type === 'footstep') {
    const surface = ['gravel', 'concrete', 'wood'].includes(event.surface) ? event.surface : 'concrete';
    const legacySlow = event.loudness === audio.loudness.footstep * audio.slowWalkFootstepScale;
    const pace = event.pace ?? (legacySlow ? 'slow-walk' : 'walk');
    const quiet = pace === 'slow-walk' || pace === 'crouch-walk';
    return { id: `footstep-${surface}-${quiet ? 'slow-walk' : 'walk'}`, position };
  }
  if (Object.hasOwn(soundCues, type)) return { id: soundCues[type], position, openingSpeed };
}

const eventCues = {
  'shot-fired': ({ weaponId, origin }) => {
    const weapon = Object.hasOwn(weapons, weaponId) ? weapons[weaponId] : undefined;
    const suppressed = weapon?.suppressed || weapon?.noise === 'suppressed-shot';
    const id = suppressed ? 'suppressed-shot' : weaponId === 'pistol-basic' ? 'pistol-shot' : 'rifle-shot';
    return { id, position: origin };
  },
  sound: soundCue,
  'dry-fire': () => ({ id: 'dry-fire' }),
  'enemy-died': ({ enemy }) => ({ id: 'body-fall', position: enemy?.position }),
  'civilian-died': ({ civilian }) => ({ id: 'body-fall', position: civilian?.position }),
  'guard-bark': ({ position, intensity }) => ({ id: `guard-bark-${intensity}`, position }),
};

export const playbackEvents = Object.keys(eventCues);

export function cueForEvent(name, payload) {
  if (!Object.hasOwn(eventCues, name)) return;
  const cue = eventCues[name](payload ?? {});
  if (cue && lookupCue(cue.id) && (name === 'dry-fire' || isPosition(cue.position))) return cue;
}
