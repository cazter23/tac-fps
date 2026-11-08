import { actions, button, details, element, screen } from './dom.js';

const percent = new Intl.NumberFormat('en', { style: 'percent' });

function duration(seconds) {
  const rounded = Math.floor(seconds);
  const minutes = Math.floor(rounded / 60);
  return `${minutes}m ${rounded % 60}s`;
}

export function createDebriefScreen(result, onReturn) {
  const success = result.outcome === 'success';
  const outcome = element('p', {
    className: success ? 'result success' : 'result failure',
    text: success ? 'Operation successful' : 'Operation failed',
  });

  return screen(`After-action report / ${result.missionId}`, 'Mission debrief', 'Review your performance and operation payout.',
    outcome,
    details([
      ['Time in operation', duration(result.timeSeconds)],
      ['Shots fired', result.shotsFired],
      ['Hits', result.hits],
      ['Accuracy', percent.format(result.accuracy)],
      ['Civilian casualties', result.civiliansKilled],
      ['Clean objective', result.objectiveClean ? 'Yes' : 'No'],
      ['Credits earned', result.currencyEarned],
    ]),
    actions(button('Return to mission board', onReturn)),
  );
}
