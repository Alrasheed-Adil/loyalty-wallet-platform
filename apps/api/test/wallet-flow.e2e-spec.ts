import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { execSync } from 'child_process';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { sign } from '../src/payments/webhook-signature';
import { PrismaService } from '../src/prisma/prisma.service';
import { configureApp } from '../src/setup';

/**
 * Runs the whole money flow against a real PostgreSQL database: the same migrations, the same
 * transactions and row locks as production. The database is reset and seeded before the suite.
 */
describe('Loyalty wallet flow (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let customer: string;
  let admin: string;
  const services: Record<string, { id: string; priceHalalas: number }> = {};

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const key = () => ({ 'Idempotency-Key': randomUUID() });
  const inFuture = () => new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();

  async function book(serviceName: string) {
    const res = await request(http)
      .post('/bookings')
      .set(auth(customer))
      .send({ serviceId: services[serviceName].id, scheduledAt: inFuture(), address: 'Al Olaya, Riyadh' })
      .expect(201);
    return res.body.id as string;
  }

  async function walletBalance() {
    const res = await request(http).get('/wallet').set(auth(customer)).expect(200);
    return res.body.balanceHalalas as number;
  }

  async function expectLedgerBalanced() {
    const res = await request(http).get('/admin/ledger/trial-balance').set(auth(admin)).expect(200);
    expect(res.body.totalHalalas).toBe(0);
  }

  beforeAll(async () => {
    execSync('npx prisma migrate reset --force --skip-generate', { stdio: 'inherit', env: process.env });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);

    const reg = await request(http)
      .post('/auth/register')
      .send({ email: 'sara@example.com', name: 'Sara Ahmed', password: 'Str0ngPassw0rd!' })
      .expect(201);
    customer = reg.body.accessToken;

    const login = await request(http)
      .post('/auth/login')
      .send({ email: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com', password: process.env.SEED_ADMIN_PASSWORD ?? 'Admin12345!' })
      .expect(200);
    admin = login.body.accessToken;

    const list = await request(http).get('/services').expect(200);
    for (const s of list.body) services[s.name] = s;
  });

  afterAll(async () => {
    await app.close();
  });

  let firstBooking: string;

  it('pays a booking by card through a signed webhook', async () => {
    firstBooking = await book('Home cleaning (2 hours)');
    const checkout = await request(http)
      .post(`/bookings/${firstBooking}/checkout`)
      .set(auth(customer))
      .set(key())
      .send({ useWallet: false })
      .expect(200);
    expect(checkout.body).toMatchObject({ status: 'PENDING_PAYMENT', walletAppliedHalalas: 0, cardHalalas: 15_000 });
    expect(checkout.body.checkoutUrl).toContain('/pay/');

    await request(http)
      .post(`/sandbox-gateway/payments/${checkout.body.providerPaymentId}/pay`)
      .send({ cardNumber: '4111111111111111' })
      .expect(200);

    const booking = await request(http).get(`/bookings/${firstBooking}`).set(auth(customer)).expect(200);
    expect(booking.body.status).toBe('CONFIRMED');
    await expectLedgerBalanced();
  });

  it('replays the stored response for a retried checkout, and rejects key reuse with a different body', async () => {
    const id = await book('AC cleaning');
    const headers = { ...auth(customer), 'Idempotency-Key': randomUUID() };
    const first = await request(http).post(`/bookings/${id}/checkout`).set(headers).send({ useWallet: false }).expect(200);
    const retry = await request(http).post(`/bookings/${id}/checkout`).set(headers).send({ useWallet: false }).expect(200);
    expect(retry.body).toEqual(first.body); // same payment, not a second one
    expect(await prisma.payment.count({ where: { bookingId: id } })).toBe(1);

    await request(http).post(`/bookings/${id}/checkout`).set(headers).send({ useWallet: true }).expect(422);
    await request(http).post(`/bookings/${id}/cancel`).set(auth(customer)).expect(200);
  });

  it('ignores a duplicate webhook delivery and rejects forged ones', async () => {
    const id = await book('AC cleaning');
    const checkout = await request(http).post(`/bookings/${id}/checkout`).set(auth(customer)).set(key()).send({ useWallet: false });
    const event = JSON.stringify({
      id: `evt_${randomUUID()}`,
      type: 'payment.paid',
      data: { paymentId: checkout.body.providerPaymentId, amountHalalas: 12_000 },
    });
    const ts = Math.floor(Date.now() / 1000);
    const headers = {
      'Content-Type': 'application/json',
      'x-timestamp': String(ts),
      'x-signature': sign(event, ts, process.env.WEBHOOK_SECRET!),
    };

    const first = await request(http).post('/webhooks/payments').set(headers).send(event).expect(200);
    const second = await request(http).post('/webhooks/payments').set(headers).send(event).expect(200);
    expect(first.body.duplicate).toBe(false);
    expect(second.body.duplicate).toBe(true);
    expect(await prisma.journalEntry.count({ where: { bookingId: id, type: 'CARD_PAYMENT' } })).toBe(1);

    await request(http)
      .post('/webhooks/payments')
      .set({ ...headers, 'x-signature': 'deadbeef' })
      .send(event)
      .expect(401);

    // Leave this booking refunded so later wallet maths only involves the bookings below.
    await request(http)
      .post(`/admin/bookings/${id}/refunds`)
      .set(auth(admin))
      .set(key())
      .send({ amountHalalas: 12_000, destination: 'ORIGINAL_METHOD', reason: 'Test cleanup' })
      .expect(201);
  });

  it('pays cashback when the service is completed', async () => {
    await request(http).post(`/admin/bookings/${firstBooking}/complete`).set(auth(admin)).expect(200);
    expect(await walletBalance()).toBe(750); // 5% of SAR 150
    await expectLedgerBalanced();
  });

  it('returns the wallet part when the card is declined, then succeeds on retry', async () => {
    const id = await book('AC cleaning');
    const declined = await request(http).post(`/bookings/${id}/checkout`).set(auth(customer)).set(key()).send({ useWallet: true }).expect(200);
    expect(declined.body).toMatchObject({ walletAppliedHalalas: 750, cardHalalas: 11_250 });
    expect(await walletBalance()).toBe(0); // reserved

    await request(http)
      .post(`/sandbox-gateway/payments/${declined.body.providerPaymentId}/pay`)
      .send({ cardNumber: '4000000000000002' })
      .expect(200);
    expect(await walletBalance()).toBe(750); // given back

    const retry = await request(http).post(`/bookings/${id}/checkout`).set(auth(customer)).set(key()).send({ useWallet: true }).expect(200);
    await request(http)
      .post(`/sandbox-gateway/payments/${retry.body.providerPaymentId}/pay`)
      .send({ cardNumber: '4111111111111111' })
      .expect(200);
    const booking = await request(http).get(`/bookings/${id}`).set(auth(customer)).expect(200);
    expect(booking.body.status).toBe('CONFIRMED');
    expect(await walletBalance()).toBe(0);
    await expectLedgerBalanced();
  });

  it('splits refunds between card and wallet and claws back cashback proportionally', async () => {
    // The first booking (SAR 150) earned SAR 7.50 cashback. Refund SAR 50 of it as store credit.
    const partial = await request(http)
      .post(`/admin/bookings/${firstBooking}/refunds`)
      .set(auth(admin))
      .set(key())
      .send({ amountHalalas: 5_000, destination: 'WALLET', reason: 'Late arrival' })
      .expect(201);
    // SAR 50 credited to the wallet, a third of the 750 cashback (250) taken back.
    expect(partial.body).toMatchObject({ toWalletHalalas: 5_000, toCardHalalas: 0, cashbackClawback: 250 });
    expect(await walletBalance()).toBe(4_750);

    const rest = await request(http)
      .post(`/admin/bookings/${firstBooking}/refunds`)
      .set(auth(admin))
      .set(key())
      .send({ amountHalalas: 10_000, destination: 'ORIGINAL_METHOD', reason: 'Customer cancelled' })
      .expect(201);
    expect(rest.body).toMatchObject({ toCardHalalas: 10_000, toWalletHalalas: 0, cashbackClawback: 500 });
    expect(await walletBalance()).toBe(4_250);

    const booking = await request(http).get(`/bookings/${firstBooking}`).set(auth(customer)).expect(200);
    expect(booking.body.status).toBe('REFUNDED');
    await request(http)
      .post(`/admin/bookings/${firstBooking}/refunds`)
      .set(auth(admin))
      .set(key())
      .send({ amountHalalas: 1, destination: 'WALLET', reason: 'Too much' })
      .expect(400);
    await expectLedgerBalanced();
  });

  it('never lets two simultaneous checkouts spend the same wallet balance', async () => {
    const balance = await walletBalance(); // 4,250
    const [a, b] = [await book('AC cleaning'), await book('AC cleaning')];
    const results = await Promise.all(
      [a, b].map((id) => request(http).post(`/bookings/${id}/checkout`).set(auth(customer)).set(key()).send({ useWallet: true })),
    );
    const applied = results.reduce((sum, r) => sum + r.body.walletAppliedHalalas, 0);
    expect(applied).toBe(balance); // all of it, once, and not a halala more
    expect(await walletBalance()).toBe(0);
    await expectLedgerBalanced();
  });

  it('keeps admin endpoints away from customers', async () => {
    await request(http).get('/admin/bookings').set(auth(customer)).expect(403);
    await request(http).get('/admin/bookings').expect(401);
  });
});
