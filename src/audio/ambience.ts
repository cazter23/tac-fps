import { ambienceBank, audioPlayback } from '../config/audioBank.ts';
import { clamp } from '../core/math.ts';
import type { AmbienceCue, AmbientEmitter, Footprint, Vec3 } from '../types/index.ts';
import { isPosition } from './audioLogic.ts';
import type { Synth } from './synth.ts';

const ambienceCues: Record<string, AmbienceCue> = ambienceBank;

export interface SelectedAmbienceEmitter {
  id: string;
  kind: string;
  position?: Vec3;
  radius?: number;
  floor?: number;
  footprint?: Footprint;
  gain?: number;
}

export interface AmbienceListener extends Vec3 {
  floor?: number;
}

export interface SelectAmbienceOptions {
  emitters?: unknown[];
  hub?: boolean;
}

export interface AmbienceController {
  set(emitters: SelectedAmbienceEmitter[]): void;
  update(listener: AmbienceListener | undefined): void;
  dispose(): void;
}

const hubKinds = ['hub-fan', 'hub-traffic', 'hub-window-rain'];

function mapEmitter(emitter: unknown): SelectedAmbienceEmitter | undefined {
  if (!emitter || typeof emitter !== 'object') return undefined;
  const record = emitter as Record<string, unknown>;
  if (typeof record.id !== 'string' || !record.id) return undefined;
  const { id, kind, position, radius, floor, footprint, gain = 1 } = record as {
    id: string;
    kind: string;
    position?: Vec3;
    radius?: number;
    floor?: number;
    footprint?: Footprint;
    gain?: number;
  };
  if (!Number.isFinite(gain) || (gain as number) < 0) return undefined;
  if (kind === 'generator' || kind === 'tv') {
    if (isPosition(position) && Number.isFinite(radius) && (radius as number) > 0) {
      const { x, y, z } = position;
      return { id, kind, position: { x, y, z }, radius: radius as number, gain };
    }
  } else if ((kind === 'rain' || kind === 'wind') && Number.isInteger(floor) && footprint) {
    const { minX, minZ, maxX, maxZ } = footprint;
    if ([minX, minZ, maxX, maxZ].every(Number.isFinite) && minX < maxX && minZ < maxZ) {
      return { id, kind, floor: floor as number, footprint: { minX, minZ, maxX, maxZ }, gain };
    }
  }
  return undefined;
}

export function selectAmbience({ emitters = [], hub = false }: SelectAmbienceOptions = {}): SelectedAmbienceEmitter[] {
  return hub
    ? hubKinds.map(kind => ({ id: kind, kind, gain: 1 }))
    : emitters.map(mapEmitter).filter((emitter): emitter is SelectedAmbienceEmitter => Boolean(emitter));
}

export function ambientGain(
  emitter: SelectedAmbienceEmitter | AmbientEmitter,
  listener?: AmbienceListener | null,
): number {
  const { position, radius, floor, footprint, gain = 1 } = emitter as SelectedAmbienceEmitter;
  if (position) {
    if (!listener) return 0;
    const distance = Math.hypot(listener.x - position.x, listener.y - position.y, listener.z - position.z);
    return gain * clamp(1 - distance / (radius as number), 0, 1);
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

interface AmbienceLoop {
  key: string;
  emitter: SelectedAmbienceEmitter;
  gain: GainNode;
  lastGain: number;
  stop: (end?: number) => void;
}

export function createAmbience(
  context: BaseAudioContext,
  synth: Synth,
  output: AudioNode,
  makePanner: (position: Vec3) => AudioNode,
): AmbienceController {
  const loops = new Map<string, AmbienceLoop>();
  const retiring = new Set<AmbienceLoop>();

  function set(emitters: SelectedAmbienceEmitter[]): void {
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
      const loop: AmbienceLoop = { key: JSON.stringify(emitter), emitter, gain, lastGain: 0, stop: () => undefined };
      loop.stop = synth.loop(
        ambienceCues[emitter.kind]!.layers,
        gain,
        () => {
          gain.disconnect();
          panner?.disconnect();
          retiring.delete(loop);
        },
      );
      loops.set(id, loop);
    }
  }

  function update(listener: AmbienceListener | undefined): void {
    for (const loop of loops.values()) {
      const gain = Math.min(ambientGain(loop.emitter, listener), loop.gain.gain.maxValue);
      if (gain === loop.lastGain) continue;
      loop.gain.gain.setTargetAtTime(gain, context.currentTime, audioPlayback.gainSmoothingSeconds);
      loop.lastGain = gain;
    }
  }

  function dispose(): void {
    for (const loop of loops.values()) loop.stop();
    for (const loop of retiring) loop.stop();
    loops.clear();
    retiring.clear();
  }

  return { set, update, dispose };
}
