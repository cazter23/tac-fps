import { desk } from '../config/hub.ts';
import { intelPackages } from '../config/intel.ts';
import { factionTrust } from '../config/progression.ts';
import { codenameFor } from '../progression/codename.ts';
import type { MissionData, PatrolSchedule, ProgressionState } from '../types/index.ts';
import type { Child } from './dom.ts';
import { button, details, element, screen } from './dom.ts';
import { patrolDetails } from './intelDetails.ts';

const missionName = (missions: Record<string, MissionData>, id: string): string => missions[id]?.name ?? id;
const recentFirst = <T,>(rows: T[]): T[] => rows.slice().reverse();
const back = (onBack: () => void): HTMLButtonElement => button('Back to desk', onBack, 'button secondary');

function list(rows: HTMLElement[], empty?: string): HTMLElement {
  return rows.length ? element('ul', { className: 'desk-file-list' }, ...rows)
    : element('p', { className: 'muted', text: empty });
}

function panel(title: string, ...children: Child[]): HTMLElement {
  return element('section', { className: 'panel desk-file' }, element('h2', { text: title }), ...children);
}

export function factionMap(state: ProgressionState, missions: Record<string, MissionData>, onBack: () => void): HTMLElement {
  const regions = factionTrust.factions.map(id => {
    const value = state.factionTrust[id];
    const label = desk.factions[id];
    const status = value >= factionTrust.high ? 'High trust' : value >= factionTrust.decent ? 'Established' : 'Limited';
    const region = element('div', { className: 'faction-region' },
      element('strong', { text: label }), element('span', { text: status }),
    );
    region.style.setProperty('--standing', (value - factionTrust.min) / (factionTrust.max - factionTrust.min) * 100 + '%');
    region.dataset.faction = id;
    return region;
  });
  const headlines = recentFirst(state.contractHistory).slice(0, desk.headlineCount).map(row => element('li', {
    text: desk.headlines[row.outcome].replace('{mission}', missionName(missions, row.missionId)),
  }));
  const archive = recentFirst(state.intelArchive).map(packet => {
    const { label, field } = intelPackages[packet.kind];
    return element('li', {},
      element('strong', { text: label }),
      element('p', { className: 'muted', text: desk.factions[packet.faction] + ' / ' + packet.contractId }),
      packet.kind === 'patrols' ? patrolDetails(packet[field] as PatrolSchedule[] | undefined, 'Reported patrols')
        : element('p', { text: (packet[field] ?? 'Undisclosed') as string | number }),
    );
  });
  return screen('Wall map', 'Faction map', 'Track client relationships and reports from the field.',
    panel('Faction standings', element('div', { className: 'faction-regions' }, ...regions)),
    panel('News ticker', list(headlines, 'No reports have come in.')),
    panel('Intel archive', list(archive, 'Purchased intel appears here.')), back(onBack),
  );
}

export function handlerPhone(state: ProgressionState, onBack: () => void): HTMLElement {
  const latest = state.contractHistory.at(-1);
  const notes: string[] = [];
  if (latest?.newTier) notes.push(desk.handler.tier.replace('{tier}', latest.newTier as unknown as string));
  if (latest) notes.push(desk.handler[latest.outcome]);
  const strongest = factionTrust.factions.reduce((best, id) =>
    state.factionTrust[id] > state.factionTrust[best] ? id : best,
  );
  if (state.factionTrust[strongest] >= factionTrust.high) {
    notes.push(desk.handler.trust.replace('{faction}', desk.factions[strongest]));
  }
  if (!notes.length) notes.push(desk.handler.welcome);
  return screen('Phone', 'Handler notes', 'Incoming messages.',
    panel('Inbox', list(notes.slice(0, desk.noteCount).map(text => element('li', { text })))), back(onBack),
  );
}

export function careerBoard(state: ProgressionState, missions: Record<string, MissionData>, onBack: () => void): HTMLElement {
  const history = recentFirst(state.contractHistory).map(row =>
    element('li', { className: 'desk-record' },
      element('strong', { text: missionName(missions, row.missionId) }),
      element('p', { text: row.client }),
      element('p', { className: 'muted', text: desk.outcomes[row.outcome] + ' / ' + desk.runStyles[row.style] }),
    ),
  );
  return screen('Corkboard', 'Career', 'The outfit’s record between contracts.',
    details([
      ['Codename', codenameFor(state.career) ?? 'Unassigned'],
      ['Reputation', state.reputation], ['Contract tier', state.tierUnlocked],
      ['Runs', state.career.runs], ['Ghost clears', state.career.ghostClears],
    ]),
    panel('Mission history', list(history, 'Newly settled contracts appear here.')), back(onBack),
  );
}

export function finances(state: ProgressionState, missions: Record<string, MissionData>, onBack: () => void): HTMLElement {
  const invoices = recentFirst(state.contractHistory).slice(0, desk.invoiceCount).map(row =>
    element('li', { className: 'desk-record' },
      element('strong', { text: missionName(missions, row.missionId) }),
      element('p', { className: 'muted', text: row.client + ' / ' + desk.outcomes[row.outcome] }),
      details([
        ['Deposit', row.invoice.deposit], ['Balance due', row.invoice.balanceDue],
        ['Payout', row.invoice.total], ['Intel cost', row.invoice.intelCost], ['Net', row.invoice.net],
      ]),
    ),
  );
  return screen('Safe', 'Finances', 'Review the outfit’s available funds and recent settlements.',
    details([['Available credits', state.currency]]),
    panel('Recent invoices', list(invoices, 'New contract invoices appear here.')), back(onBack),
  );
}
