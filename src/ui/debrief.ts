import { intelPackages } from '../config/intel.ts';
import { codenameFor } from '../progression/codename.ts';
import type { Settlement } from '../progression/economy.ts';
import type { BriefingIntel } from '../progression/intel.ts';
import { gearEntry } from '../progression/inventory.ts';
import type { DebriefResult, FactionId, IntelPackage, PatrolSchedule } from '../types/index.ts';
import { actions, details, element, screen } from './dom.ts';
import { patrolDetails } from './intelDetails.ts';

const percent = new Intl.NumberFormat('en', { style: 'percent' });

function duration(seconds: number): string {
  const rounded = Math.floor(seconds);
  const minutes = Math.floor(rounded / 60);
  return minutes + 'm ' + rounded % 60 + 's';
}

function signed(value: number): string {
  return value > 0 ? '+' + value : String(value);
}

export function createDebriefScreen(
  result: DebriefResult,
  { profile, invoice }: Settlement,
  briefing: IntelPackage[],
  truth: BriefingIntel['truth'] | Record<string, unknown>,
  returnButton: HTMLElement,
): HTMLElement {
  const success = result.outcome === 'success';
  const outcome = element('p', {
    className: success ? 'result success' : 'result failure',
    text: success ? 'Operation successful' : 'Operation failed',
  });
  const intelRows = briefing.map(packet => {
    const { label, field } = intelPackages[packet.kind];
    const comparison = packet.kind === 'patrols' ? [
      patrolDetails(packet[field] as PatrolSchedule[] | undefined, 'Reported patrols'),
      patrolDetails((truth as Record<string, unknown>)[field] as PatrolSchedule[] | undefined, 'Actual patrols'),
    ] : [details([
      ['Reported', (packet[field] ?? 'Undisclosed') as string | number],
      ['Actual', ((truth as Record<string, unknown>)[field] ?? 'Unknown') as string | number],
    ])];
    return element('li', { className: 'intel-package' }, element('strong', { text: label }), ...comparison);
  });
  const lossRows: [string, string | number][] = Object.entries(invoice.consumablesSpent)
    .map(([id, count]) => ['Spent · ' + gearEntry(id)!.name, count]);
  for (const id of invoice.lostExotics) lossRows.push(['Exotic lost', gearEntry(id)!.name]);

  return screen('After-action report / ' + result.missionId, 'Mission debrief', 'Review your run statistics and contract invoice.',
    outcome,
    element('h2', { text: 'Run statistics' }),
    details([
      ['Time in operation', duration(result.timeSeconds)],
      ['Shots fired', result.shotsFired],
      ['Hits', result.hits],
      ['Accuracy', percent.format(result.accuracy)],
      ['Civilians killed by you', result.civiliansKilled],
      ['Collateral (killed by guards)', result.collateralCivilians ?? 0],
      ['Clean objective', result.objectiveClean ? 'Yes' : 'No'],
      ['Peak alert', result.peakAlert ?? 'Unknown'],
      ['Ghost tier', result.strictGhost ? 'Strict ghost' : result.ghost ? 'Ghost' : 'None'],
      ['Codename', codenameFor(profile.career) ?? 'Unassigned'],
    ]),
    element('h2', { text: 'Contract invoice' }),
    details([
      ['Base earned', invoice.basePay],
      ['Deposit received', invoice.deposit],
      ['Performance award', invoice.performanceAward],
      ['Stealth bonus', invoice.stealthBonus],
      ['Base pay deduction', signed(-invoice.payoutDeduction)],
      ['Clean bonus withheld', signed(-invoice.cleanBonusWithheld)],
      ['Civilian casualty penalty', signed(-invoice.civilianPenalty)],
      ['Balance due at debrief', invoice.balanceDue],
      ['Credits earned', invoice.total],
      ['Intel cost', invoice.intelCost],
      ['Net after intel', signed(invoice.net)],
      ['Available credits', profile.currency],
      ...lossRows,
    ]),
    element('h2', { text: 'Faction trust' }),
    details((Object.entries(invoice.trustChanges) as [FactionId, number][]).map(([faction, delta]) => [
      faction[0].toUpperCase() + faction.slice(1), profile.factionTrust[faction] + ' (' + signed(delta) + ')',
    ])),
    element('h2', { text: 'Intel compared with actual conditions' }),
    intelRows.length ? element('ul', { className: 'intel-packages' }, ...intelRows)
      : element('p', { className: 'muted', text: 'No intel packages acquired.' }),
    actions(returnButton),
  );
}
