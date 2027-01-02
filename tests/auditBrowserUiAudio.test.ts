import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudio } from '../src/audio/audioPlayer.ts';
import { createSynth } from '../src/audio/synth.ts';
import { settingsConfig } from '../src/config/settings.ts';
import { createEventBus } from '../src/game/events.ts';
import type { HudObjective, HudState, ToneLayer } from '../src/types/index.ts';
import { mountHud } from '../src/ui/hud.ts';
import { stubGlobal } from './helpers/typing.ts';

type MockChild = MockElement | string;

class MockElement {
  tagName: string;
  children: MockChild[];
  textContent: string;
  className: string;
  dataset: Record<string, string>;
  style: Record<string, string>;
  attributes: Map<string, string>;
  replaceCount: number;
  value = 0;

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.textContent = '';
    this.className = '';
    this.dataset = {};
    this.style = {};
    this.attributes = new Map();
    this.replaceCount = 0;
  }

  append(...children: MockChild[]): void {
    this.children.push(...children);
  }

  replaceChildren(...children: MockChild[]): void {
    this.children = [...children];
    this.replaceCount += 1;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
  }

  toggleAttribute(name: string, force?: boolean): void {
    if (force) this.attributes.set(name, '');
    else this.attributes.delete(name);
  }

  addEventListener(): void {}
  remove(): void {}
}

function findElement(root: MockElement, predicate: (node: MockElement) => boolean): MockElement | undefined {
  if (predicate(root)) return root;
  for (const child of root.children) {
    if (child instanceof MockElement) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
  }
  return undefined;
}

const hudState = (overrides: Partial<HudState> = {}): HudState => ({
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
  stubGlobal(t, 'document', { createElement: (tag: string) => new MockElement(tag) });

  const host = new MockElement('div');
  const hud = mountHud(host as unknown as HTMLElement);
  const root = host.children[0];
  assert.ok(root instanceof MockElement);
  const heading = findElement(root, node => node.className.includes('tac-hud__heading'));
  assert.ok(heading);
  const bearing = heading.children.find(
    (node): node is MockElement => node instanceof MockElement && node.tagName === 'STRONG',
  );
  assert.ok(bearing);
  const objectives = findElement(root, node => node.className.includes('tac-hud__objectives'));
  assert.ok(objectives);

  for (const compassBearing of [-1, -45, -360, -725, 359.6]) {
    hud.update(hudState({ compassBearing }));
    const text: string = bearing.textContent;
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

  const initialObjectives: HudObjective[] = [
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
  const firstObj = objectives.children[0];
  assert.ok(firstObj instanceof MockElement);
  const firstStatus = firstObj.children[1];
  assert.ok(firstStatus instanceof MockElement);
  assert.equal(firstStatus.textContent, 'failed');
  assert.match(firstStatus.className, /--failed/);

  hud.update(hudState({
    objectives: [
      { id: 'a', label: 'Alpha', state: 'failed' },
      { id: 'b', label: 'Gamma', state: 'complete' },
    ],
  }));
  assert.equal(objectives.replaceCount, firstRender + 2);
  const secondObj = objectives.children[1];
  assert.ok(secondObj instanceof MockElement);
  const secondLabel = secondObj.children[0];
  assert.ok(secondLabel instanceof MockElement);
  assert.equal(secondLabel.textContent, 'Gamma');
});

class FakeParam {
  value: number;
  maxValue: number;

  constructor(value = 0) {
    this.value = value;
    this.maxValue = 1;
  }

  setValueAtTime(value: number): this {
    this.value = value;
    return this;
  }

  linearRampToValueAtTime(value: number): this {
    this.value = value;
    return this;
  }

  exponentialRampToValueAtTime(value: number): this {
    this.value = value;
    return this;
  }

  setTargetAtTime(value: number): this {
    this.value = value;
    return this;
  }
}

class FakeNode {
  disconnected: number;

  constructor() {
    this.disconnected = 0;
  }

  connect<T>(target: T): T {
    return target;
  }

  disconnect(): void {
    this.disconnected += 1;
  }
}

class FakeGain extends FakeNode {
  gain: FakeParam;

  constructor() {
    super();
    this.gain = new FakeParam(0);
  }
}

class FakeFilter extends FakeNode {
  type: string;
  frequency: FakeParam;
  Q: FakeParam;

  constructor() {
    super();
    this.type = 'lowpass';
    this.frequency = new FakeParam();
    this.Q = new FakeParam();
  }
}

class FakeSource extends FakeNode {
  context: FakeAudioContext;
  kind: string;
  onended: (() => void) | null;
  started: boolean;
  stopCalls: number;
  lastStopTime: number | undefined;
  frequency: FakeParam;
  type: string;
  buffer: { duration: number; getChannelData: () => Float32Array } | null;
  loop: boolean;

  constructor(context: FakeAudioContext, kind: string) {
    super();
    this.context = context;
    this.kind = kind;
    this.onended = null;
    this.started = false;
    this.stopCalls = 0;
    this.lastStopTime = undefined;
    this.frequency = new FakeParam();
    this.type = '';
    this.buffer = null;
    this.loop = false;
  }

  start(): void {
    this.started = true;
  }

  stop(time?: number): void {
    this.stopCalls += 1;
    this.lastStopTime = time;
    if (this.context.failStops) throw new Error('InvalidStateError');
    if (this.context.endSynchronously) this.onended?.();
  }
}

class FakeAudioContext {
  currentTime: number;
  sampleRate: number;
  state: string;
  destination: FakeNode;
  listener: { setPosition(): void; setOrientation(): void };
  sources: FakeSource[];
  gains: FakeGain[];
  filters: FakeFilter[];
  failStops: boolean;
  endSynchronously: boolean;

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

  createBuffer(_channels: number, length: number, sampleRate: number): { duration: number; getChannelData: () => Float32Array } {
    const data = new Float32Array(length);
    return { duration: length / sampleRate, getChannelData: () => data };
  }

  createGain(): FakeGain {
    const node = new FakeGain();
    this.gains.push(node);
    return node;
  }

  createOscillator(): FakeSource {
    const source = new FakeSource(this, 'oscillator');
    this.sources.push(source);
    return source;
  }

  createBufferSource(): FakeSource {
    const source = new FakeSource(this, 'buffer');
    this.sources.push(source);
    return source;
  }

  createBiquadFilter(): FakeFilter {
    const filter = new FakeFilter();
    this.filters.push(filter);
    return filter;
  }

  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.state = 'closed';
    return Promise.resolve();
  }
}

test('synth stop is safe after ending, on repeat calls, and when stop throws', () => {
  const variation = { pitch: 1, duration: 1, gain: 1 };
  const toneLayer: ToneLayer = { wave: 'sine', from: 440, to: 440, duration: 0.1, gain: 0.1, delay: 0, attack: 0.01 };

  {
    const context = new FakeAudioContext();
    const synth = createSynth(context as unknown as BaseAudioContext);
    let ended = 0;
    const stop = synth.play([toneLayer], variation, new FakeNode() as unknown as AudioNode, () => { ended += 1; });
    const source = context.sources[0];
    assert.ok(source.onended);
    source.onended();
    assert.equal(ended, 1);
    const stopCallsAfterEnd = source.stopCalls;
    assert.doesNotThrow(() => stop());
    assert.equal(ended, 1);
    assert.equal(source.stopCalls, stopCallsAfterEnd);
  }

  {
    const context = new FakeAudioContext();
    const synth = createSynth(context as unknown as BaseAudioContext);
    const stop = synth.play([toneLayer], variation, new FakeNode() as unknown as AudioNode, () => {});
    assert.doesNotThrow(() => { stop(); stop(); });
    assert.equal(context.sources[0].stopCalls, 2);
  }

  {
    const context = new FakeAudioContext();
    const synth = createSynth(context as unknown as BaseAudioContext);
    const stop = synth.play([toneLayer], variation, new FakeNode() as unknown as AudioNode, () => {});
    context.failStops = true;
    assert.doesNotThrow(() => stop());
  }

  {
    const context = new FakeAudioContext();
    const synth = createSynth(context as unknown as BaseAudioContext);
    let ended = 0;
    const stop = synth.loop([{ wave: 'sine', frequency: 220, gain: 0.2 }], new FakeNode() as unknown as AudioNode, () => { ended += 1; });
    assert.doesNotThrow(() => { stop(0); stop(0); });
    assert.equal(ended, 1);
  }
});

test('audioPlayer tolerates synchronous synth onEnd without a stale voice', async t => {
  const panners: FakePannerNode[] = [];
  let createdContext: TestAudioContext | undefined;

  class TestAudioContext extends FakeAudioContext {
    constructor() {
      super();
      createdContext = this;
    }
  }

  class FakePannerNode extends FakeNode {
    context: FakeAudioContext;
    options: unknown;
    positionX: FakeParam;
    positionY: FakeParam;
    positionZ: FakeParam;

    constructor(context: FakeAudioContext, options: unknown) {
      super();
      this.context = context;
      this.options = options;
      this.positionX = new FakeParam();
      this.positionY = new FakeParam();
      this.positionZ = new FakeParam();
      panners.push(this);
    }
  }

  stubGlobal(t, 'AudioContext', TestAudioContext);
  stubGlobal(t, 'PannerNode', FakePannerNode);
  const audio = createAudio(createEventBus(), () => null, {
    getSettings: () => ({ ...settingsConfig.defaults, volume: 1, effectsVolume: 1, ambienceVolume: 1 }),
  });
  try {
    assert.equal(await audio.unlock(), true);
    assert.ok(createdContext);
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
  } finally {
    await audio.dispose();
  }
});
