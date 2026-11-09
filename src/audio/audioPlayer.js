// Browser playback only. Simulation hearing lives in sound/soundModel.js.
import { audioPlayback } from '../config/audioBank.js';
import { createRng } from '../core/math.js';
import { cueForEvent, listenerAxes, isPosition, lookupCue, mixerLevels, playbackEvents, varyCue, varyOpeningSpeed } from './audioLogic.js';
import { createAmbience, selectAmbience } from './ambience.js';
import { createSynth } from './synth.js';

export function createAudio(bus, getListener, settings) {
  const rng = createRng(audioPlayback.seed);
  const voices = new Set();
  let context;
  let synth;
  let ambient;
  let scene = [];
  let channels;
  let lastLevels;
  let nextSettingsRead = 0;
  let disposed = false;

  function updateLevels(force) {
    const now = context.currentTime;
    if (!force && now < nextSettingsRead) return;
    nextSettingsRead = now + audioPlayback.settingsPollSeconds;
    const levels = mixerLevels(settings.getSettings());
    for (const [name, value] of Object.entries(levels)) {
      if (!lastLevels) channels[name].gain.value = value;
      else if (value !== lastLevels[name]) {
        channels[name].gain.setTargetAtTime(value, now, audioPlayback.gainSmoothingSeconds);
      }
    }
    lastLevels = levels;
  }

  function update() {
    if (disposed || context?.state !== 'running') return;
    updateLevels(false);
    const pose = getListener();
    ambient.update(isPosition(pose) ? pose : undefined);
    if (!isPosition(pose) || !Number.isFinite(pose.yaw) || !Number.isFinite(pose.pitch)
      || !Number.isFinite(pose.roll ?? 0)) return;
    const { forward, up } = listenerAxes(pose);
    const { listener, currentTime } = context;
    if (!listener.positionX || !listener.forwardX || !listener.upX) {
      listener.setPosition(pose.x, pose.y, pose.z);
      listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
      return;
    }
    setVector(listener, 'position', pose, currentTime);
    setVector(listener, 'forward', forward, currentTime);
    setVector(listener, 'up', up, currentTime);
  }

  async function unlock() {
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
          createPanner(context, position, ambience, audioPlayback.ambiencePanner));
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

  function setAmbience(options) {
    if (disposed) return;
    scene = selectAmbience(options);
    ambient?.set(scene);
    update();
  }

  function play(id, { position, openingSpeed } = {}) {
    if (disposed || context?.state !== 'running') return false;
    const cue = lookupCue(id);
    if (!cue || (position != null && !isPosition(position))) return false;
    const variation = varyCue(rng);
    const panner = position && createPanner(context, position, channels.effects);
    const end = () => {
      panner?.disconnect();
      voices.delete(stop);
    };
    const tuned = id === 'door-creak' ? varyOpeningSpeed(variation, openingSpeed) : variation;
    const stopLayers = synth.play(cue.layers, tuned, panner || channels.effects, end);
    const stop = () => {
      stopLayers();
      end();
    };
    voices.add(stop);
    return true;
  }

  const subscriptions = playbackEvents.map(name => bus.on(name, payload => {
    const cue = cueForEvent(name, payload);
    if (cue) play(cue.id, cue);
  }));

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const unsubscribe of subscriptions) unsubscribe();
    for (const stop of voices) stop();
    ambient?.dispose();
    return context?.close();
  }

  return { unlock, update, play, setAmbience, dispose };
}

function setVector(node, name, { x, y, z }, now) {
  node[name + 'X'].setValueAtTime(x, now);
  node[name + 'Y'].setValueAtTime(y, now);
  node[name + 'Z'].setValueAtTime(z, now);
}

function createPanner(context, position, output, options = audioPlayback.panner) {
  const panner = new PannerNode(context, options);
  setVector(panner, 'position', position, context.currentTime);
  panner.connect(output);
  return panner;
}
