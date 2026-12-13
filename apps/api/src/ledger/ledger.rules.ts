export interface LineInput {
  accountId: string;
  amount: number;
}

/**
 * The invariants every journal entry must satisfy. Kept as a pure function so it is unit-tested without a database.
 * - at least two lines, each a non-zero integer
 * - the lines sum to exactly zero (double entry: value moves, it is never created or lost)
 */
export function validateLines(lines: LineInput[]): void {
  if (lines.length < 2) throw new Error('A journal entry needs at least two lines');
  for (const line of lines) {
    if (!Number.isSafeInteger(line.amount) || line.amount === 0) {
      throw new Error(`Line amounts must be non-zero integers, got ${line.amount}`);
    }
  }
  const sum = lines.reduce((acc, l) => acc + l.amount, 0);
  if (sum !== 0) throw new Error(`Journal entry is unbalanced: lines sum to ${sum}`);
}

/** Drops zero lines and merges lines on the same account, so callers can build entries without special cases. */
export function compactLines(lines: LineInput[]): LineInput[] {
  const byAccount = new Map<string, number>();
  for (const l of lines) byAccount.set(l.accountId, (byAccount.get(l.accountId) ?? 0) + l.amount);
  return [...byAccount.entries()].filter(([, amount]) => amount !== 0).map(([accountId, amount]) => ({ accountId, amount }));
}
