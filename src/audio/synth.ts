import { audioPlayback } from '../config/audioBank.ts';
import { createRng } from '../core/math.ts';
import type {
  CueVariation,
  LoopLayer,
  LoopNoiseLayer,
  LoopToneLayer,
  NoiseFilter,
  NoiseLayer,
  PlaybackLayer,
  ToneLayer,
  ToneWave,
  Wobble,
} from '../types/index.ts';

export type {
  CueVariation,
  LoopLayer,
  LoopNoiseLayer,
  LoopToneLayer,
  NoiseFilter,
  NoiseLayer,
  PlaybackLayer,
  ToneLayer,
  ToneWave,
  Wobble,
};

export interface Synth {
  play(layers: PlaybackLayer[], variation: CueVariation, output: AudioNode, onEnd: () => void): () => void;
  loop(layers: LoopLayer[], output: AudioNode, onEnd: () => void): (end?: number) => void;
}

export function createSynth(context: BaseAudioContext): Synth {
  const noiseRng = createRng(audioPlayback.noiseSeed);
  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * audioPlayback.noiseSeconds), context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = noiseRng() * 2 - 1;

  function play(layers: PlaybackLayer[], variation: CueVariation, output: AudioNode, onEnd: () => void): () => void {
    const now = context.currentTime;
    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [];
    let remaining = layers.length;
    let ended = false;

    for (const layer of layers) {
      const start = now + layer.delay * variation.duration;
      const duration = layer.duration * variation.duration;
      const end = start + duration;
      const gain = context.createGain();
      const peak = layer.gain * variation.gain;
      gain.gain.setValueAtTime(0, start);
      const attackEnd = start + Math.min(layer.attack, duration / 2);
      gain.gain.linearRampToValueAtTime(peak, attackEnd);
      gain.gain.setTargetAtTime(0, attackEnd, (end - attackEnd) / 6);
      gain.gain.setValueAtTime(0, end);
      gain.connect(output);
      nodes.push(gain);

      let source: AudioScheduledSourceNode;
      if ('wave' in layer) {
        const oscillator = context.createOscillator();
        source = oscillator;
        oscillator.type = layer.wave;
        oscillator.frequency.setValueAtTime(layer.from * variation.pitch, start);
        oscillator.frequency.exponentialRampToValueAtTime(layer.to * variation.pitch, end);
        oscillator.connect(gain);
        oscillator.start(start);
      } else {
        const bufferSource = context.createBufferSource();
        source = bufferSource;
        bufferSource.buffer = noise;
        const filter = context.createBiquadFilter();
        filter.type = layer.filter;
        filter.frequency.value = layer.frequency * variation.pitch;
        filter.Q.value = layer.q;
        bufferSource.connect(filter).connect(gain);
        nodes.push(filter);
        const offset = noiseRng() * Math.max(0, noise.duration - duration);
        bufferSource.start(start, offset);
      }
      source.onended = () => {
        remaining--;
        if (remaining === 0 && !ended) {
          ended = true;
          disconnect();
          onEnd();
        }
      };
      source.stop(end);
      sources.push(source);
    }

    function disconnect(): void {
      for (const source of sources) {
        source.onended = null;
        source.disconnect();
      }
      for (const node of nodes) node.disconnect();
    }

    return () => {
      if (ended) return;
      ended = true;
      disconnect();
      for (const source of sources) {
        try { source.stop(); } catch { /* already stopped */ }
      }
    };
  }

  function loop(layers: LoopLayer[], output: AudioNode, onEnd: () => void): (end?: number) => void {
    const now = context.currentTime;
    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [];
    let ended = false;
    for (const layer of layers) {
      const gain = context.createGain();
      gain.gain.value = layer.gain;
      gain.connect(output);
      nodes.push(gain);

      if ('wave' in layer) {
        const tone = context.createOscillator();
        tone.type = layer.wave;
        tone.frequency.value = layer.frequency;
        tone.connect(gain);
        tone.start(now);
        sources.push(tone);
      } else {
        const source = context.createBufferSource();
        source.buffer = noise;
        source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = layer.filter;
        filter.frequency.value = layer.frequency;
        filter.Q.value = layer.q;
        source.connect(filter).connect(gain);
        source.start(now, noiseRng() * noise.duration);
        sources.push(source);
        nodes.push(filter);
      }

      if (layer.modulation) {
        const lfo = context.createOscillator();
        const depth = context.createGain();
        lfo.frequency.value = layer.modulation.frequency;
        depth.gain.value = layer.gain * layer.modulation.depth;
        lfo.connect(depth).connect(gain.gain);
        lfo.start(now);
        sources.push(lfo);
        nodes.push(depth);
      }
    }

    function disconnect(): void {
      if (ended) return;
      ended = true;
      const first = sources[0] as AudioScheduledSourceNode;
      first.onended = null;
      for (const source of sources) source.disconnect();
      for (const node of nodes) node.disconnect();
      onEnd();
    }

    return (end: number = context.currentTime) => {
      if (ended) return;
      const first = sources[0] as AudioScheduledSourceNode;
      first.onended = disconnect;
      for (const source of sources) {
        try { source.stop(end); } catch { /* already stopped */ }
      }
      if (end <= context.currentTime) disconnect();
    };
  }

  return { play, loop };
}
