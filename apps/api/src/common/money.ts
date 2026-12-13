/** All money is integer halalas (1 SAR = 100 halalas). These helpers keep the rounding rules in one place. */

export function assertHalalas(value: number, name = 'amount'): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer number of halalas, got ${value}`);
  }
}

/** Percentage in basis points (500 = 5%), always rounded down so we never pay out more than the rule allows. */
export function percentOf(amount: number, bps: number): number {
  assertHalalas(amount);
  return Math.floor((amount * bps) / 10_000);
}

/**
 * Share of `total` that corresponds to `part` out of `whole`, rounded down.
 * Used for proportional clawback: computing the cumulative share and subtracting what was already taken
 * means repeated partial refunds never drift from the exact total because of rounding.
 */
export function proportionalShare(total: number, part: number, whole: number): number {
  if (whole === 0) return 0;
  return Math.floor((total * part) / whole);
}

export function formatSar(halalas: number): string {
  return `SAR ${(halalas / 100).toFixed(2)}`;
}
