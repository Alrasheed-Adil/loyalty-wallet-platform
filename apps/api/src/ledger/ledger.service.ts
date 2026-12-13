import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountType, EntryType } from '@prisma/client';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { compactLines, LineInput, validateLines } from './ledger.rules';

export interface PostEntryInput {
  type: EntryType;
  description: string;
  bookingId?: string;
  lines: LineInput[];
}

type SystemAccountType = Exclude<AccountType, 'CUSTOMER_WALLET'>;

@Injectable()
export class LedgerService {
  private readonly systemAccountIds = new Map<SystemAccountType, string>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Row-locks an account for the rest of the transaction. Two concurrent checkouts for the same customer
   * queue up here, so both can't spend the same wallet balance.
   */
  async lockAccount(tx: Tx, accountId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM "Account" WHERE id = ${accountId} FOR UPDATE`;
  }

  async balance(tx: Tx | PrismaService, accountId: string): Promise<number> {
    const result = await tx.ledgerLine.aggregate({ where: { accountId }, _sum: { amount: true } });
    return result._sum.amount ?? 0;
  }

  async walletOf(tx: Tx | PrismaService, userId: string): Promise<string> {
    const wallet = await tx.account.findUnique({ where: { userId }, select: { id: true } });
    if (!wallet) throw new NotFoundException('Wallet not found');
    return wallet.id;
  }

  async systemAccount(type: SystemAccountType): Promise<string> {
    const cached = this.systemAccountIds.get(type);
    if (cached) return cached;
    const account = await this.prisma.account.findFirst({ where: { type, userId: null }, select: { id: true } });
    if (!account) throw new Error(`System account ${type} is missing; run the seed`);
    this.systemAccountIds.set(type, account.id);
    return account.id;
  }

  /**
   * Writes a balanced journal entry. Must run inside the caller's transaction, after the caller has locked
   * any customer wallet the entry takes money out of.
   */
  async post(tx: Tx, input: PostEntryInput) {
    const lines = compactLines(input.lines);
    validateLines(lines);

    const entry = await tx.journalEntry.create({
      data: {
        type: input.type,
        description: input.description,
        bookingId: input.bookingId,
        lines: { create: lines },
      },
      include: { lines: true },
    });

    // A customer wallet may never go negative. This is the last line of defence; services check first.
    const debitedAccounts = lines.filter((l) => l.amount < 0).map((l) => l.accountId);
    if (debitedAccounts.length) {
      const wallets = await tx.account.findMany({
        where: { id: { in: debitedAccounts }, type: AccountType.CUSTOMER_WALLET },
        select: { id: true },
      });
      for (const w of wallets) {
        if ((await this.balance(tx, w.id)) < 0) throw new BadRequestException('Insufficient wallet balance');
      }
    }
    return entry;
  }

  /** Sum of every account type. Because every entry balances, the grand total must always be zero. */
  async trialBalance() {
    const rows = await this.prisma.$queryRaw<{ type: AccountType; total: bigint | null }[]>`
      SELECT a.type, SUM(l.amount) AS total
      FROM "Account" a LEFT JOIN "LedgerLine" l ON l."accountId" = a.id
      GROUP BY a.type ORDER BY a.type`;
    const accounts = rows.map((r) => ({ type: r.type, balanceHalalas: Number(r.total ?? 0) }));
    return { accounts, totalHalalas: accounts.reduce((s, a) => s + a.balanceHalalas, 0) };
  }
}
