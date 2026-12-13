import { AccountType, PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/** Idempotent: safe to run on every start. Creates system accounts, an admin, the service catalog and a cashback rule. */
async function main() {
  const systemAccounts: { type: AccountType; name: string }[] = [
    { type: AccountType.GATEWAY_CLEARING, name: 'Card gateway clearing' },
    { type: AccountType.REVENUE, name: 'Service revenue' },
    { type: AccountType.CASHBACK_EXPENSE, name: 'Cashback budget' },
  ];
  for (const acc of systemAccounts) {
    const exists = await prisma.account.findFirst({ where: { type: acc.type, userId: null } });
    if (!exists) await prisma.account.create({ data: acc });
  }

  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin12345!';
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      name: 'Operations Admin',
      role: Role.ADMIN,
      passwordHash: await bcrypt.hash(adminPassword, 12),
      wallet: { create: { type: AccountType.CUSTOMER_WALLET, name: `Wallet: ${adminEmail}` } },
    },
  });

  if ((await prisma.service.count()) === 0) {
    await prisma.service.createMany({
      data: [
        { name: 'AC cleaning', description: 'Indoor split-unit cleaning and filter wash', durationMinutes: 60, priceHalalas: 12_000 },
        { name: 'Home cleaning (2 hours)', description: 'One cleaner, materials included', durationMinutes: 120, priceHalalas: 15_000 },
        { name: 'Deep cleaning (4 hours)', description: 'Two cleaners, kitchen and bathrooms in detail', durationMinutes: 240, priceHalalas: 35_000 },
        { name: 'Move-out cleaning', description: 'Full apartment, ready for handover', durationMinutes: 360, priceHalalas: 60_000 },
      ],
    });
  }

  if ((await prisma.cashbackRule.count()) === 0) {
    await prisma.cashbackRule.create({
      data: { name: '5% up to 25 SAR', percentBps: 500, maxPerBookingHalalas: 2_500, active: true },
    });
  }

  console.log(`Seed complete. Admin: ${adminEmail}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
