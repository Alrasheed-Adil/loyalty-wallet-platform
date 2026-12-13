import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';
import { randomUUID } from 'crypto';
import { Public } from '../auth/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { sign } from './webhook-signature';
import { GatewayEvent, WebhooksService } from './webhooks.service';

export const TEST_CARDS = {
  success: '4111111111111111',
  declined: '4000000000000002',
} as const;

class PayDto {
  @ApiProperty({ example: TEST_CARDS.success })
  @IsString()
  @Matches(/^\d{16}$/, { message: 'cardNumber must be 16 digits' })
  cardNumber: string;
}

/**
 * Plays the part of the gateway's hosted payment page. After the "customer" pays, it sends us a signed
 * webhook through exactly the same verification path a real gateway's HTTP call would use.
 */
@ApiTags('sandbox gateway')
@Controller('sandbox-gateway/payments')
export class SandboxGatewayController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly webhooks: WebhooksService,
  ) {}

  @Public()
  @Get(':providerPaymentId')
  async get(@Param('providerPaymentId') providerPaymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { providerPaymentId },
      include: { booking: { include: { service: true } } },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return {
      providerPaymentId,
      bookingId: payment.bookingId,
      amountHalalas: payment.amountHalalas,
      status: payment.status,
      description: payment.booking.service.name,
      testCards: TEST_CARDS,
    };
  }

  @Public()
  @Post(':providerPaymentId/pay')
  @HttpCode(200)
  async pay(@Param('providerPaymentId') providerPaymentId: string, @Body() dto: PayDto) {
    const payment = await this.prisma.payment.findUnique({ where: { providerPaymentId } });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== 'INITIATED') throw new ConflictException(`Payment is already ${payment.status}`);

    let type: GatewayEvent['type'];
    if (dto.cardNumber === TEST_CARDS.success) type = 'payment.paid';
    else if (dto.cardNumber === TEST_CARDS.declined) type = 'payment.failed';
    else throw new BadRequestException('Use one of the sandbox test cards');

    const event: GatewayEvent = {
      id: `evt_${randomUUID().replace(/-/g, '')}`,
      type,
      data: { paymentId: providerPaymentId, amountHalalas: payment.amountHalalas },
    };
    const body = JSON.stringify(event);
    const ts = Math.floor(Date.now() / 1000);
    await this.webhooks.receive(body, sign(body, ts, process.env.WEBHOOK_SECRET ?? ''), String(ts));
    return { status: type === 'payment.paid' ? 'paid' : 'declined', bookingId: payment.bookingId };
  }
}
