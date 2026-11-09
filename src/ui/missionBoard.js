import { deploymentBlock } from '../config/maps/index.js';
import { button, details, element, screen } from './dom.js';

export function createMissionBoard(offers, missions, state, onSelect) {
  const profile = details([
    ['Available credits', state.currency],
    ['Clearance', 'Tier ' + state.tierUnlocked],
    ['Completed operations', state.completedOps.length],
    ['Government trust', state.factionTrust.government],
    ['Corporate trust', state.factionTrust.corporate],
    ['Underworld trust', state.factionTrust.underworld],
  ]);

  const cards = offers.map(offer => {
    const mission = missions[offer.missionId];
    const unavailable = deploymentBlock(mission);
    const record = state.completedOps.find(op => op.missionId === mission.id);
    const status = record ? (record.cleanClear ? 'Clean clear' : 'Completed') : 'New operation';
    const rows = [
      ['Client', offer.client + ' · ' + offer.faction],
      ['Base pay', offer.pay.base],
      ['Terms', offer.terms.summary],
      ['Intel quality', offer.intelQuality],
    ];
    if (offer.pay.deposit) rows.push(['Deposit', offer.pay.deposit + ' credits · retained on failure']);
    if (offer.terms.payoutRisk) rows.push(['Payout risk', 'Client may reduce payment or withhold the clean bonus.']);

    return element('li', { className: 'panel mission-card' },
      element('p', { className: 'kicker', text: offer.id }),
      element('h2', { text: mission.name }),
      element('p', { className: 'muted', text: ['Tier ' + mission.difficulty, mission.timeOfDay, mission.environment].join(' · ') }),
      element('p', { className: 'mission-status', text: status }),
      details(rows),
      unavailable ? element('p', { className: 'muted', text: unavailable }) : '',
      button('Open briefing', () => onSelect(offer)),
    );
  });

  return screen('Operations command', 'Mission board', 'Select a contract to review its briefing.',
    profile,
    element('ul', { className: 'mission-list' }, ...cards),
  );
}
