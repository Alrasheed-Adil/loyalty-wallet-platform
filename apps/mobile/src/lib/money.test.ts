import { formatMoney, formatSignedMoney, splitPayment } from './money';

describe('formatMoney', () => {
  it.each([
    [0, 'SAR 0.00'],
    [5, 'SAR 0.05'],
    [99, 'SAR 0.99'],
    [100, 'SAR 1.00'],
    [15000, 'SAR 150.00'],
    [123456, 'SAR 1,234.56'],
    [100000000, 'SAR 1,000,000.00'],
    [-2550, '-SAR 25.50'],
  ])('formats %i halalas as %s', (halalas, expected) => {
    expect(formatMoney(halalas)).toBe(expected);
  });

  it('never shows floating-point noise', () => {
    // 0.1 + 0.2 style errors would show up here if the amount were divided as a float.
    expect(formatMoney(1029)).toBe('SAR 10.29');
    expect(formatMoney(4035)).toBe('SAR 40.35');
  });

  it('rejects amounts that are not whole halalas', () => {
    expect(() => formatMoney(10.5)).toThrow(RangeError);
    expect(() => formatMoney(Number.NaN)).toThrow(RangeError);
  });
});

describe('formatSignedMoney', () => {
  it('marks money in and money out', () => {
    expect(formatSignedMoney(750)).toBe('+SAR 7.50');
    expect(formatSignedMoney(-15000)).toBe('−SAR 150.00');
    expect(formatSignedMoney(0)).toBe('SAR 0.00');
  });
});

describe('splitPayment', () => {
  it('takes as much as possible from the wallet first', () => {
    expect(splitPayment(15000, 2500, true)).toEqual({ fromWallet: 2500, byCard: 12500 });
  });

  it('covers the whole total from the wallet when the balance is enough', () => {
    expect(splitPayment(15000, 20000, true)).toEqual({ fromWallet: 15000, byCard: 0 });
  });

  it('charges the card in full when the toggle is off', () => {
    expect(splitPayment(15000, 20000, false)).toEqual({ fromWallet: 0, byCard: 15000 });
  });

  it('never takes a negative amount from the wallet', () => {
    expect(splitPayment(15000, -100, true)).toEqual({ fromWallet: 0, byCard: 15000 });
  });
});
