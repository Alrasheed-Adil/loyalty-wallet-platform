export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function getToken(): string | null {
  return typeof window === 'undefined' ? null : localStorage.getItem('lwp_token');
}

/** Thin fetch wrapper: adds the bearer token, parses JSON, and turns API errors into readable messages. */
export async function api<T>(path: string, init: RequestInit & { idempotent?: boolean } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  // A new key per user action. If the network drops and the same action is retried, the API won't charge twice.
  if (init.idempotent) headers.set('Idempotency-Key', crypto.randomUUID());

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const message = Array.isArray(body?.message) ? body.message.join(', ') : (body?.message ?? res.statusText);
    throw new ApiError(res.status, message);
  }
  return body as T;
}

export type Role = 'CUSTOMER' | 'ADMIN';
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface Service {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceHalalas: number;
}

export type BookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

export interface Refund {
  id: string;
  amountHalalas: number;
  toCardHalalas: number;
  toWalletHalalas: number;
  cashbackClawback: number;
  reason: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  status: BookingStatus;
  scheduledAt: string;
  address: string;
  totalHalalas: number;
  walletAppliedHalalas: number;
  cardHalalas: number;
  refundedHalalas: number;
  cashbackHalalas: number;
  createdAt: string;
  service: Service;
  refunds: Refund[];
  user?: { email: string; name: string };
}

export interface CheckoutResult {
  bookingId: string;
  status: BookingStatus;
  walletAppliedHalalas: number;
  cardHalalas: number;
  providerPaymentId?: string;
  checkoutUrl?: string;
}

export interface WalletTx {
  id: string;
  amountHalalas: number;
  type: string;
  description: string;
  createdAt: string;
}
