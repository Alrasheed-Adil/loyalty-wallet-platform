import { ApiError, createApiClient, NETWORK_ERROR_MESSAGE, type ApiClientOptions } from './client';

interface Call {
  url: string;
  init: RequestInit;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** A client wired to a fake fetch that records every call and answers with the queued responses. */
function setup(responses: Array<Response | Error>, overrides: Partial<ApiClientOptions> = {}) {
  const calls: Call[] = [];
  const fetchFn = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses.shift();
    if (!next) throw new Error('No response queued');
    if (next instanceof Error) throw next;
    return next;
  });
  let key = 0;
  const onUnauthorized = jest.fn();
  const client = createApiClient({
    baseUrl: 'http://api.test/',
    getToken: () => 'jwt-123',
    newIdempotencyKey: () => `key-${++key}`,
    onUnauthorized,
    fetchFn: fetchFn as unknown as typeof fetch,
    ...overrides,
  });
  const headersOf = (i: number) => (calls[i]?.init.headers ?? {}) as Record<string, string>;
  return { client, calls, headersOf, onUnauthorized };
}

describe('createApiClient', () => {
  it('sends the bearer token and parses the JSON body', async () => {
    const { client, calls, headersOf } = setup([jsonResponse(200, { balanceHalalas: 2500, transactions: [] })]);

    await expect(client.wallet()).resolves.toEqual({ balanceHalalas: 2500, transactions: [] });
    expect(calls[0]?.url).toBe('http://api.test/wallet');
    expect(calls[0]?.init.method).toBe('GET');
    expect(headersOf(0).Authorization).toBe('Bearer jwt-123');
  });

  it('leaves out the Authorization header when signed out', async () => {
    const { client, headersOf } = setup([jsonResponse(200, [])], { getToken: () => null });

    await client.services();
    expect(headersOf(0)).not.toHaveProperty('Authorization');
  });

  it('posts JSON bodies', async () => {
    const { client, calls, headersOf } = setup([jsonResponse(200, { accessToken: 't', user: {} })]);

    await client.login('sara@example.com', 'secret-pass');
    expect(calls[0]?.init.method).toBe('POST');
    expect(headersOf(0)['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ email: 'sara@example.com', password: 'secret-pass' });
  });

  it('sends a fresh Idempotency-Key on every checkout tap, and only on checkout', async () => {
    const result = { bookingId: 'b1', status: 'PENDING_PAYMENT', walletAppliedHalalas: 0, cardHalalas: 100 };
    const { client, calls, headersOf } = setup([jsonResponse(200, result), jsonResponse(200, result), jsonResponse(200, [])]);

    await client.checkout('b1', true);
    await client.checkout('b1', true);
    await client.bookings();

    expect(calls[0]?.url).toBe('http://api.test/bookings/b1/checkout');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ useWallet: true });
    expect(headersOf(0)['Idempotency-Key']).toBe('key-1');
    expect(headersOf(1)['Idempotency-Key']).toBe('key-2');
    expect(headersOf(2)).not.toHaveProperty('Idempotency-Key');
  });

  it('encodes ids in paths', async () => {
    const { client, calls } = setup([jsonResponse(200, {})]);

    await client.booking('a/b?c');
    expect(calls[0]?.url).toBe('http://api.test/bookings/a%2Fb%3Fc');
  });

  it('turns Nest validation errors into one readable message', async () => {
    const { client } = setup([
      jsonResponse(400, { statusCode: 400, message: ['address must be longer than or equal to 5 characters', 'scheduledAt must be a valid ISO 8601 date string'] }),
    ]);

    const error = await client.createBooking({ serviceId: 's', scheduledAt: 'x', address: 'a' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      message: 'address must be longer than or equal to 5 characters, scheduledAt must be a valid ISO 8601 date string',
    });
  });

  it('falls back to the status code when the error body is not JSON', async () => {
    const { client } = setup([new Response('<html>Bad gateway</html>', { status: 502 })]);

    await expect(client.services()).rejects.toMatchObject({ status: 502, message: 'Request failed (502)' });
  });

  it('reports an expired session on 401, but not a failed sign-in', async () => {
    const expired = setup([jsonResponse(401, { message: 'Unauthorized' })]);
    await expect(expired.client.bookings()).rejects.toMatchObject({ status: 401 });
    expect(expired.onUnauthorized).toHaveBeenCalledTimes(1);

    const signIn = setup([jsonResponse(401, { message: 'Invalid email or password' })], { getToken: () => null });
    await expect(signIn.client.login('a@b.co', 'wrong-password')).rejects.toMatchObject({ message: 'Invalid email or password' });
    expect(signIn.onUnauthorized).not.toHaveBeenCalled();
  });

  it('maps network failures to status 0 with a friendly message', async () => {
    const { client } = setup([new TypeError('Network request failed')]);

    await expect(client.wallet()).rejects.toMatchObject({ status: 0, message: NETWORK_ERROR_MESSAGE });
  });

  it('aborts requests that take longer than the timeout', async () => {
    jest.useFakeTimers();
    try {
      const fetchFn = jest.fn(
        (_url: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      );
      const client = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => null,
        newIdempotencyKey: () => 'k',
        fetchFn: fetchFn as unknown as typeof fetch,
        timeoutMs: 5000,
      });

      const pending = client.services();
      jest.advanceTimersByTime(5000);
      await expect(pending).rejects.toMatchObject({ status: 0 });
    } finally {
      jest.useRealTimers();
    }
  });
});
