import { createHmac, timingSafeEqual } from 'crypto';

export const SIGNATURE_HEADER = 'x-signature';
export const TIMESTAMP_HEADER = 'x-timestamp';
const MAX_AGE_SECONDS = 300;

/** The gateway signs `${timestamp}.${rawBody}` with the shared secret (HMAC-SHA256, hex). */
export function sign(rawBody: string, timestamp: number, secret: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

/**
 * Rejects forged events (bad signature) and replayed ones (timestamp older than 5 minutes).
 * Uses a constant-time comparison so the signature can't be guessed byte by byte from response times.
 */
export function verify(rawBody: string, signature: string | undefined, timestamp: string | undefined, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!signature || !timestamp) return false;
  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSeconds - ts) > MAX_AGE_SECONDS) return false;
  const expected = Buffer.from(sign(rawBody, ts, secret), 'hex');
  const given = Buffer.from(signature, 'hex');
  return expected.length === given.length && timingSafeEqual(expected, given);
}
