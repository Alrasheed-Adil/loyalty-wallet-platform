export interface AllocationInput {
  amountHalalas: number;
  destination: 'WALLET' | 'ORIGINAL_METHOD';
  cardRefundableHalalas: number; // card amount paid minus card amount already refunded
}

/**
 * Splits a refund between the card and the wallet.
 * - WALLET: everything goes to the wallet (instant store credit).
 * - ORIGINAL_METHOD: the card gets back what was charged to it first; anything beyond that
 *   was paid from the wallet, so it goes back to the wallet.
 */
export function allocateRefund(input: AllocationInput): { toCard: number; toWallet: number } {
  if (input.destination === 'WALLET') return { toCard: 0, toWallet: input.amountHalalas };
  const toCard = Math.min(input.amountHalalas, Math.max(0, input.cardRefundableHalalas));
  return { toCard, toWallet: input.amountHalalas - toCard };
}
