import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MetricsService } from '../metrics/metrics.service';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from './payments.service';
import { verify } from './webhook-signature';

export interface GatewayEvent {
  id: string;
  type: 'payment.paid' | 'payment.failed';
  data: { paymentId: string; amountHalalas: number };
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly metrics: MetricsService,
  ) {}

  /**
   * Gateways deliver "at least once": the same event can arrive twice, or two copies at the same moment.
   * We insert the event id under a unique constraint in the same transaction as the work it triggers:
   * - a second copy hits the constraint and is acknowledged without doing anything;
   * - if processing fails, the insert rolls back too, so the gateway's retry is processed normally.
   */
  async receive(rawBody: string, signature?: string, timestamp?: string) {
    const secret = process.env.WEBHOOK_SECRET;
    if (!secret || !verify(rawBody, signature, timestamp, secret)) {
      this.metrics.webhooks.inc({ outcome: 'rejected' });
      throw new UnauthorizedException('Invalid webhook signature');
    }

    const event = JSON.parse(rawBody) as GatewayEvent;
    const provider = this.payments.provider.name;

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.webhookEvent.create({
          data: { provider, eventId: event.id, type: event.type, payload: event as unknown as Prisma.InputJsonValue },
        });
        if (event.type === 'payment.paid') await this.payments.onPaid(tx, event.data.paymentId, event.data.amountHalalas);
        else if (event.type === 'payment.failed') await this.payments.onFailed(tx, event.data.paymentId);
        else this.logger.warn(`Unhandled event type ${(event as GatewayEvent).type}`);
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        this.metrics.webhooks.inc({ outcome: 'duplicate' });
        return { received: true, duplicate: true };
      }
      this.metrics.webhooks.inc({ outcome: 'error' });
      throw err;
    }

    this.metrics.webhooks.inc({ outcome: 'processed' });
    return { received: true, duplicate: false };
  }
}
