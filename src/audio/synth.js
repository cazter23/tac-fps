import { audioPlayback } from '../config/audioBank.js';
import { createRng } from '../core/math.js';

export function createSynth(context) {
  const noiseRng = createRng(audioPlayback.noiseSeed);
  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * audioPlayback.noiseSeconds), context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = noiseRng() * 2 - 1;

  function play(layers, variation, output, onEnd) {
    const now = context.currentTime;
    const sources = [];
    const nodes = [];
    let remaining = layers.length;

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

      let source;
      if (layer.wave) {
        source = context.createOscillator();
        source.type = layer.wave;
        source.frequency.setValueAtTime(layer.from * variation.pitch, start);
        source.frequency.exponentialRampToValueAtTime(layer.to * variation.pitch, end);
        source.connect(gain);
        source.start(start);
      } else {
        source = context.createBufferSource();
        source.buffer = noise;
        const filter = context.createBiquadFilter();
        filter.type = layer.filter;
        filter.frequency.value = layer.frequency * variation.pitch;
        filter.Q.value = layer.q;
        source.connect(filter).connect(gain);
        nodes.push(filter);
        const offset = noiseRng() * Math.max(0, noise.duration - duration);
        source.start(start, offset);
      }
      source.onended = () => {
        remaining--;
        if (remaining === 0) {
          disconnect();
          onEnd();
        }
      };
      source.stop(end);
      sources.push(source);
    }

    function disconnect() {
      for (const source of sources) {
        source.onended = null;
        source.disconnect();
      }
      for (const node of nodes) node.disconnect();
    }

    return () => {
      disconnect();
      for (const source of sources) source.stop();
    };
  }

  function loop(layers, output, onEnd) {
    const now = context.currentTime;
    const sources = [];
    const nodes = [];
    for (const layer of layers) {
      const gain = context.createGain();
      gain.gain.value = layer.gain;
      gain.connect(output);
      nodes.push(gain);

      if (layer.wave) {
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

    function disconnect() {
      sources[0].onended = null;
      for (const source of sources) source.disconnect();
      for (const node of nodes) node.disconnect();
      onEnd();
    }

    return (end = context.currentTime) => {
      sources[0].onended = disconnect;
      for (const source of sources) source.stop(end);
      if (end <= context.currentTime) disconnect();
    };
  }

  return { play, loop };
}
