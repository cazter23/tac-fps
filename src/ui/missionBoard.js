import { canAccessMission } from '../progression/unlocks.js';
import { button, details, element, screen } from './dom.js';

export function createMissionBoard(missions, state, onSelect) {
  const profile = details([
    ['Available credits', state.currency],
    ['Clearance', `Tier ${state.tierUnlocked}`],
    ['Completed operations', state.completedOps.length],
  ]);

  const cards = missions.map(mission => {
    const accessible = canAccessMission(state, mission);
    const record = state.completedOps.find(op => op.missionId === mission.id);
    const status = record ? (record.cleanClear ? 'Clean clear' : 'Completed') : 'New operation';

    return element('li', { className: 'panel mission-card' },
      element('p', { className: 'kicker', text: mission.id }),
      element('h2', { text: mission.name }),
      element('p', { className: 'muted', text: `Tier ${mission.difficulty} · ${mission.timeOfDay} · ${mission.mapId}` }),
      element('p', { className: 'mission-status', text: accessible ? status : 'Clearance required' }),
      button(
        accessible ? 'Open briefing' : 'Locked',
        accessible ? () => onSelect(mission) : null,
      ),
    );
  });

  return screen('Operations command', 'Mission board', 'Select an operation to review its briefing.',
    profile,
    element('ul', { className: 'mission-list' }, ...cards),
  );
}
