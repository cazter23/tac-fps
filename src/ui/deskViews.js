import { desk } from '../config/hub.js';
import { intelPackages } from '../config/intel.js';
import { factionTrust } from '../config/progression.js';
import { codenameFor } from '../progression/codename.js';
import { button, details, element, screen } from './dom.js';
import { patrolDetails } from './intelDetails.js';

const missionName = (missions, id) => missions[id]?.name ?? id;
const recentFirst = rows => rows.slice().reverse();
const back = onBack => button('Back to desk', onBack, 'button secondary');

function list(rows, empty) {
  return rows.length ? element('ul', { className: 'desk-file-list' }, ...rows)
    : element('p', { className: 'muted', text: empty });
}

function panel(title, ...children) {
  return element('section', { className: 'panel desk-file' }, element('h2', { text: title }), ...children);
}

export function factionMap(state, missions, onBack) {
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
      packet.kind === 'patrols' ? patrolDetails(packet[field], 'Reported patrols')
        : element('p', { text: packet[field] ?? 'Undisclosed' }),
    );
  });
  return screen('Wall map', 'Faction map', 'Track client relationships and reports from the field.',
    panel('Faction standings', element('div', { className: 'faction-regions' }, ...regions)),
    panel('News ticker', list(headlines, 'No reports have come in.')),
    panel('Intel archive', list(archive, 'Purchased intel appears here.')), back(onBack),
  );
}

export function handlerPhone(state, onBack) {
  const latest = state.contractHistory.at(-1);
  const notes = [];
  if (latest?.newTier) notes.push(desk.handler.tier.replace('{tier}', latest.newTier));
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

export function careerBoard(state, missions, onBack) {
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
      ['Reputation', state.reputation ?? 0], ['Contract tier', state.tierUnlocked],
      ['Runs', state.career.runs], ['Ghost clears', state.career.ghostClears],
    ]),
    panel('Mission history', list(history, 'Newly settled contracts appear here.')), back(onBack),
  );
}

export function finances(state, missions, onBack) {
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
