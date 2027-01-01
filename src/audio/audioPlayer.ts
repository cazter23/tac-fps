// Browser playback only. Simulation hearing lives in sound/soundModel.ts.
import { audioPlayback } from '../config/audioBank.ts';
import { createRng } from '../core/math.ts';
import type { EventBus, Settings, Vec3 } from '../types/index.ts';
import { cueForEvent, listenerAxes, isPosition, lookupCue, mixerLevels, playbackEvents, varyCue, varyOpeningSpeed } from './audioLogic.ts';
import type { MixerLevels } from './audioLogic.ts';
import { createAmbience, selectAmbience } from './ambience.ts';
import type { AmbienceController, SelectedAmbienceEmitter } from './ambience.ts';
import { createSynth } from './synth.ts';
import type { Synth } from './synth.ts';

export interface AudioListenerPose {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  pitch?: number;
  roll?: number;
  floor?: number;
}

export interface AudioSettingsSource {
  getSettings(): Settings;
}

export interface PlayOptions {
  position?: Vec3;
  openingSpeed?: number;
}

export interface AudioController {
  unlock(): Promise<boolean>;
  update(): void;
  play(id: string, options?: PlayOptions): boolean;
  setAmbience(options?: { emitters?: unknown[]; hub?: boolean }): void;
  dispose(): Promise<void> | undefined;
}

interface AudioChannels {
  master: GainNode;
  effects: GainNode;
  ambience: GainNode;
}

export function createAudio(
  bus: EventBus,
  getListener: () => AudioListenerPose | null | undefined,
  settings: AudioSettingsSource,
): AudioController {
  const rng = createRng(audioPlayback.seed);
  const voices = new Set<() => void>();
  let context: AudioContext | undefined;
  let synth: Synth | undefined;
  let ambient: AmbienceController | undefined;
  let scene: SelectedAmbienceEmitter[] = [];
  let channels: AudioChannels | undefined;
  let lastLevels: MixerLevels | undefined;
  let nextSettingsRead = 0;
  let disposed = false;

  function updateLevels(force: boolean): void {
    const now = context!.currentTime;
    if (!force && now < nextSettingsRead) return;
    nextSettingsRead = now + audioPlayback.settingsPollSeconds;
    const levels = mixerLevels(settings.getSettings());
    for (const [name, value] of Object.entries(levels)) {
      if (!lastLevels) channels![name as keyof AudioChannels].gain.value = value;
      else if (value !== lastLevels[name as keyof MixerLevels]) {
        channels![name as keyof AudioChannels].gain.setTargetAtTime(value, now, audioPlayback.gainSmoothingSeconds);
      }
    }
    lastLevels = levels;
  }

  function update(): void {
    if (disposed || context?.state !== 'running') return;
    updateLevels(false);
    const pose = getListener();
    ambient!.update(isPosition(pose) ? pose : undefined);
    if (!isPosition(pose) || !Number.isFinite(pose.yaw) || !Number.isFinite(pose.pitch)
      || !Number.isFinite(pose.roll ?? 0)) return;
    const { forward, up } = listenerAxes({ yaw: pose.yaw as number, pitch: pose.pitch as number, roll: pose.roll ?? 0 });
    const { listener, currentTime } = context;
    if (!listener.positionX || !listener.forwardX || !listener.upX) {
      listener.setPosition(pose.x, pose.y, pose.z);
      listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
      return;
    }
    setAudioVec3(listener.positionX, listener.positionY, listener.positionZ, pose, currentTime);
    setAudioVec3(listener.forwardX, listener.forwardY, listener.forwardZ, forward, currentTime);
    setAudioVec3(listener.upX, listener.upY, listener.upZ, up, currentTime);
  }

  async function unlock(): Promise<boolean> {
    if (disposed || !globalThis.AudioContext) return false;
    try {
      if (!context) {
        context = new AudioContext();
        const master = context.createGain();
        const effects = context.createGain();
        const ambience = context.createGain();
        master.connect(context.destination);
        effects.connect(master);
        ambience.connect(master);
        channels = { master, effects, ambience };
        synth = createSynth(context);
        ambient = createAmbience(context, synth, ambience, position =>
          createPanner(context!, position, ambience, audioPlayback.ambiencePanner));
        ambient.set(scene);
        updateLevels(true);
      }
      if (context.state !== 'running') await context.resume();
      update();
      return !disposed && context.state === 'running';
    } catch {
      return false;
    }
  }

  function setAmbience(options?: { emitters?: unknown[]; hub?: boolean }): void {
    if (disposed) return;
    scene = selectAmbience(options);
    ambient?.set(scene);
    update();
  }

  function play(id: string, { position, openingSpeed }: PlayOptions = {}): boolean {
    if (disposed || context?.state !== 'running') return false;
    const cue = lookupCue(id);
    if (!cue || (position != null && !isPosition(position))) return false;
    const variation = varyCue(rng);
    const panner = position && createPanner(context!, position, channels!.effects);
    let stop: (() => void) | undefined;
    let finished = false;
    const end = (): void => {
      finished = true;
      panner?.disconnect();
      if (stop) voices.delete(stop);
    };
    const tuned = id === 'door-creak' ? varyOpeningSpeed(variation, openingSpeed) : variation;
    const stopLayers = synth!.play(cue.layers, tuned, panner || channels!.effects, end);
    stop = (): void => {
      stopLayers();
      end();
    };
    if (!finished) voices.add(stop);
    return true;
  }

  const unsubscribe = bus.onAny(playbackEvents, (name, payload) => {
    const cue = cueForEvent(name, payload);
    if (cue) play(cue.id, cue);
  });

  function dispose(): Promise<void> | undefined {
    if (disposed) return undefined;
    disposed = true;
    unsubscribe();
    for (const stop of voices) stop();
    ambient?.dispose();
    return context?.close();
  }

  return { unlock, update, play, setAmbience, dispose };
}

function setAudioVec3(
  paramX: AudioParam,
  paramY: AudioParam,
  paramZ: AudioParam,
  { x, y, z }: Vec3,
  now: number,
): void {
  paramX.setValueAtTime(x, now);
  paramY.setValueAtTime(y, now);
  paramZ.setValueAtTime(z, now);
}

function createPanner(
  context: BaseAudioContext,
  position: Vec3,
  output: AudioNode,
  options: PannerOptions = audioPlayback.panner,
): PannerNode {
  const panner = new PannerNode(context, options);
  setAudioVec3(panner.positionX, panner.positionY, panner.positionZ, position, context.currentTime);
  panner.connect(output);
  return panner;
}
