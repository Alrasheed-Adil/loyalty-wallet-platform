const sar = new Intl.NumberFormat('en-SA', { style: 'currency', currency: 'SAR' });

export const money = (halalas: number) => sar.format(halalas / 100);

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

export const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  PENDING_PAYMENT: { label: 'Awaiting payment', className: 'bg-amber-100 text-amber-800' },
  CONFIRMED: { label: 'Confirmed', className: 'bg-sky-100 text-sky-800' },
  COMPLETED: { label: 'Completed', className: 'bg-brand-100 text-brand-700' },
  CANCELLED: { label: 'Cancelled', className: 'bg-slate-200 text-slate-700' },
  PARTIALLY_REFUNDED: { label: 'Partly refunded', className: 'bg-violet-100 text-violet-800' },
  REFUNDED: { label: 'Refunded', className: 'bg-violet-100 text-violet-800' },
};

export const ENTRY_LABEL: Record<string, string> = {
  WALLET_PAYMENT: 'Paid from wallet',
  WALLET_PAYMENT_REVERSAL: 'Returned to wallet',
  CASHBACK_EARNED: 'Cashback earned',
  CASHBACK_CLAWBACK: 'Cashback reversed',
  REFUND_TO_WALLET: 'Refund',
};
