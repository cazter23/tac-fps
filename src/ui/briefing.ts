import { intelPackages } from '../config/intel.ts';
import { maps } from '../config/maps/index.ts';
import type { ContractOffer, InsertionExposure, IntelPackage, MissionData, PatrolSchedule, Vec3 } from '../types/index.ts';
import { missionPlan } from '../mapgraph/missionPlan.js';
import { actions, button, details, element, screen } from './dom.ts';
import { patrolDetails } from './intelDetails.ts';

interface SchematicSite {
  label: string;
  name: string;
  position: Vec3;
  exposure?: InsertionExposure;
}

interface IntelSectionOptions {
  quotes: IntelPackage[];
  briefing: IntelPackage[];
  currency: number;
  onBuy: (quote: IntelPackage) => boolean;
}

interface BriefingScreenOptions extends IntelSectionOptions {
  contract: ContractOffer;
  unavailable: string | null;
  onBack: () => void;
  onContinue: (() => void) | null;
}

function schematic(mission: MissionData): HTMLElement {
  const sites: SchematicSite[] = [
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
  // A room-graph map has a real plan, one floor at a time. (Intel overlays come later.)
  const plan = missionPlan(mission, maps);
  if (plan) {
    const view = element('div', { className: 'plan' });
    const selector = element('select');
    for (const { floor, label } of plan.floors) {
      const option = element('option', { text: label });
      option.value = String(floor);
      selector.append(option);
    }
    const show = () => { view.innerHTML = plan.svg(Number(selector.value)); };
    selector.addEventListener('change', show);
    show();
    return element('figure', { className: 'panel schematic' },
      element('figcaption', { className: 'kicker', text: `${mission.mapId} / Floor plan` }),
      element('label', { className: 'plan-floor' }, 'Floor', selector),
      element('div', { className: 'map-frame plan-frame' }, view),
      element('p', { className: 'muted plan-key', text: 'Green dot: insertion · Red square: extraction · Violet: stairs · Amber: door · Blue: window' }),
      legend,
    );
  }
  return element('figure', { className: 'panel schematic' },
    element('figcaption', { className: 'kicker', text: `${mission.mapId} / Entry and extraction schematic` }),
    element('div', { className: 'map-frame' }, plot),
    legend,
  );
}

function intelSection({ quotes, briefing, currency, onBuy }: IntelSectionOptions): HTMLElement {
  const status = element('p', { className: 'muted', text: 'Available credits · ' + currency });
  status.setAttribute('role', 'status');
  const rows = quotes.map(quote => {
    const { label, field } = intelPackages[quote.kind];
    const packet = briefing.find(entry => entry.kind === quote.kind);
    if (packet) {
      const access = packet.price ? 'Purchased · ' + packet.price + ' credits' : 'Included';
      const disclosure = quote.kind === 'patrols'
        ? patrolDetails(packet[field] as PatrolSchedule[] | undefined, 'Reported patrols')
        : details([[quote.kind === 'guards' ? 'Estimated hostiles' : label, (packet[field] ?? 'Undisclosed') as string | number]]);
      return element('li', { className: 'intel-package' },
        element('strong', { text: label }), element('p', { className: 'muted', text: access }), disclosure,
      );
    }

    const buy = currency < quote.price ? null : () => {
      try {
        if (!onBuy(quote)) status.textContent = 'Intel could not be purchased.';
      } catch {
        status.textContent = 'Could not save the purchase. Try again.';
      }
    };
    return element('li', { className: 'intel-package' }, button('Buy ' + label + ' · ' + quote.price + ' credits', buy));
  });
  return element('div', {},
    element('h2', { text: 'Field intelligence' }), status,
    element('ul', { className: 'intel-packages' }, ...rows),
  );
}

export function createBriefingScreen(mission: MissionData, options: BriefingScreenOptions): HTMLElement {
  const { contract, briefing, onBack, onContinue, unavailable } = options;
  const objectives = element('ul', { className: 'objective-list' }, ...mission.objectives.map(objective =>
    element('li', {},
      element('div', {},
        element('strong', {
          text: (({
            'tag-placed': 'identify', 'entity-captured': 'capture',
          } as Record<string, string>)[objective.completeOn.event] ?? objective.type) + ' · ' + objective.target,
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
    unavailable ? element('p', { className: 'muted', text: unavailable }) : '',
    actions(button('Mission board', () => onBack(), 'button secondary'),
      button(briefing.length ? 'Configure loadout' : 'Skip intel and configure loadout', onContinue)),
  );
}
