import { compactLines, validateLines } from './ledger.rules';

describe('ledger rules', () => {
  it('accepts a balanced entry', () => {
    expect(() =>
      validateLines([
        { accountId: 'wallet', amount: -3000 },
        { accountId: 'revenue', amount: 3000 },
      ]),
    ).not.toThrow();
  });

  it('rejects an unbalanced entry', () => {
    expect(() =>
      validateLines([
        { accountId: 'wallet', amount: -3000 },
        { accountId: 'revenue', amount: 2999 },
      ]),
    ).toThrow(/unbalanced/);
  });

  it('rejects fractional and zero amounts', () => {
    expect(() => validateLines([{ accountId: 'a', amount: 0.5 }, { accountId: 'b', amount: -0.5 }])).toThrow(/integers/);
    expect(() => validateLines([{ accountId: 'a', amount: 0 }, { accountId: 'b', amount: 0 }])).toThrow(/non-zero/);
  });

  it('rejects single-line entries', () => {
    expect(() => validateLines([{ accountId: 'a', amount: 100 }])).toThrow(/at least two/);
  });

  it('merges lines on the same account and drops zero lines', () => {
    expect(
      compactLines([
        { accountId: 'revenue', amount: 1000 },
        { accountId: 'revenue', amount: 500 },
        { accountId: 'wallet', amount: 0 },
        { accountId: 'clearing', amount: -1500 },
      ]),
    ).toEqual([
      { accountId: 'revenue', amount: 1500 },
      { accountId: 'clearing', amount: -1500 },
    ]);
  });
});
