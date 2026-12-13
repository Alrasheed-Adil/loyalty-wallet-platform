import type { Booking, Payment } from './api/types';
import { paymentOutcome, pollUntil } from './payment';

function booking(status: Booking['status'], payments: Array<Pick<Payment, 'providerPaymentId' | 'status'>> = []): Booking {
  return {
    id: 'b1',
    status,
    scheduledAt: '2027-01-10T09:00:00.000Z',
    address: 'Al Olaya, Riyadh',
    totalHalalas: 15000,
    walletAppliedHalalas: 0,
    cardHalalas: 15000,
    refundedHalalas: 0,
    cashbackHalalas: 0,
    createdAt: '2026-12-13T10:00:00.000Z',
    service: { id: 's1', name: 'Deep cleaning', description: '', durationMinutes: 180, priceHalalas: 15000 },
    payments: payments.map((p, i) => ({ id: `p${i}`, amountHalalas: 15000, createdAt: '2026-12-13T10:00:00.000Z', ...p })),
    refunds: [],
  };
}

describe('paymentOutcome', () => {
  it('is paid once the booking is confirmed', () => {
    expect(paymentOutcome(booking('CONFIRMED', [{ providerPaymentId: 'pay_1', status: 'PAID' }]), 'pay_1')).toBe('paid');
  });

  it('is declined when the gateway failed this payment', () => {
    expect(paymentOutcome(booking('PENDING_PAYMENT', [{ providerPaymentId: 'pay_1', status: 'FAILED' }]), 'pay_1')).toBe('declined');
  });

  it('ignores earlier failed attempts and waits for the current one', () => {
    const b = booking('PENDING_PAYMENT', [
      { providerPaymentId: 'pay_old', status: 'FAILED' },
      { providerPaymentId: 'pay_new', status: 'INITIATED' },
    ]);
    expect(paymentOutcome(b, 'pay_new')).toBe('pending');
  });
});

describe('pollUntil', () => {
  /** A fake clock: sleeping advances time instantly. */
  function clock() {
    let t = 0;
    return { now: () => t, sleep: async (ms: number) => void (t += ms) };
  }

  it('stops as soon as the condition holds', async () => {
    const load = jest.fn().mockResolvedValueOnce('PENDING').mockResolvedValueOnce('PENDING').mockResolvedValueOnce('CONFIRMED');
    const result = await pollUntil(load, (s) => s === 'CONFIRMED', { ...clock(), intervalMs: 1000 });

    expect(result).toEqual({ value: 'CONFIRMED', done: true });
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('keeps polling through a failed request', async () => {
    const load = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('CONFIRMED');
    const result = await pollUntil(load, (s) => s === 'CONFIRMED', clock());

    expect(result.done).toBe(true);
  });

  it('gives up at the timeout and returns the last value', async () => {
    const load = jest.fn().mockResolvedValue('PENDING');
    const result = await pollUntil(load, () => false, { ...clock(), intervalMs: 2000, timeoutMs: 10_000 });

    expect(result).toEqual({ value: 'PENDING', done: false });
    expect(load).toHaveBeenCalledTimes(6); // t = 0, 2, 4, 6, 8, 10 s
  });

  it('stops when the caller cancels', async () => {
    let cancelled = false;
    const load = jest.fn(async () => {
      cancelled = true;
      return 'PENDING';
    });
    const result = await pollUntil(load, () => false, { ...clock(), isCancelled: () => cancelled });

    expect(result.done).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
