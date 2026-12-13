import type { Booking, CheckoutResult, NewBooking, Service, Session, User, Wallet } from './types';

/** An API failure with a message that is safe to show to the customer. `status` is 0 when the server was never reached. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Read on every request, so signing in or out takes effect immediately. */
  getToken: () => string | null;
  /** Called on a 401 for an authenticated request, so the app can drop an expired session. */
  onUnauthorized?: () => void;
  /** Must return a new unique value on every call. */
  newIdempotencyKey: () => string;
  /** Injected so tests run without a network. Defaults to the global fetch. */
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  /** Sends a fresh Idempotency-Key, so a retried request can never charge the customer twice. */
  idempotent?: boolean;
}

const DEFAULT_TIMEOUT_MS = 15_000;
export const NETWORK_ERROR_MESSAGE = "Can't reach the server. Check your connection and try again.";

/** Nest validation errors arrive as `{ message: string[] }`, other errors as `{ message: string }`. */
function messageFrom(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const { message } = body as { message: unknown };
    if (Array.isArray(message) && message.length > 0) return message.join(', ');
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

function parseJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A small typed client for the endpoints the customer app uses. One method per endpoint, no generic `get(url)`. */
export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function request<T>(path: string, { method = 'GET', body, idempotent = false }: RequestOptions = {}): Promise<T> {
    const fetchFn = options.fetchFn ?? fetch;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = options.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (idempotent) headers['Idempotency-Key'] = options.newIdempotencyKey();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new ApiError(0, NETWORK_ERROR_MESSAGE);
    } finally {
      clearTimeout(timer);
    }

    const parsed = parseJson(await response.text());
    if (!response.ok) {
      // A 401 on sign-in just means wrong credentials; only an authenticated request means the session expired.
      if (response.status === 401 && token) options.onUnauthorized?.();
      throw new ApiError(response.status, messageFrom(parsed, `Request failed (${response.status})`));
    }
    return parsed as T;
  }

  const id = (value: string) => encodeURIComponent(value);

  return {
    login: (email: string, password: string) =>
      request<Session>('/auth/login', { method: 'POST', body: { email, password } }),
    register: (name: string, email: string, password: string) =>
      request<Session>('/auth/register', { method: 'POST', body: { name, email, password } }),
    me: () => request<User>('/auth/me'),

    services: () => request<Service[]>('/services'),

    createBooking: (input: NewBooking) => request<Booking>('/bookings', { method: 'POST', body: input }),
    bookings: () => request<Booking[]>('/bookings'),
    booking: (bookingId: string) => request<Booking>(`/bookings/${id(bookingId)}`),
    checkout: (bookingId: string, useWallet: boolean) =>
      request<CheckoutResult>(`/bookings/${id(bookingId)}/checkout`, {
        method: 'POST',
        body: { useWallet },
        idempotent: true,
      }),
    cancelBooking: (bookingId: string) => request<Booking>(`/bookings/${id(bookingId)}/cancel`, { method: 'POST' }),

    wallet: () => request<Wallet>('/wallet'),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
