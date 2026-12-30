import { ambienceBank, audioBank, audioPlayback } from '../config/audioBank.ts';
import { audioDemo } from '../config/audioDemo.ts';
import { dirFromYawPitch } from '../core/math.ts';
import { createEventBus } from '../game/events.ts';
import type { AmbientEmitter } from '../types/index.ts';
import { getSettings } from '../settings/settings.ts';
import { createAudio } from './audioPlayer.ts';

const { bounds, cuePosition, earHeight, emitters, facingLength, floor, heading, markerRadius } = audioDemo;
const pose = { x: 0, y: earHeight, z: 0, yaw: 0, pitch: 0, roll: 0, floor };
const audio = createAudio(createEventBus(), () => pose, { getSettings });
const map = document.querySelector('#map') as unknown as SVGSVGElement;
const unlockButton = document.querySelector('#unlock') as HTMLElement;
const status = document.querySelector('#audio-status') as HTMLElement;
const lastCue = document.querySelector('#last-cue') as HTMLElement;
const listenerControls = document.querySelector('#listener-controls') as HTMLElement;
const cues = document.querySelector('#cues') as HTMLElement;
const hub = document.querySelector('#hub') as HTMLInputElement;

function svg(tag: string, attributes: Record<string, string | number>, parent: Element = map as unknown as Element): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag) as SVGElement;
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value as string);
  parent.append(node);
  return node;
}

function titled(node: SVGElement, text: string): SVGElement {
  svg('title', {}, node).textContent = text;
  return node;
}

const span = bounds.max - bounds.min;
map.setAttribute('viewBox', `${bounds.min} ${bounds.min} ${span} ${span}`);
svg('line', { x1: bounds.min, x2: bounds.max, y1: 0, y2: 0, class: 'axes' });
svg('line', { x1: 0, x2: 0, y1: bounds.min, y2: bounds.max, class: 'axes' });
const emitterControls = document.querySelector('#emitters') as HTMLElement;
const mapEmitters = emitters.map(emitter => {
  const name = (ambienceBank as unknown as Record<string, { label?: string }>)[emitter.kind]!.label as string;
  const input = document.createElement('input');
  input.type = 'checkbox';
  const label = document.createElement('label');
  label.append(input, ` ${name}`);
  emitterControls.append(label);

  const position = (emitter as { position?: { x: number; z: number } }).position;
  const footprint = (emitter as { footprint?: { minX: number; minZ: number; maxX: number; maxZ: number } }).footprint;
  const marker = position
    ? titled(svg('circle', { cx: position.x, cy: position.z, r: markerRadius, class: 'point' }), name)
    : titled(svg('rect', {
      x: footprint!.minX, y: footprint!.minZ,
      width: footprint!.maxX - footprint!.minX, height: footprint!.maxZ - footprint!.minZ,
      class: `area ${emitter.kind}`,
    }), name);
  input.addEventListener('change', refreshAmbience);
  return { emitter, input, marker };
});

titled(svg('circle', { cx: cuePosition.x, cy: cuePosition.z, r: markerRadius, class: 'cue-source' }), 'One-shot source');
const listener = titled(svg('g', { class: 'listener' }), 'Listener and facing direction');
svg('circle', { r: markerRadius }, listener);
const facing = svg('line', {}, listener);

function showPose(): void {
  const forward = dirFromYawPitch(pose.yaw, pose.pitch);
  listener.setAttribute('transform', `translate(${pose.x} ${pose.z})`);
  facing.setAttribute('x2', (forward.x * facingLength) as unknown as string);
  facing.setAttribute('y2', (forward.z * facingLength) as unknown as string);
}

interface SliderLimits {
  min: number;
  max: number;
  step: number;
}

function slider(
  parent: Element,
  labelText: string,
  limits: SliderLimits,
  value: number,
  units: string,
  change: (value: number) => void,
): void {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'range';
  Object.assign(input, limits, { value });
  const readout = document.createElement('output');
  const refresh = (): void => {
    const number = input.valueAsNumber;
    readout.textContent = `${number}${units}`;
    change(number);
  };
  input.addEventListener('input', refresh);
  label.append(document.createTextNode(labelText), input, readout);
  parent.append(label);
  refresh();
}

slider(listenerControls, 'X position', bounds, pose.x, ' m', value => { pose.x = value; showPose(); });
slider(listenerControls, 'Z position', bounds, pose.z, ' m', value => { pose.z = value; showPose(); });
slider(listenerControls, 'Turn left / right', heading, 0, '°', value => {
  pose.yaw = -value * Math.PI / 180;
  showPose();
});

const { minSpeed, maxSpeed, defaultSpeed } = audioPlayback.creak;
let openingSpeed: number | undefined;
slider(document.querySelector('#creak-control') as HTMLElement, 'Door opening speed (rad/s)', {
  min: minSpeed, max: maxSpeed, step: audioDemo.openingSpeedStep,
}, defaultSpeed, '', value => { openingSpeed = value; });

async function enableAudio(): Promise<boolean> {
  status.textContent = 'Enabling audio…';
  const ready = await audio.unlock();
  status.textContent = ready ? 'Audio active' : 'Audio unavailable. Click to retry.';
  return ready;
}

unlockButton.addEventListener('click', enableAudio);

for (const [id, cue] of Object.entries(audioBank)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = (cue as { label: string }).label;
  button.addEventListener('click', async () => {
    if (!await enableAudio()) return;
    const position = id === 'dry-fire' ? undefined : cuePosition;
    if (audio.play(id, { position, openingSpeed })) lastCue.textContent = `Played ${(cue as { label: string }).label}`;
  });
  cues.append(button);
}

function refreshAmbience(event?: Event): void {
  const selected: AmbientEmitter[] = [];
  for (const { emitter, input, marker } of mapEmitters) {
    input.disabled = hub.checked;
    const active = input.checked && !hub.checked;
    marker.classList.toggle('inactive', !active);
    if (active) selected.push(emitter);
  }
  audio.setAmbience({ emitters: selected, hub: hub.checked });
  if (event && (hub.checked || selected.length)) void enableAudio();
}

hub.addEventListener('change', refreshAmbience);
refreshAmbience();

function frame(): void {
  audio.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.addEventListener('pagehide', event => {
  if (!event.persisted) void audio.dispose();
});
