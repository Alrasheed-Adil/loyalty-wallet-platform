import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { BookingStatus, EntryType, PaymentStatus } from '@prisma/client';
import { LedgerService } from '../ledger/ledger.service';
import { MetricsService } from '../metrics/metrics.service';
import { Tx } from '../prisma/prisma.service';
import { PAYMENT_PROVIDER, PaymentProvider } from './payment-provider';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @Inject(PAYMENT_PROVIDER) readonly provider: PaymentProvider,
    private readonly ledger: LedgerService,
    private readonly metrics: MetricsService,
  ) {}

  /** Row-locks the booking so a webhook, a cancel and a refund can't change it at the same time. */
  async lockBooking(tx: Tx, bookingId: string) {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    return tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
  }

  /** Gateway confirmed the card payment: record the money and confirm the booking. */
  async onPaid(tx: Tx, providerPaymentId: string, amountHalalas: number) {
    const payment = await tx.payment.findUnique({ where: { providerPaymentId } });
    if (!payment) throw new BadRequestException(`Unknown payment ${providerPaymentId}`);
    const booking = await this.lockBooking(tx, payment.bookingId);
    const current = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });

    if (current.status === PaymentStatus.CANCELLED) {
      // The customer abandoned this checkout and started a new one, but then paid on the old page anyway.
      // We must not keep that money: hand it straight back. The ledger is untouched because it never counted.
      await this.provider.refund({ providerPaymentId, amountHalalas });
      this.logger.warn(`Late payment on cancelled checkout ${payment.id} was refunded automatically`);
      this.metrics.payments.inc({ status: 'late_refunded' });
      return;
    }
    if (current.status !== PaymentStatus.INITIATED) {
      this.logger.warn(`Ignoring paid event for payment ${payment.id} in status ${current.status}`);
      return;
    }
    if (amountHalalas !== current.amountHalalas) {
      throw new BadRequestException(
        `Amount mismatch for ${providerPaymentId}: expected ${current.amountHalalas}, got ${amountHalalas}`,
      );
    }

    await tx.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.PAID } });
    await this.ledger.post(tx, {
      type: EntryType.CARD_PAYMENT,
      description: `Card payment for booking ${booking.id}`,
      bookingId: booking.id,
      lines: [
        { accountId: await this.ledger.systemAccount('GATEWAY_CLEARING'), amount: -amountHalalas },
        { accountId: await this.ledger.systemAccount('REVENUE'), amount: amountHalalas },
      ],
    });
    await tx.booking.update({ where: { id: booking.id }, data: { status: BookingStatus.CONFIRMED } });
    this.metrics.payments.inc({ status: 'paid' });
  }

  /** Gateway declined the card: give back any wallet money that was reserved, and let the customer try again. */
  async onFailed(tx: Tx, providerPaymentId: string) {
    const payment = await tx.payment.findUnique({ where: { providerPaymentId } });
    if (!payment) throw new BadRequestException(`Unknown payment ${providerPaymentId}`);
    await this.lockBooking(tx, payment.bookingId);
    const current = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (current.status !== PaymentStatus.INITIATED) return;

    await tx.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.FAILED } });
    await this.releaseWalletReservation(tx, payment.bookingId, 'Card declined: wallet amount returned');
    this.metrics.payments.inc({ status: 'failed' });
  }

  /** Reverses the wallet part of an unfinished checkout (card declined, or customer cancelled before paying). */
  async releaseWalletReservation(tx: Tx, bookingId: string, description: string) {
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { user: { include: { wallet: true } } },
    });
    if (booking.walletAppliedHalalas > 0) {
      await this.ledger.post(tx, {
        type: EntryType.WALLET_PAYMENT_REVERSAL,
        description,
        bookingId,
        lines: [
          { accountId: await this.ledger.systemAccount('REVENUE'), amount: -booking.walletAppliedHalalas },
          { accountId: booking.user.wallet!.id, amount: booking.walletAppliedHalalas },
        ],
      });
    }
    await tx.booking.update({ where: { id: bookingId }, data: { walletAppliedHalalas: 0, cardHalalas: 0 } });
  }
}
