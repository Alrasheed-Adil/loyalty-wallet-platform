import { BadRequestException, Injectable } from '@nestjs/common';
import { BookingStatus, EntryType, PaymentStatus, RefundDestination } from '@prisma/client';
import { cashbackFor, clawbackFor } from '../cashback/cashback.rules';
import { AuthUser } from '../common/current-user.decorator';
import { LedgerService } from '../ledger/ledger.service';
import { MetricsService } from '../metrics/metrics.service';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { allocateRefund } from '../refunds/refund.rules';
import { CashbackRuleDto, RefundDto } from './admin.dto';

const REFUNDABLE: BookingStatus[] = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.PARTIALLY_REFUNDED];

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly payments: PaymentsService,
    private readonly metrics: MetricsService,
  ) {}

  listBookings() {
    return this.prisma.booking.findMany({
      include: { service: true, user: { select: { id: true, email: true, name: true } }, refunds: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  activeRule() {
    return this.prisma.cashbackRule.findFirst({ where: { active: true }, orderBy: { createdAt: 'desc' } });
  }

  /** Rules are never edited in place: the old one is switched off and a new one created, so history stays auditable. */
  async setRule(dto: CashbackRuleDto) {
    return this.prisma.$transaction(async (tx) => {
      await tx.cashbackRule.updateMany({ where: { active: true }, data: { active: false } });
      return tx.cashbackRule.create({
        data: { name: `${dto.percentBps / 100}% up to ${dto.maxPerBookingHalalas / 100} SAR`, ...dto },
      });
    });
  }

  /** Service delivered: the booking is final, so this is when cashback is earned (not at payment time). */
  async complete(bookingId: string) {
    return this.prisma.$transaction(async (tx) => {
      const booking = await this.payments.lockBooking(tx, bookingId);
      if (booking.status !== BookingStatus.CONFIRMED) throw new BadRequestException(`Booking is ${booking.status}`);

      const rule = await tx.cashbackRule.findFirst({ where: { active: true }, orderBy: { createdAt: 'desc' } });
      const cashback = cashbackFor(booking.totalHalalas - booking.refundedHalalas, rule);
      if (cashback > 0) {
        await this.ledger.post(tx, {
          type: EntryType.CASHBACK_EARNED,
          description: `Cashback ${rule!.name} on booking ${bookingId}`,
          bookingId,
          lines: [
            { accountId: await this.ledger.systemAccount('CASHBACK_EXPENSE'), amount: -cashback },
            { accountId: await this.ledger.walletOf(tx, booking.userId), amount: cashback },
          ],
        });
        this.metrics.cashback.inc({ kind: 'earned' }, cashback);
      }
      return tx.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.COMPLETED, completedAt: new Date(), cashbackHalalas: cashback },
      });
    });
  }

  /**
   * Refunds part or all of a paid booking, to the card or to the wallet.
   * If cashback was already paid on the booking, the matching share is taken back from the wallet.
   * Note: the sandbox gateway refunds synchronously. With a real gateway, the card refund call would go
   * through an outbox table and a worker, so a slow gateway can't hold this transaction open.
   */
  async refund(admin: AuthUser, bookingId: string, dto: RefundDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      const booking = await this.payments.lockBooking(tx, bookingId);
      if (!REFUNDABLE.includes(booking.status)) throw new BadRequestException(`Booking is ${booking.status}`);
      const refundable = booking.totalHalalas - booking.refundedHalalas;
      if (dto.amountHalalas > refundable) {
        throw new BadRequestException(`At most ${refundable} halalas can still be refunded`);
      }

      const paid = await tx.payment.findFirst({ where: { bookingId, status: PaymentStatus.PAID } });
      const cardRefundable = paid ? paid.amountHalalas - paid.refundedHalalas : 0;
      const { toCard, toWallet } = allocateRefund({
        amountHalalas: dto.amountHalalas,
        destination: dto.destination,
        cardRefundableHalalas: cardRefundable,
      });

      const revenue = await this.ledger.systemAccount('REVENUE');
      const walletId = await this.ledger.walletOf(tx, booking.userId);
      await this.ledger.lockAccount(tx, walletId);

      if (toCard > 0 && paid) {
        await this.payments.provider.refund({ providerPaymentId: paid.providerPaymentId, amountHalalas: toCard });
        await tx.payment.update({ where: { id: paid.id }, data: { refundedHalalas: { increment: toCard } } });
        await this.ledger.post(tx, {
          type: EntryType.REFUND_TO_CARD,
          description: `Card refund on booking ${bookingId}: ${dto.reason}`,
          bookingId,
          lines: [
            { accountId: revenue, amount: -toCard },
            { accountId: await this.ledger.systemAccount('GATEWAY_CLEARING'), amount: toCard },
          ],
        });
      }
      if (toWallet > 0) {
        await this.ledger.post(tx, {
          type: EntryType.REFUND_TO_WALLET,
          description: `Wallet refund on booking ${bookingId}: ${dto.reason}`,
          bookingId,
          lines: [
            { accountId: revenue, amount: -toWallet },
            { accountId: walletId, amount: toWallet },
          ],
        });
      }

      const refundedAfter = booking.refundedHalalas + dto.amountHalalas;
      const { take, shortfall } = clawbackFor({
        cashbackHalalas: booking.cashbackHalalas,
        totalHalalas: booking.totalHalalas,
        refundedAfterHalalas: refundedAfter,
        clawedSoFarHalalas: booking.cashbackClawedHalalas,
        availableHalalas: await this.ledger.balance(tx, walletId),
      });
      if (take > 0) {
        await this.ledger.post(tx, {
          type: EntryType.CASHBACK_CLAWBACK,
          description: `Cashback taken back after refund on booking ${bookingId}`,
          bookingId,
          lines: [
            { accountId: walletId, amount: -take },
            { accountId: await this.ledger.systemAccount('CASHBACK_EXPENSE'), amount: take },
          ],
        });
      }

      const refund = await tx.refund.create({
        data: {
          bookingId,
          amountHalalas: dto.amountHalalas,
          toCardHalalas: toCard,
          toWalletHalalas: toWallet,
          cashbackClawback: take,
          destination: dto.destination,
          reason: dto.reason,
          createdById: admin.id,
        },
      });
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          refundedHalalas: refundedAfter,
          // A shortfall the wallet couldn't cover is written off, so it counts as settled.
          cashbackClawedHalalas: { increment: take + shortfall },
          status: refundedAfter === booking.totalHalalas ? BookingStatus.REFUNDED : BookingStatus.PARTIALLY_REFUNDED,
        },
      });
      return { refund, toCard, toWallet, take, shortfall };
    });

    if (result.toCard) this.metrics.refunds.inc({ destination: RefundDestination.ORIGINAL_METHOD }, result.toCard);
    if (result.toWallet) this.metrics.refunds.inc({ destination: RefundDestination.WALLET }, result.toWallet);
    if (result.take) this.metrics.cashback.inc({ kind: 'clawback' }, result.take);
    return {
      ...result.refund,
      cashbackShortfallWrittenOff: result.shortfall,
    };
  }

  trialBalance() {
    return this.ledger.trialBalance();
  }
}
