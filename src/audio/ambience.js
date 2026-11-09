import { ambienceBank, audioPlayback } from '../config/audioBank.js';
import { clamp } from '../core/math.js';
import { isPosition } from './audioLogic.js';

const hubKinds = ['hub-fan', 'hub-traffic', 'hub-window-rain'];

function mapEmitter(emitter) {
  if (!emitter || typeof emitter.id !== 'string' || !emitter.id) return;
  const { id, kind, position, radius, floor, footprint, gain = 1 } = emitter;
  if (!Number.isFinite(gain) || gain < 0) return;
  if (kind === 'generator' || kind === 'tv') {
    if (isPosition(position) && Number.isFinite(radius) && radius > 0) {
      const { x, y, z } = position;
      return { id, kind, position: { x, y, z }, radius, gain };
    }
  } else if ((kind === 'rain' || kind === 'wind') && Number.isInteger(floor) && footprint) {
    const { minX, minZ, maxX, maxZ } = footprint;
    if ([minX, minZ, maxX, maxZ].every(Number.isFinite) && minX < maxX && minZ < maxZ) {
      return { id, kind, floor, footprint: { minX, minZ, maxX, maxZ }, gain };
    }
  }
}

export function selectAmbience({ emitters = [], hub = false } = {}) {
  return hub
    ? hubKinds.map(kind => ({ id: kind, kind, gain: 1 }))
    : emitters.map(mapEmitter).filter(Boolean);
}

export function ambientGain(emitter, listener) {
  const { position, radius, floor, footprint, gain = 1 } = emitter;
  if (position) {
    if (!listener) return 0;
    const distance = Math.hypot(listener.x - position.x, listener.y - position.y, listener.z - position.z);
    return gain * clamp(1 - distance / radius, 0, 1);
  }
  if (footprint) {
    if (!listener || (listener.floor ?? 0) !== floor) return 0;
    const { x, z } = listener;
    const { minX, minZ, maxX, maxZ } = footprint;
    const edgeDistance = Math.min(x - minX, maxX - x, z - minZ, maxZ - z);
    // A narrow area still reaches its authored level at its centre.
    const band = Math.min(audioPlayback.areaFadeMetres, (maxX - minX) / 2, (maxZ - minZ) / 2);
    return gain * clamp(edgeDistance / band, 0, 1);
  }
  return gain;
}

export function createAmbience(context, synth, output, makePanner) {
  const loops = new Map();
  const retiring = new Set();

  function set(emitters) {
    const next = new Map(emitters.map(emitter => [emitter.id, emitter]));
    for (const [id, loop] of loops) {
      const emitter = next.get(id);
      if (emitter && loop.key === JSON.stringify(emitter)) {
        next.delete(id);
        continue;
      }
      const now = context.currentTime;
      loop.gain.gain.setTargetAtTime(0, now, audioPlayback.gainSmoothingSeconds);
      retiring.add(loop);
      loop.stop(now + audioPlayback.ambienceReleaseSeconds);
      loops.delete(id);
    }
    for (const [id, emitter] of next) {
      const gain = context.createGain();
      gain.gain.value = 0;
      const panner = emitter.position && makePanner(emitter.position);
      gain.connect(panner || output);
      const loop = { key: JSON.stringify(emitter), emitter, gain, lastGain: 0 };
      loop.stop = synth.loop(ambienceBank[emitter.kind].layers, gain, () => {
        gain.disconnect();
        panner?.disconnect();
        retiring.delete(loop);
      });
      loops.set(id, loop);
    }
  }

  function update(listener) {
    for (const loop of loops.values()) {
      const gain = Math.min(ambientGain(loop.emitter, listener), loop.gain.gain.maxValue);
      if (gain === loop.lastGain) continue;
      loop.gain.gain.setTargetAtTime(gain, context.currentTime, audioPlayback.gainSmoothingSeconds);
      loop.lastGain = gain;
    }
  }

  function dispose() {
    for (const loop of loops.values()) loop.stop();
    for (const loop of retiring) loop.stop();
    loops.clear();
    retiring.clear();
  }

  return { set, update, dispose };
}
