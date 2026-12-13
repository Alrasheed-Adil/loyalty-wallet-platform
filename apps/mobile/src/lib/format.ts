import type { BookingStatus, LedgerEntryType } from './api/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** "Mon 14 Dec", in the device's time zone. */
export function formatDay(date: Date): string {
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** "14 Dec 2026, 09:00", in the device's time zone. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export type Tone = 'warning' | 'info' | 'success' | 'neutral' | 'accent';

export const STATUS_META: Record<BookingStatus, { label: string; tone: Tone }> = {
  PENDING_PAYMENT: { label: 'Awaiting payment', tone: 'warning' },
  CONFIRMED: { label: 'Confirmed', tone: 'info' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  PARTIALLY_REFUNDED: { label: 'Partly refunded', tone: 'accent' },
  REFUNDED: { label: 'Refunded', tone: 'accent' },
};

const ENTRY_LABEL: Record<LedgerEntryType, string> = {
  WALLET_PAYMENT: 'Paid from wallet',
  WALLET_PAYMENT_REVERSAL: 'Returned to wallet',
  CASHBACK_EARNED: 'Cashback earned',
  CASHBACK_CLAWBACK: 'Cashback reversed',
  REFUND_TO_WALLET: 'Refund',
};

/** Falls back to the raw type, so a ledger entry type added to the API later still shows something sensible. */
export function entryLabel(type: string): string {
  return (ENTRY_LABEL as Record<string, string | undefined>)[type] ?? type;
}
