/**
 * Response shapes of the NestJS API (apps/api). Money is always an integer number of halalas
 * (1 SAR = 100 halalas), exactly as the API stores it, so the app never does floating-point maths on money.
 */

export type Role = 'CUSTOMER' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface Session {
  accessToken: string;
  user: User;
}

export interface Service {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceHalalas: number;
}

export type BookingStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type PaymentStatus = 'INITIATED' | 'PAID' | 'FAILED' | 'CANCELLED';

export interface Payment {
  id: string;
  providerPaymentId: string;
  amountHalalas: number;
  status: PaymentStatus;
  createdAt: string;
}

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
  payments: Payment[];
  refunds: Refund[];
}

export interface CheckoutResult {
  bookingId: string;
  status: BookingStatus;
  walletAppliedHalalas: number;
  cardHalalas: number;
  /** Present only when part of the total goes to the card: the customer then pays on the gateway's page. */
  providerPaymentId?: string;
  checkoutUrl?: string;
}

export type LedgerEntryType =
  | 'WALLET_PAYMENT'
  | 'WALLET_PAYMENT_REVERSAL'
  | 'CASHBACK_EARNED'
  | 'CASHBACK_CLAWBACK'
  | 'REFUND_TO_WALLET';

export interface WalletTransaction {
  id: string;
  /** Positive is money into the wallet, negative is money out. */
  amountHalalas: number;
  type: LedgerEntryType;
  description: string;
  bookingId: string | null;
  createdAt: string;
}

export interface Wallet {
  balanceHalalas: number;
  transactions: WalletTransaction[];
}

export interface NewBooking {
  serviceId: string;
  /** ISO 8601 timestamp; the API rejects times in the past. */
  scheduledAt: string;
  address: string;
}
