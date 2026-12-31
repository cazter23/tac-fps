import { nightingale } from '../config/maps/nightingale.ts';
import { derivePlan } from './derive.ts';
import { planColors, renderPlanSvg } from './renderPlanSvg.ts';
import { validateMap } from './validateMap.ts';

import { loadMission } from '../mission/loadMission.ts';
import type { PlanShape } from '../types/index.ts';

const mission = loadMission('nightingale');
const selector = document.querySelector('#floor') as HTMLSelectElement;
const view = document.querySelector('#plan') as HTMLDivElement;
const legend = document.querySelector('#legend') as HTMLUListElement;
const validation = document.querySelector('#validation') as HTMLParagraphElement;

for (const { floor } of nightingale.floors) {
  selector.add(new Option(floor === 0 ? 'Ground · 0' : `Basement · ${floor}`, String(floor)));
}

const entries: Array<[PlanShape['type'], string]> = [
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

function showFloor(): void {
  const floor = Number(selector.value);
  view.innerHTML = renderPlanSvg(derivePlan(nightingale, floor, mission), `Nightingale floor ${floor}`);
}

if (!errors.length) {
  selector.addEventListener('change', showFloor);
  showFloor();
}
