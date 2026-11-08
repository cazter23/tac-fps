export function currencyFor(result) {
  const { currencyEarned } = result;
  if (!Number.isSafeInteger(currencyEarned) || currencyEarned < 0) {
    throw new RangeError('Debrief currency must be a nonnegative integer');
  }
  return currencyEarned;
}
