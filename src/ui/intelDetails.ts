import type { PatrolSchedule } from '../types/index.ts';
import { element } from './dom.ts';

export function patrolDetails(schedules: PatrolSchedule[] | undefined, title: string): HTMLElement {
  if (!schedules?.length) return element('p', { className: 'muted', text: title + ' · None' });

  const rows = schedules.map(({ guardId, patrolRoute, checkIn }) => {
    const route = patrolRoute.map(point =>
      '(' + point.x + ', ' + point.z + ')' + (point.wait ? ' · wait ' + point.wait + 's' : ''),
    ).join(' → ');
    const timing = checkIn ? ' · check-in every ' + checkIn.intervalSeconds + 's' : '';
    return element('li', { text: guardId + ' · ' + (route || 'Stationary') + timing });
  });

  return element('details', {},
    element('summary', { text: title + ' · ' + schedules.length }),
    element('ul', {}, ...rows),
  );
}
