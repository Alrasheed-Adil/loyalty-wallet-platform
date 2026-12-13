import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Shared by main.ts and the e2e tests, so tests run the app exactly as production does. */
export function configureApp(app: INestApplication) {
  // Behind the AWS load balancer the API is served under /api (web gets everything else); locally it is at the root.
  if (process.env.API_PREFIX) app.setGlobalPrefix(process.env.API_PREFIX);
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();

  const config = new DocumentBuilder()
    .setTitle('Loyalty Wallet Platform API')
    .setDescription('Service bookings, card and wallet payments, cashback and refunds on a double-entry ledger.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
}
