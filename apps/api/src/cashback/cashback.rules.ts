import { percentOf, proportionalShare } from '../common/money';

export interface RuleInput {
  percentBps: number;
  maxPerBookingHalalas: number;
}

/** Cashback earned on a completed booking: a percentage of what the customer actually kept paying, capped per booking. */
export function cashbackFor(eligibleHalalas: number, rule: RuleInput | null): number {
  if (!rule || eligibleHalalas <= 0) return 0;
  return Math.min(percentOf(eligibleHalalas, rule.percentBps), rule.maxPerBookingHalalas);
}

export interface ClawbackInput {
  cashbackHalalas: number; // cashback originally credited for the booking
  totalHalalas: number; // booking total
  refundedAfterHalalas: number; // refunded so far, including this refund
  clawedSoFarHalalas: number; // already taken back by earlier refunds
  availableHalalas: number; // what is in the wallet right now
}

/**
 * When a completed booking is refunded, the matching share of its cashback is taken back.
 * We compute the cumulative share and subtract what was already taken, so a series of partial
 * refunds claws back exactly the same total as one full refund, with no rounding drift.
 * We never push a wallet below zero: anything we can't take is reported as a shortfall and written off.
 */
export function clawbackFor(input: ClawbackInput): { take: number; shortfall: number } {
  const dueCumulative = proportionalShare(input.cashbackHalalas, input.refundedAfterHalalas, input.totalHalalas);
  const due = Math.max(0, dueCumulative - input.clawedSoFarHalalas);
  const take = Math.min(due, Math.max(0, input.availableHalalas));
  return { take, shortfall: due - take };
}
