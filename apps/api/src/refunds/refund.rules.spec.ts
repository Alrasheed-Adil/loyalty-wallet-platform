import { allocateRefund } from './refund.rules';

describe('allocateRefund', () => {
  it('sends everything to the wallet when asked', () => {
    expect(allocateRefund({ amountHalalas: 5_000, destination: 'WALLET', cardRefundableHalalas: 10_000 })).toEqual({
      toCard: 0,
      toWallet: 5_000,
    });
  });

  it('refunds the card first for the original method', () => {
    expect(allocateRefund({ amountHalalas: 5_000, destination: 'ORIGINAL_METHOD', cardRefundableHalalas: 10_000 })).toEqual({
      toCard: 5_000,
      toWallet: 0,
    });
  });

  it('returns the wallet-paid part to the wallet once the card is fully refunded', () => {
    // Booking of SAR 150: SAR 30 from wallet, SAR 120 by card. Full refund to original method.
    expect(allocateRefund({ amountHalalas: 15_000, destination: 'ORIGINAL_METHOD', cardRefundableHalalas: 12_000 })).toEqual({
      toCard: 12_000,
      toWallet: 3_000,
    });
  });
});
