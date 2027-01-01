import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudio } from '../src/audio/audioPlayer.ts';
import { createSynth } from '../src/audio/synth.ts';
import { createEventBus } from '../src/game/events.ts';
import { mountHud } from '../src/ui/hud.ts';

class MockElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.textContent = '';
    this.className = '';
    this.dataset = {};
    this.style = {};
    this.attributes = new Map();
    this.replaceCount = 0;
  }

  append(...children) {
    this.children.push(...children);
  }

  replaceChildren(...children) {
    this.children = [...children];
    this.replaceCount += 1;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  toggleAttribute(name, force) {
    if (force) this.attributes.set(name, '');
    else this.attributes.delete(name);
  }

  addEventListener() {}
  remove() {}
}

function findElement(root, predicate) {
  if (predicate(root)) return root;
  for (const child of root.children) {
    if (child instanceof MockElement) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
  }
  return undefined;
}

const hudState = (overrides = {}) => ({
  ammo: 30,
  magazine: 30,
  objectives: [],
  phase: 'op',
  alertLevel: 'unaware',
  extraction: 'Extraction · 10 m',
  prompt: '',
  reloading: false,
  weapon: '',
  radioLine: '',
  noiseLevel: 0.25,
  compassBearing: 0,
  tagMarkers: [],
  ...overrides,
});

test('hud normalizes negative bearings and only rebuilds changed objectives', t => {
  const priorDocument = globalThis.document;
  globalThis.document = { createElement: tag => new MockElement(tag) };
  t.after(() => {
    if (priorDocument === undefined) delete globalThis.document;
    else globalThis.document = priorDocument;
  });

  const host = new MockElement('div');
  const hud = mountHud(host);
  const root = host.children[0];
  const heading = findElement(root, node => node.className.includes('tac-hud__heading'));
  const bearing = heading.children.find(node => node.tagName === 'STRONG');
  const objectives = findElement(root, node => node.className.includes('tac-hud__objectives'));

  for (const compassBearing of [-1, -45, -360, -725, 359.6]) {
    hud.update(hudState({ compassBearing }));
    const text = bearing.textContent;
    assert.doesNotMatch(text, /undefined/);
    const match = /^(N|NE|E|SE|S|SW|W|NW) (\d{3})°$/.exec(text);
    assert.ok(match, `expected a valid bearing label, got ${text}`);
    const expectedDegrees = Math.round(((compassBearing % 360) + 360) % 360) % 360;
    assert.equal(Number(match[2]), expectedDegrees);
  }
  hud.update(hudState({ compassBearing: -1 }));
  assert.equal(bearing.textContent, 'N 359°');
  hud.update(hudState({ compassBearing: -45 }));
  assert.equal(bearing.textContent, 'NW 315°');
  hud.update(hudState({ compassBearing: -360 }));
  assert.equal(bearing.textContent, 'N 000°');

  const initialObjectives = [
    { id: 'a', label: 'Alpha', state: 'active' },
    { id: 'b', label: 'Beta', state: 'complete' },
  ];
  hud.update(hudState({ objectives: initialObjectives }));
  const firstRender = objectives.replaceCount;
  assert.equal(objectives.children.length, 2);
  const renderedNodes = [...objectives.children];

  hud.update(hudState({
    objectives: [
      { id: 'a', label: 'Alpha', state: 'active' },
      { id: 'b', label: 'Beta', state: 'complete' },
    ],
  }));
  assert.equal(objectives.replaceCount, firstRender);
  assert.equal(objectives.children[0], renderedNodes[0]);
  assert.equal(objectives.children[1], renderedNodes[1]);

  hud.update(hudState({
    objectives: [
      { id: 'a', label: 'Alpha', state: 'failed' },
      { id: 'b', label: 'Beta', state: 'complete' },
    ],
  }));
  assert.equal(objectives.replaceCount, firstRender + 1);
  assert.equal(objectives.children[0].children[1].textContent, 'failed');
  assert.match(objectives.children[0].children[1].className, /--failed/);

  hud.update(hudState({
    objectives: [
      { id: 'a', label: 'Alpha', state: 'failed' },
      { id: 'b', label: 'Gamma', state: 'complete' },
    ],
  }));
  assert.equal(objectives.replaceCount, firstRender + 2);
  assert.equal(objectives.children[1].children[0].textContent, 'Gamma');
});

class FakeParam {
  constructor(value = 0) {
    this.value = value;
    this.maxValue = 1;
  }

  setValueAtTime(value) {
    this.value = value;
    return this;
  }

  linearRampToValueAtTime(value) {
    this.value = value;
    return this;
  }

  exponentialRampToValueAtTime(value) {
    this.value = value;
    return this;
  }

  setTargetAtTime(value) {
    this.value = value;
    return this;
  }
}

class FakeNode {
  constructor() {
    this.disconnected = 0;
  }

  connect(target) {
    return target;
  }

  disconnect() {
    this.disconnected += 1;
  }
}

class FakeGain extends FakeNode {
  constructor() {
    super();
    this.gain = new FakeParam(0);
  }
}

class FakeFilter extends FakeNode {
  constructor() {
    super();
    this.type = 'lowpass';
    this.frequency = new FakeParam();
    this.Q = new FakeParam();
  }
}

class FakeSource extends FakeNode {
  constructor(context, kind) {
    super();
    this.context = context;
    this.kind = kind;
    this.onended = null;
    this.started = false;
    this.stopCalls = 0;
    this.frequency = new FakeParam();
    this.type = '';
    this.buffer = null;
    this.loop = false;
  }

  start() {
    this.started = true;
  }

  stop(time) {
    this.stopCalls += 1;
    this.lastStopTime = time;
    if (this.context.failStops) throw new Error('InvalidStateError');
    if (this.context.endSynchronously) this.onended?.();
  }
}

class FakeAudioContext {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 8;
    this.state = 'running';
    this.destination = new FakeNode();
    this.listener = { setPosition() {}, setOrientation() {} };
    this.sources = [];
    this.gains = [];
    this.filters = [];
    this.failStops = false;
    this.endSynchronously = false;
  }

  createBuffer(channels, length, sampleRate) {
    const data = new Float32Array(length);
    return { duration: length / sampleRate, getChannelData: () => data };
  }

  createGain() {
    const node = new FakeGain();
    this.gains.push(node);
    return node;
  }

  createOscillator() {
    const source = new FakeSource(this, 'oscillator');
    this.sources.push(source);
    return source;
  }

  createBufferSource() {
    const source = new FakeSource(this, 'buffer');
    this.sources.push(source);
    return source;
  }

  createBiquadFilter() {
    const filter = new FakeFilter();
    this.filters.push(filter);
    return filter;
  }

  resume() {
    this.state = 'running';
    return Promise.resolve();
  }

  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
}

test('synth stop is safe after ending, on repeat calls, and when stop throws', () => {
  const variation = { pitch: 1, duration: 1, gain: 1 };
  const toneLayer = { wave: 'sine', from: 440, to: 440, duration: 0.1, gain: 0.1, delay: 0, attack: 0.01 };

  {
    const context = new FakeAudioContext();
    const synth = createSynth(context);
    let ended = 0;
    const stop = synth.play([toneLayer], variation, new FakeNode(), () => { ended += 1; });
    const source = context.sources[0];
    source.onended();
    assert.equal(ended, 1);
    const stopCallsAfterEnd = source.stopCalls;
    assert.doesNotThrow(() => stop());
    assert.equal(ended, 1);
    assert.equal(source.stopCalls, stopCallsAfterEnd);
  }

  {
    const context = new FakeAudioContext();
    const synth = createSynth(context);
    let ended = 0;
    const stop = synth.play([toneLayer], variation, new FakeNode(), () => { ended += 1; });
    assert.doesNotThrow(() => { stop(); stop(); });
    assert.equal(context.sources[0].stopCalls, 2);
  }

  {
    const context = new FakeAudioContext();
    const synth = createSynth(context);
    let ended = 0;
    const stop = synth.play([toneLayer], variation, new FakeNode(), () => { ended += 1; });
    context.failStops = true;
    assert.doesNotThrow(() => stop());
  }

  {
    const context = new FakeAudioContext();
    const synth = createSynth(context);
    let ended = 0;
    const stop = synth.loop([{ wave: 'sine', frequency: 220, gain: 0.2 }], new FakeNode(), () => { ended += 1; });
    assert.doesNotThrow(() => { stop(0); stop(0); });
    assert.equal(ended, 1);
  }
});

test('audioPlayer tolerates synchronous synth onEnd without a stale voice', async t => {
  const priorAudioContext = globalThis.AudioContext;
  const priorPannerNode = globalThis.PannerNode;
  const panners = [];
  let createdContext;

  class TestAudioContext extends FakeAudioContext {
    constructor() {
      super();
      createdContext = this;
    }
  }

  class FakePannerNode extends FakeNode {
    constructor(context, options) {
      super();
      this.context = context;
      this.options = options;
      this.positionX = new FakeParam();
      this.positionY = new FakeParam();
      this.positionZ = new FakeParam();
      panners.push(this);
    }
  }

  globalThis.AudioContext = TestAudioContext;
  globalThis.PannerNode = FakePannerNode;
  const audio = createAudio(createEventBus(), () => null, {
    getSettings: () => ({ volume: 1, effectsVolume: 1, ambienceVolume: 1 }),
  });
  t.after(async () => {
    await audio.dispose();
    if (priorAudioContext === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = priorAudioContext;
    if (priorPannerNode === undefined) delete globalThis.PannerNode;
    else globalThis.PannerNode = priorPannerNode;
  });

  assert.equal(await audio.unlock(), true);
  createdContext.endSynchronously = true;

  let played = false;
  assert.doesNotThrow(() => {
    played = audio.play('dry-fire', { position: { x: 1, y: 2, z: 3 } });
  });
  assert.equal(played, true);
  assert.equal(panners.length, 1);
  assert.equal(panners[0].disconnected, 1);

  await audio.dispose();
  assert.equal(panners[0].disconnected, 1);
});
