import { Module } from '@nestjs/common';
import { PAYMENT_PROVIDER } from './payment-provider';
import { PaymentsService } from './payments.service';
import { SandboxGatewayController } from './sandbox-gateway.controller';
import { SandboxProvider } from './sandbox.provider';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

@Module({
  controllers: [WebhooksController, SandboxGatewayController],
  providers: [PaymentsService, WebhooksService, { provide: PAYMENT_PROVIDER, useClass: SandboxProvider }],
  exports: [PaymentsService],
})
export class PaymentsModule {}
