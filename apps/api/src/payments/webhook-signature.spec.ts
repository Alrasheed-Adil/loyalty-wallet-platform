import { sign, verify } from './webhook-signature';

describe('webhook signature', () => {
  const secret = 'test-secret';
  const body = JSON.stringify({ id: 'evt_1', type: 'payment.paid' });
  const now = 1_800_000_000;

  it('accepts a correctly signed, fresh event', () => {
    expect(verify(body, sign(body, now, secret), String(now), secret, now)).toBe(true);
  });

  it('rejects a tampered body', () => {
    const sig = sign(body, now, secret);
    expect(verify(body.replace('paid', 'failed'), sig, String(now), secret, now)).toBe(false);
  });

  it('rejects the wrong secret', () => {
    expect(verify(body, sign(body, now, 'other'), String(now), secret, now)).toBe(false);
  });

  it('rejects a replayed event older than five minutes', () => {
    const old = now - 301;
    expect(verify(body, sign(body, old, secret), String(old), secret, now)).toBe(false);
  });

  it('rejects missing headers', () => {
    expect(verify(body, undefined, String(now), secret, now)).toBe(false);
    expect(verify(body, sign(body, now, secret), undefined, secret, now)).toBe(false);
  });
});
