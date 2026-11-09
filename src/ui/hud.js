import { element } from './dom.js';
import './hud.css';

const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const degreesPerTurn = 360;
const degreesPerDirection = degreesPerTurn / directions.length;
const percent = value => `${value * 100}%`;

function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

export function mountHud(host) {
  const bearing = element('strong');
  const phase = element('strong');
  const objectives = element('ul', { className: 'tac-hud__objectives' });
  const ammo = element('strong', { className: 'tac-hud__ammo' });
  const noise = element('meter', { className: 'tac-hud__meter' });
  noise.setAttribute('aria-label', 'Player noise');
  const noiseReading = element('span', { className: 'tac-hud__noise-value' });
  noiseReading.setAttribute('aria-hidden', 'true');
  const markers = element('div', { className: 'tac-hud__markers' });
  markers.setAttribute('aria-hidden', 'true');
  const markerNodes = new Map();
  let lastObjectives;

  const hud = element('div', { className: 'tac-hud' },
    markers,
    element('div', { className: 'tac-hud__panel tac-hud__heading' },
      element('span', { className: 'tac-hud__label', text: 'Heading' }), bearing,
    ),
    element('section', { className: 'tac-hud__panel tac-hud__mission' },
      element('div', { className: 'tac-hud__phase' },
        element('span', { className: 'tac-hud__label', text: 'Phase' }), phase,
      ),
      objectives,
    ),
    element('div', { className: 'tac-hud__panel tac-hud__noise' },
      element('div', {},
        element('span', { className: 'tac-hud__label', text: 'Noise' }), noiseReading,
      ),
      noise,
    ),
    element('div', { className: 'tac-hud__panel tac-hud__weapon' },
      element('span', { className: 'tac-hud__label', text: 'Ammo' }), ammo,
    ),
  );
  host.append(hud);

  function updateMarkers(tagMarkers) {
    const visible = new Set();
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
    setNightVision(enabled) {
      hud.toggleAttribute('data-night-vision', enabled);
    },
    update(state) {
      const degrees = Math.round(state.compassBearing) % degreesPerTurn;
      const direction = directions[Math.round(degrees / degreesPerDirection) % directions.length];
      setText(bearing, `${direction} ${String(degrees).padStart(3, '0')}°`);
      setText(phase, state.phase === 'op' ? 'Operation' : state.phase);
      setText(ammo, `${state.ammo} / ${state.magazine}`);
      noise.value = state.noiseLevel;
      setText(noiseReading, `${Math.round(state.noiseLevel * 100)}%`);

      const objectiveKey = JSON.stringify(state.objectives);
      if (objectiveKey !== lastObjectives) {
        objectives.replaceChildren(...state.objectives.map(({ label, state: status }) =>
          element('li', { className: 'tac-hud__objective' },
            element('span', { text: label }),
            element('span', { className: `tac-hud__status tac-hud__status--${status}`, text: status }),
          ),
        ));
        lastObjectives = objectiveKey;
      }

      updateMarkers(state.tagMarkers);
    },
  };
}
