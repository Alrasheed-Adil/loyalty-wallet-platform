'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ErrorNote, PageTitle, RequireAuth, StatusBadge } from '@/components/ui';
import { api, Booking } from '@/lib/api';
import { dateTime, money } from '@/lib/format';

export default function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justPaid, setJustPaid] = useState(false);

  const load = useCallback(() => {
    api<Booking[]>('/bookings').then(setBookings).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    setJustPaid(new URLSearchParams(window.location.search).has('paid'));
    load();
  }, [load]);

  async function cancel(id: string) {
    try {
      await api(`/bookings/${id}/cancel`, { method: 'POST' });
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <RequireAuth>
      <PageTitle title="My bookings" />
      {justPaid && (
        <p className="mb-6 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-700">
          Payment received, your booking is confirmed. Cashback is added to your wallet once the job is completed.
        </p>
      )}
      <ErrorNote message={error} />
      {bookings?.length === 0 && (
        <div className="card text-center text-slate-500">
          No bookings yet. <Link href="/" className="font-semibold text-brand-700">Book a service</Link>
        </div>
      )}
      <div className="space-y-4">
        {bookings?.map((b) => (
          <article key={b.id} className="card flex flex-wrap items-center gap-4">
            <div className="min-w-48 flex-1">
              <div className="flex items-center gap-3">
                <h2 className="font-semibold">{b.service.name}</h2>
                <StatusBadge status={b.status} />
              </div>
              <p className="mt-1 text-sm text-slate-500">{dateTime(b.scheduledAt)} · {b.address}</p>
              {(b.cashbackHalalas > 0 || b.refundedHalalas > 0) && (
                <p className="mt-1 text-sm text-slate-500">
                  {b.cashbackHalalas > 0 && <>Cashback {money(b.cashbackHalalas)}. </>}
                  {b.refundedHalalas > 0 && <>Refunded {money(b.refundedHalalas)}.</>}
                </p>
              )}
            </div>
            <span className="text-lg font-bold">{money(b.totalHalalas)}</span>
            {b.status === 'PENDING_PAYMENT' && (
              <div className="flex gap-2">
                <button className="btn-ghost" onClick={() => cancel(b.id)}>Cancel</button>
                <Link href={`/bookings/${b.id}/checkout`} className="btn-primary">Pay</Link>
              </div>
            )}
          </article>
        ))}
      </div>
    </RequireAuth>
  );
}
