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

function intelSection({ quote, briefing, currency, onBuy }) {
  const section = element('div', {}, element('h2', { text: 'Field intelligence' }));
  if (briefing) {
    const rows = [
      ['Intel package', briefing.price ? 'Purchased · ' + briefing.price + ' credits' : 'Included'],
      ['Estimated hostiles', briefing.estimatedEnemies],
      ['Floor plan', briefing.floorPlanId],
      ['Target location', briefing.targetLocation],
    ].filter(([, value]) => value !== undefined);
    section.append(details(rows));
    if (briefing.patrolSchedules?.length) {
      const schedules = briefing.patrolSchedules.map(patrol => {
        const route = patrol.patrolRoute.map(point =>
          '(' + point.x + ', ' + point.z + ')' + (point.wait ? ' · wait ' + point.wait + 's' : ''),
        ).join(' → ');
        const checkIn = patrol.checkIn ? ' · check-in every ' + patrol.checkIn.intervalSeconds + 's' : '';
        return element('li', { text: patrol.guardId + ' · ' + route + checkIn });
      });
      section.append(element('details', {},
        element('summary', { text: 'Patrol schedules' }),
        element('ul', {}, ...schedules),
      ));
    }
    return section;
  }

  const status = element('p', { className: 'muted', text: 'Available credits · ' + currency });
  status.setAttribute('role', 'status');
  const buy = currency < quote.price ? null : () => {
    try {
      if (!onBuy()) status.textContent = 'Intel could not be purchased.';
    } catch {
      status.textContent = 'Could not save the purchase. Try again.';
    }
  };
  section.append(status, button('Buy intel · ' + quote.price + ' credits', buy));
  return section;
}

export function createBriefingScreen(mission, options) {
  const { contract, briefing, onBack, onContinue } = options;
  const objectives = element('ul', { className: 'objective-list' }, ...mission.objectives.map(objective =>
    element('li', {},
      element('div', {},
        element('strong', {
          text: ({
            'tag-placed': 'identify', 'entity-captured': 'capture',
          }[objective.completeOn.event] ?? objective.type) + ' · ' + objective.target,
        }),
        element('p', { className: 'muted', text: objective.optional ? 'Optional objective' : 'Required objective' }),
      ),
      element('span', { className: 'status', text: objective.state }),
    ),
  ));

  return screen('Mission briefing / ' + contract.client, mission.name, mission.briefingText ?? mission.intel.notes,
    element('div', { className: 'briefing-layout' },
      schematic(mission),
      element('section', { className: 'panel' },
        details([
          ['Difficulty', 'Tier ' + mission.difficulty],
          ['Light conditions', mission.timeOfDay],
          ['Intel quality', contract.intelQuality],
        ]),
        intelSection(options),
        element('h2', { text: 'Objectives' }),
        objectives,
      ),
    ),
    actions(button('Mission board', () => onBack(), 'button secondary'),
      button(briefing ? 'Configure loadout' : 'Skip intel and configure loadout', onContinue)),
  );
}
