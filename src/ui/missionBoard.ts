import { deploymentBlock } from '../config/maps/index.ts';
import type { ContractOffer, MissionData, ProgressionState } from '../types/index.ts';
import { button, details, element, screen } from './dom.ts';

export function createMissionBoard(
  offers: ContractOffer[],
  missions: Record<string, MissionData>,
  state: ProgressionState,
  onSelect: (offer: ContractOffer) => void,
  onBack?: (() => void) | null,
): HTMLElement {
  const profile = details([
    ['Available credits', state.currency],
    ['Clearance', 'Tier ' + state.tierUnlocked],
    ['Completed operations', state.completedOps.length],
    ['Reputation', state.reputation],
  ]);

  const cards = offers.flatMap(offer => {
    const mission = missions[offer.missionId];
    if (!mission) return [];
    const unavailable = deploymentBlock(mission);
    const record = state.completedOps.find(op => op.missionId === mission.id);
    const status = record ? (record.cleanClear ? 'Clean clear' : 'Completed') : 'New operation';
    const rows: [string, string | number][] = [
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
    onBack ? button('Back to desk', onBack, 'button secondary') : '',
  );
}
