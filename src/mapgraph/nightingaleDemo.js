import { nightingale } from '../config/nightingale.js';
import { derivePlan } from './derive.js';
import { planColors, renderPlanSvg } from './renderPlanSvg.js';
import { validateMap } from './validateMap.js';

import { loadMission } from '../mission/loadMission.js';

const mission = loadMission('nightingale');
const selector = document.querySelector('#floor');
const view = document.querySelector('#plan');
const legend = document.querySelector('#legend');
const validation = document.querySelector('#validation');

for (const { floor } of nightingale.floors) {
  selector.add(new Option(floor === 0 ? 'Ground · 0' : `Basement · ${floor}`, floor));
}

const entries = [
  ['wall', 'Wall'], ['door', 'Door'], ['opening', 'Opening'], ['window', 'Window'],
  ['stairs-up', 'Stairs'], ['cover', 'Cover'], ['insertion', 'Insertion'], ['extraction', 'Extraction'],
];
for (const [type, label] of entries) {
  const item = document.createElement('li');
  item.textContent = label;
  item.style.setProperty('--swatch', planColors[type]);
  legend.append(item);
}

const { errors, warnings } = validateMap(nightingale);
validation.textContent = [...errors, ...warnings].join(' · ') || 'Validation passed';

function showFloor() {
  const floor = Number(selector.value);
  view.innerHTML = renderPlanSvg(derivePlan(nightingale, floor, mission), `Nightingale floor ${floor}`);
}

if (!errors.length) {
  selector.addEventListener('change', showFloor);
  showFloor();
}
