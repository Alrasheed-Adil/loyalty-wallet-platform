import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PaymentProvider } from './payment-provider';

/**
 * A stand-in for a real gateway, so the whole flow runs locally and in CI with no keys.
 * It behaves like a hosted checkout: we get a payment id and a URL, the customer pays on that page,
 * and the result comes back to us as a signed webhook (see SandboxGatewayController).
 */
@Injectable()
export class SandboxProvider implements PaymentProvider {
  readonly name = 'sandbox';

  async createPayment(_input: { amountHalalas: number; reference: string; description: string }) {
    const providerPaymentId = `pay_${randomUUID().replace(/-/g, '')}`;
    const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
    return { providerPaymentId, checkoutUrl: `${webOrigin}/pay/${providerPaymentId}` };
  }

  async refund(_input: { providerPaymentId: string; amountHalalas: number }) {
    return { providerRefundId: `rf_${randomUUID().replace(/-/g, '')}` };
  }
}
