import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/current-user.decorator';
import { LedgerService } from '../ledger/ledger.service';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('wallet')
@ApiBearerAuth()
@Controller('wallet')
export class WalletController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  /** The balance is never stored: it is always the sum of the wallet's ledger lines, so it can't drift from history. */
  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const walletId = await this.ledger.walletOf(this.prisma, user.id);
    const [balanceHalalas, lines] = await Promise.all([
      this.ledger.balance(this.prisma, walletId),
      this.prisma.ledgerLine.findMany({
        where: { accountId: walletId },
        include: { entry: true },
        orderBy: { entry: { createdAt: 'desc' } },
        take: 50,
      }),
    ]);
    return {
      balanceHalalas,
      transactions: lines.map((l) => ({
        id: l.id,
        amountHalalas: l.amount,
        type: l.entry.type,
        description: l.entry.description,
        bookingId: l.entry.bookingId,
        createdAt: l.entry.createdAt,
      })),
    };
  }
}
