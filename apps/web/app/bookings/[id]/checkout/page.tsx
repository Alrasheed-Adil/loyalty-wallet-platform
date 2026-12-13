'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorNote, PageTitle, RequireAuth } from '@/components/ui';
import { api, Booking, CheckoutResult } from '@/lib/api';
import { dateTime, money } from '@/lib/format';

export default function CheckoutPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [balance, setBalance] = useState(0);
  const [useWallet, setUseWallet] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api<Booking>(`/bookings/${id}`), api<{ balanceHalalas: number }>('/wallet')])
      .then(([b, w]) => {
        setBooking(b);
        setBalance(w.balanceHalalas);
        setUseWallet(w.balanceHalalas > 0);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  if (!booking) return <RequireAuth><ErrorNote message={error} /></RequireAuth>;

  const fromWallet = useWallet ? Math.min(balance, booking.totalHalalas) : 0;
  const byCard = booking.totalHalalas - fromWallet;

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const result = await api<CheckoutResult>(`/bookings/${id}/checkout`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({ useWallet }),
      });
      if (result.providerPaymentId) router.push(`/pay/${result.providerPaymentId}`);
      else router.push('/bookings?paid=1');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <RequireAuth>
      <div className="mx-auto max-w-lg">
        <PageTitle title="Checkout" subtitle={`${booking.service.name} · ${dateTime(booking.scheduledAt)}`} />
        <div className="card space-y-5">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Service total</dt><dd className="font-semibold">{money(booking.totalHalalas)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Wallet balance</dt><dd>{money(balance)}</dd></div>
          </dl>

          <label className={`flex items-center gap-3 rounded-xl border p-4 ${balance === 0 ? 'opacity-50' : 'cursor-pointer'}`}>
            <input type="checkbox" checked={useWallet} disabled={balance === 0} onChange={(e) => setUseWallet(e.target.checked)} className="h-4 w-4 accent-brand-600" />
            <span className="text-sm">Use my wallet balance first</span>
          </label>

          <dl className="space-y-2 border-t border-slate-100 pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">From wallet</dt><dd>{money(fromWallet)}</dd></div>
            <div className="flex justify-between text-base"><dt className="font-semibold">To pay by card</dt><dd className="font-bold">{money(byCard)}</dd></div>
          </dl>

          <ErrorNote message={error} />
          <button className="btn-primary w-full" onClick={pay} disabled={busy || booking.status !== 'PENDING_PAYMENT'}>
            {byCard > 0 ? `Pay ${money(byCard)} by card` : 'Pay with wallet'}
          </button>
          {booking.status !== 'PENDING_PAYMENT' && <p className="text-center text-sm text-slate-500">This booking is already paid.</p>}
        </div>
      </div>
    </RequireAuth>
  );
}
