import { cashbackFor, clawbackFor } from './cashback.rules';

describe('cashbackFor', () => {
  const rule = { percentBps: 500, maxPerBookingHalalas: 2500 }; // 5%, max SAR 25

  it('pays the percentage, rounded down', () => {
    expect(cashbackFor(15_000, rule)).toBe(750); // 5% of SAR 150
    expect(cashbackFor(9_999, rule)).toBe(499); // 499.95 rounds down
  });

  it('applies the per-booking cap', () => {
    expect(cashbackFor(100_000, rule)).toBe(2500);
  });

  it('pays nothing without an active rule or eligible amount', () => {
    expect(cashbackFor(15_000, null)).toBe(0);
    expect(cashbackFor(0, rule)).toBe(0);
  });
});

describe('clawbackFor', () => {
  it('takes back the proportional share for a partial refund', () => {
    expect(
      clawbackFor({ cashbackHalalas: 750, totalHalalas: 15_000, refundedAfterHalalas: 5_000, clawedSoFarHalalas: 0, availableHalalas: 10_000 }),
    ).toEqual({ take: 250, shortfall: 0 });
  });

  it('never drifts across several partial refunds', () => {
    const total = 10_000;
    const cashback = 333;
    let clawed = 0;
    let refunded = 0;
    for (const part of [3_333, 3_333, 3_334]) {
      refunded += part;
      const { take } = clawbackFor({
        cashbackHalalas: cashback,
        totalHalalas: total,
        refundedAfterHalalas: refunded,
        clawedSoFarHalalas: clawed,
        availableHalalas: 1_000_000,
      });
      clawed += take;
    }
    expect(clawed).toBe(cashback); // same as a single full refund
  });

  it('caps at the wallet balance and reports the shortfall', () => {
    expect(
      clawbackFor({ cashbackHalalas: 750, totalHalalas: 15_000, refundedAfterHalalas: 15_000, clawedSoFarHalalas: 0, availableHalalas: 200 }),
    ).toEqual({ take: 200, shortfall: 550 });
  });
});
