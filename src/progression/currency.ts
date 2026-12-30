import type { DebriefResult } from '../types/index.ts';

export function currencyFor(result: Pick<DebriefResult, 'currencyEarned'>): number {
  const { currencyEarned } = result;
  if (!Number.isSafeInteger(currencyEarned) || currencyEarned < 0) {
    throw new RangeError('Debrief currency must be a nonnegative integer');
  }
  return currencyEarned;
}
