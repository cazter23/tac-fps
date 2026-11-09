import { hudPreview } from '../config/uiPreview.js';
import { weapons } from '../config/weapons.js';
import { mountHud } from './hud.js';

export function mountHudPreview() {
  const hud = mountHud(document.querySelector('#hud-stage'));
  const pause = document.querySelector('#hud-pause');
  const next = document.querySelector('#hud-next');
  const nightVision = document.querySelector('#hud-night-vision');
  const objectives = [
    { id: 'identify-commander', label: 'Identify the commander' },
    { id: 'hvt-target', label: 'Neutralize the commander' },
  ];

  let index = 0;
  let timer;

  function render() {
    const { objectiveStates, ...frame } = hudPreview.frames[index];
    hud.update({
      ...frame,
      magazine: weapons['rifle-basic'].magazine,
      objectives: objectives.map((objective, i) => ({ ...objective, state: objectiveStates[i] })),
    });
  }

  function advance() {
    index = (index + 1) % hudPreview.frames.length;
    render();
  }

  function setPlaying(playing) {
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
