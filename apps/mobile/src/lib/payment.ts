import type { Booking } from './api/types';

export type PaymentOutcome = 'paid' | 'declined' | 'pending';

/**
 * Reads the result of a card payment from the booking. The app never decides this itself: the API updates the
 * booking only after it has verified the gateway's signed webhook.
 */
export function paymentOutcome(booking: Booking, providerPaymentId: string): PaymentOutcome {
  const payment = booking.payments.find((p) => p.providerPaymentId === providerPaymentId);
  if (payment?.status === 'PAID' || booking.status === 'CONFIRMED') return 'paid';
  if (payment?.status === 'FAILED' || payment?.status === 'CANCELLED') return 'declined';
  return 'pending';
}

export interface PollOptions {
  intervalMs?: number;
  timeoutMs?: number;
  /** Lets a screen stop polling when it unmounts. */
  isCancelled?: () => boolean;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Calls `load` until `isDone` returns true, time runs out, or the caller cancels, and returns the last value seen.
 * Failed requests are retried rather than thrown: on a phone a single dropped request shouldn't end the wait.
 */
export async function pollUntil<T>(
  load: () => Promise<T>,
  isDone: (value: T) => boolean,
  { intervalMs = 2000, timeoutMs = 60_000, isCancelled = () => false, sleep = realSleep, now = Date.now }: PollOptions = {},
): Promise<{ value: T | undefined; done: boolean }> {
  const deadline = now() + timeoutMs;
  let value: T | undefined;
  for (;;) {
    if (isCancelled()) return { value, done: false };
    try {
      value = await load();
      if (isDone(value)) return { value, done: true };
    } catch {
      // try again on the next tick
    }
    if (now() + intervalMs > deadline || isCancelled()) return { value, done: false };
    await sleep(intervalMs);
  }
}
