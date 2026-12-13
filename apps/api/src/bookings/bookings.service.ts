import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, EntryType, PaymentStatus, Role } from '@prisma/client';
import { AuthUser } from '../common/current-user.decorator';
import { LedgerService } from '../ledger/ledger.service';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutDto, CreateBookingDto } from './bookings.dto';

const bookingInclude = { service: true, payments: true, refunds: true } as const;

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly payments: PaymentsService,
  ) {}

  async create(user: AuthUser, dto: CreateBookingDto) {
    const service = await this.prisma.service.findFirst({ where: { id: dto.serviceId, active: true } });
    if (!service) throw new NotFoundException('Service not found');
    const scheduledAt = new Date(dto.scheduledAt);
    if (scheduledAt.getTime() < Date.now()) throw new BadRequestException('scheduledAt must be in the future');

    return this.prisma.booking.create({
      data: {
        userId: user.id,
        serviceId: service.id,
        scheduledAt,
        address: dto.address,
        totalHalalas: service.priceHalalas, // price is copied, so later price changes don't affect this booking
      },
      include: bookingInclude,
    });
  }

  listMine(user: AuthUser) {
    return this.prisma.booking.findMany({ where: { userId: user.id }, include: bookingInclude, orderBy: { createdAt: 'desc' } });
  }

  async get(user: AuthUser, id: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id }, include: bookingInclude });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.userId !== user.id && user.role !== Role.ADMIN) throw new NotFoundException('Booking not found');
    return booking;
  }

  /**
   * Pays for a booking with wallet first (optional) and card for the rest.
   *
   * Three steps, so we never hold a database transaction open while waiting on the gateway:
   *  1. transaction: lock booking and wallet, reserve the wallet amount (ledger entry), record the split
   *  2. call the gateway to create the card payment
   *  3. transaction: store the payment; if step 2 failed, release the wallet reservation instead
   */
  async checkout(user: AuthUser, bookingId: string, dto: CheckoutDto) {
    const split = await this.prisma.$transaction(async (tx) => {
      const booking = await this.payments.lockBooking(tx, bookingId);
      if (booking.userId !== user.id) throw new ForbiddenException();
      if (booking.status !== BookingStatus.PENDING_PAYMENT) throw new BadRequestException(`Booking is ${booking.status}`);

      // A previous checkout that the customer abandoned: cancel it and give back its wallet reservation.
      await tx.payment.updateMany({
        where: { bookingId, status: PaymentStatus.INITIATED },
        data: { status: PaymentStatus.CANCELLED },
      });
      await this.payments.releaseWalletReservation(tx, bookingId, 'Previous checkout abandoned: wallet amount returned');

      const walletId = await this.ledger.walletOf(tx, user.id);
      await this.ledger.lockAccount(tx, walletId);
      const balance = await this.ledger.balance(tx, walletId);
      const walletApplied = dto.useWallet ? Math.min(balance, booking.totalHalalas) : 0;
      const card = booking.totalHalalas - walletApplied;

      if (walletApplied > 0) {
        await this.ledger.post(tx, {
          type: EntryType.WALLET_PAYMENT,
          description: `Wallet payment for booking ${bookingId}`,
          bookingId,
          lines: [
            { accountId: walletId, amount: -walletApplied },
            { accountId: await this.ledger.systemAccount('REVENUE'), amount: walletApplied },
          ],
        });
      }
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          walletAppliedHalalas: walletApplied,
          cardHalalas: card,
          status: card === 0 ? BookingStatus.CONFIRMED : BookingStatus.PENDING_PAYMENT,
        },
      });
      return { walletApplied, card, serviceId: booking.serviceId };
    });

    if (split.card === 0) {
      return { bookingId, status: BookingStatus.CONFIRMED, walletAppliedHalalas: split.walletApplied, cardHalalas: 0 };
    }

    let created: { providerPaymentId: string; checkoutUrl: string };
    try {
      created = await this.payments.provider.createPayment({
        amountHalalas: split.card,
        reference: bookingId,
        description: `Booking ${bookingId}`,
      });
    } catch (err) {
      await this.prisma.$transaction(async (tx) => {
        await this.payments.lockBooking(tx, bookingId);
        await this.payments.releaseWalletReservation(tx, bookingId, 'Gateway unavailable: wallet amount returned');
      });
      throw err;
    }

    await this.prisma.payment.create({
      data: {
        bookingId,
        provider: this.payments.provider.name,
        providerPaymentId: created.providerPaymentId,
        amountHalalas: split.card,
      },
    });
    return {
      bookingId,
      status: BookingStatus.PENDING_PAYMENT,
      walletAppliedHalalas: split.walletApplied,
      cardHalalas: split.card,
      providerPaymentId: created.providerPaymentId,
      checkoutUrl: created.checkoutUrl,
    };
  }

  /** Customers can cancel only before paying; after that, cancellation is a refund handled by support. */
  async cancel(user: AuthUser, bookingId: string) {
    await this.prisma.$transaction(async (tx) => {
      const booking = await this.payments.lockBooking(tx, bookingId);
      if (booking.userId !== user.id) throw new ForbiddenException();
      if (booking.status !== BookingStatus.PENDING_PAYMENT) {
        throw new BadRequestException('Only unpaid bookings can be cancelled; paid bookings are refunded by support');
      }
      await tx.payment.updateMany({
        where: { bookingId, status: PaymentStatus.INITIATED },
        data: { status: PaymentStatus.CANCELLED },
      });
      await this.payments.releaseWalletReservation(tx, bookingId, 'Booking cancelled: wallet amount returned');
      await tx.booking.update({ where: { id: bookingId }, data: { status: BookingStatus.CANCELLED } });
    });
    return this.get(user, bookingId);
  }
}
