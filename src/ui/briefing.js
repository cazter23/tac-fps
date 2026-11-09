import { actions, button, details, element, screen } from './dom.js';

function schematic(mission) {
  const sites = [
    ...mission.insertionPoints.map((point, index) => ({ ...point, label: String(index + 1) })),
    { ...mission.extractionPoint, label: 'X', name: 'Extraction' },
  ];
  const xs = sites.map(site => site.position.x);
  const zs = sites.map(site => site.position.z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const maxX = Math.max(...xs);
  const maxZ = Math.max(...zs);
  const extent = Math.max(maxX - minX, maxZ - minZ);
  const midpointX = (minX + maxX) / 2;
  const midpointZ = (minZ + maxZ) / 2;
  const plot = element('div', { className: 'plot' });
  plot.setAttribute('aria-hidden', 'true');

  for (const site of sites) {
    const marker = element('span', { className: 'map-marker', text: site.label });
    const x = extent ? (site.position.x - midpointX) / extent : 0;
    const z = extent ? (site.position.z - midpointZ) / extent : 0;
    marker.style.left = `${(x + 0.5) * 100}%`;
    marker.style.top = `${(z + 0.5) * 100}%`;
    plot.append(marker);
  }

  const legend = element('ul', { className: 'site-list' }, ...sites.map(site =>
    element('li', {}, element('strong', { text: site.label }),
      element('span', { text: site.exposure ? `${site.name} · ${site.exposure} exposure` : site.name }),
    ),
  ));
  return element('figure', { className: 'panel schematic' },
    element('figcaption', { className: 'kicker', text: `${mission.mapId} / Entry and extraction schematic` }),
    element('div', { className: 'map-frame' }, plot),
    legend,
  );
}

export function createBriefingScreen(mission, onBack, onContinue) {
  const objectives = element('ul', { className: 'objective-list' }, ...mission.objectives.map(objective =>
    element('li', {},
      element('div', {},
        element('strong', {
          text: `${objective.completeOn.event === 'tag-placed' ? 'identify' : objective.type} · ${objective.target}`,
        }),
        element('p', { className: 'muted', text: objective.optional ? 'Optional objective' : 'Required objective' }),
      ),
      element('span', { className: 'status', text: objective.state }),
    ),
  ));

  return screen(`Mission briefing / ${mission.id}`, mission.name, mission.intel.notes,
    element('div', { className: 'briefing-layout' },
      schematic(mission),
      element('section', { className: 'panel' },
        element('h2', { text: 'Field intelligence' }),
        details([
          ['Difficulty', `Tier ${mission.difficulty}`],
          ['Light conditions', mission.timeOfDay],
          ['Estimated hostiles', mission.intel.estimatedEnemies],
        ]),
        element('h2', { text: 'Objectives' }),
        objectives,
      ),
    ),
    actions(button('Mission board', onBack, 'button secondary'), button('Configure loadout', onContinue)),
  );
}
