/**
 * Adapter between our domain and a card gateway. The app only talks to this interface, so switching from the
 * sandbox to a real provider (Moyasar, HyperPay, Stripe…) means writing one new class, not touching bookings or refunds.
 */
export interface PaymentProvider {
  readonly name: string;
  createPayment(input: { amountHalalas: number; reference: string; description: string }): Promise<{
    providerPaymentId: string;
    checkoutUrl: string;
  }>;
  refund(input: { providerPaymentId: string; amountHalalas: number }): Promise<{ providerRefundId: string }>;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
