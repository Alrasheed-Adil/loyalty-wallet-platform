import { Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { BookingsModule } from './bookings/bookings.module';
import { CatalogController } from './catalog/catalog.controller';
import { HealthController } from './health/health.controller';
import { LedgerModule } from './ledger/ledger.module';
import { MetricsModule } from './metrics/metrics.module';
import { PaymentsModule } from './payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';
import { WalletController } from './wallet/wallet.controller';

@Module({
  imports: [PrismaModule, MetricsModule, LedgerModule, AuthModule, PaymentsModule, BookingsModule, AdminModule],
  controllers: [CatalogController, WalletController, HealthController],
})
export class AppModule {}
