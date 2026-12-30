import { hudPreview } from '../config/uiPreview.ts';
import { weapons } from '../config/weapons.ts';
import type { HudState } from '../types/index.ts';
import { mountHud } from './hud.ts';

export function mountHudPreview(): void {
  const hud = mountHud(document.querySelector<HTMLElement>('#hud-stage')!);
  const pause = document.querySelector<HTMLButtonElement>('#hud-pause')!;
  const next = document.querySelector<HTMLButtonElement>('#hud-next')!;
  const nightVision = document.querySelector<HTMLButtonElement>('#hud-night-vision')!;
  const objectives = [
    { id: 'identify-commander', label: 'Identify the commander' },
    { id: 'hvt-target', label: 'Neutralize the commander' },
  ];

  let index = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  function render(): void {
    const { objectiveStates, ...frame } = hudPreview.frames[index];
    hud.update({
      ...frame,
      magazine: weapons['rifle-basic'].magazine,
      objectives: objectives.map((objective, i) => ({ ...objective, state: objectiveStates[i] })),
    } as HudState);
  }

  function advance(): void {
    index = (index + 1) % hudPreview.frames.length;
    render();
  }

  function setPlaying(playing: boolean): void {
    clearInterval(timer);
    timer = playing ? setInterval(advance, hudPreview.stepMs) : undefined;
    pause.textContent = playing ? 'Pause' : 'Play';
  }

  nightVision.addEventListener('click', () => {
    const enabled = nightVision.getAttribute('aria-pressed') === 'false';
    hud.setNightVision(enabled);
    nightVision.setAttribute('aria-pressed', String(enabled));
  });

  pause.addEventListener('click', () => setPlaying(timer === undefined));
  next.addEventListener('click', () => {
    setPlaying(false);
    advance();
  });

  render();
  setPlaying(true);
}
