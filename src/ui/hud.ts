import type { HudState } from '../types/index.ts';
import { element } from './dom.ts';

const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const degreesPerTurn = 360;
const degreesPerDirection = degreesPerTurn / directions.length;
const percent = (value: number): string => `${value * 100}%`;

export interface HudController {
  setNightVision(enabled: boolean): void;
  update(state: HudState): void;
}

function setText(node: HTMLElement, value: string): void {
  if (node.textContent !== value) node.textContent = value;
}

export function mountHud(host: HTMLElement): HudController {
  const bearing = element('strong');
  const phase = element('strong');
  const alert = element('strong');
  const extraction = element('span');
  const prompt = element('div', { className: 'tac-hud__prompt' });
  const radio = element('div', { className: 'tac-hud__panel tac-hud__radio' });
  radio.setAttribute('role', 'status');   // read out by screen readers as it changes
  const objectives = element('ul', { className: 'tac-hud__objectives' });
  const ammo = element('strong', { className: 'tac-hud__ammo' });
  const weapon = element('span');
  const noise = element('meter', { className: 'tac-hud__meter' });
  noise.setAttribute('aria-label', 'Player noise');
  const noiseReading = element('span', { className: 'tac-hud__noise-value' });
  noiseReading.setAttribute('aria-hidden', 'true');
  const markers = element('div', { className: 'tac-hud__markers' });
  markers.setAttribute('aria-hidden', 'true');
  const markerNodes = new Map<string, HTMLElement>();
  let lastObjectives: HudState['objectives'] | undefined;

  const hud = element('div', { className: 'tac-hud' },
    markers,
    radio,
    element('div', { className: 'tac-hud__panel tac-hud__heading' },
      element('span', { className: 'tac-hud__label', text: 'Heading' }), bearing,
    ),
    element('section', { className: 'tac-hud__panel tac-hud__mission' },
      element('div', { className: 'tac-hud__phase' },
        element('span', { className: 'tac-hud__label', text: 'Phase' }), phase,
      ),
      element('div', { className: 'tac-hud__phase' },
        element('span', { className: 'tac-hud__label', text: 'Alert' }), alert,
      ),
      objectives,
      extraction,
    ),
    element('div', { className: 'tac-hud__panel tac-hud__noise' },
      element('div', {},
        element('span', { className: 'tac-hud__label', text: 'Noise' }), noiseReading,
      ),
      noise,
    ),
    element('div', { className: 'tac-hud__panel tac-hud__weapon' },
      element('span', { className: 'tac-hud__label', text: 'Ammo' }), ammo,
      weapon,
    ),
    prompt,
  );
  host.append(hud);

  function updateMarkers(tagMarkers: HudState['tagMarkers']): void {
    const visible = new Set<string>();
    for (const { entity, level, x, y } of tagMarkers) {
      visible.add(entity);
      let node = markerNodes.get(entity);
      if (!node) {
        node = element('span', { className: 'tac-hud__marker' });
        markerNodes.set(entity, node);
        markers.append(node);
      }
      node.dataset.level = level;
      node.style.left = percent(x);
      node.style.top = percent(y);
    }
    for (const [entity, node] of markerNodes) {
      if (visible.has(entity)) continue;
      node.remove();
      markerNodes.delete(entity);
    }
  }

  return {
    setNightVision(enabled: boolean): void {
      hud.toggleAttribute('data-night-vision', enabled);
    },
    update(state: HudState): void {
      const normalized = ((state.compassBearing % degreesPerTurn) + degreesPerTurn) % degreesPerTurn;
      const degrees = Math.round(normalized) % degreesPerTurn;
      const direction = directions[Math.round(degrees / degreesPerDirection) % directions.length];
      setText(bearing, `${direction} ${String(degrees).padStart(3, '0')}°`);
      setText(phase, state.phase === 'op' ? 'Operation' : state.phase);
      setText(alert, state.alertLevel ?? 'unaware');
      alert.dataset.level = state.alertLevel ?? 'unaware';
      setText(extraction, state.extraction ?? '');
      setText(prompt, state.prompt ?? '');
      setText(radio, state.radioLine ? 'Handler: ' + state.radioLine : '');
      setText(ammo, state.reloading ? 'Reloading' : `${state.ammo} / ${state.magazine}`);
      setText(weapon, state.weapon ?? '');
      noise.value = state.noiseLevel;
      setText(noiseReading, `${Math.round(state.noiseLevel * 100)}%`);

      const previousObjectives = lastObjectives;
      const objectivesChanged = !previousObjectives
        || previousObjectives.length !== state.objectives.length
        || state.objectives.some((objective, index) => {
          const previous = previousObjectives?.[index];
          return !previous || previous.id !== objective.id
            || previous.label !== objective.label || previous.state !== objective.state;
        });
      if (objectivesChanged) {
        objectives.replaceChildren(...state.objectives.map(({ label, state: status }) =>
          element('li', { className: 'tac-hud__objective' },
            element('span', { text: label }),
            element('span', { className: `tac-hud__status tac-hud__status--${status}`, text: status }),
          ),
        ));
        lastObjectives = state.objectives.map(({ id, label, state: status }) => ({ id, label, state: status }));
      }

      updateMarkers(state.tagMarkers);
    },
  };
}
