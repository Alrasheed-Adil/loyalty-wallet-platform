'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ErrorNote, PageTitle, RequireAuth, StatusBadge } from '@/components/ui';
import { api, Booking } from '@/lib/api';
import { dateTime, money } from '@/lib/format';

interface Rule {
  percentBps: number;
  maxPerBookingHalalas: number;
  active: boolean;
  name: string;
}
interface TrialBalance {
  accounts: { type: string; balanceHalalas: number }[];
  totalHalalas: number;
}

const REFUNDABLE = ['CONFIRMED', 'COMPLETED', 'PARTIALLY_REFUNDED'];

export default function AdminPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rule, setRule] = useState<Rule | null>(null);
  const [trial, setTrial] = useState<TrialBalance | null>(null);
  const [refunding, setRefunding] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([api<Booking[]>('/admin/bookings'), api<Rule | null>('/admin/cashback-rule'), api<TrialBalance>('/admin/ledger/trial-balance')])
      .then(([b, r, t]) => {
        setBookings(b);
        setRule(r);
        setTrial(t);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(load, [load]);

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function saveRule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await act(() =>
      api('/admin/cashback-rule', {
        method: 'PUT',
        body: JSON.stringify({
          percentBps: Math.round(Number(f.get('percent')) * 100),
          maxPerBookingHalalas: Math.round(Number(f.get('max')) * 100),
          active: f.get('active') === 'on',
        }),
      }),
    );
  }

  return (
    <RequireAuth role="ADMIN">
      <PageTitle title="Operations" subtitle="Complete jobs, issue refunds and tune cashback." />
      <ErrorNote message={error} />

      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <form onSubmit={saveRule} className="card space-y-4" key={rule?.name ?? 'none'}>
          <h2 className="font-semibold">Cashback rule</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor="percent">Percent</label>
              <input className="input" id="percent" name="percent" type="number" step="0.01" min="0" max="50" defaultValue={(rule?.percentBps ?? 500) / 100} />
            </div>
            <div>
              <label className="label" htmlFor="max">Max per booking (SAR)</label>
              <input className="input" id="max" name="max" type="number" step="0.01" min="0" defaultValue={(rule?.maxPerBookingHalalas ?? 2500) / 100} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={rule?.active ?? true} className="accent-brand-600" /> Active
          </label>
          <button className="btn-primary">Save rule</button>
        </form>

        <div className="card">
          <h2 className="mb-1 font-semibold">Ledger trial balance</h2>
          <p className="mb-4 text-sm text-slate-500">Every entry balances, so the accounts must always sum to zero.</p>
          <ul className="space-y-2 text-sm">
            {trial?.accounts.map((a) => (
              <li key={a.type} className="flex justify-between">
                <span className="font-mono text-xs text-slate-600">{a.type}</span>
                <span>{money(a.balanceHalalas)}</span>
              </li>
            ))}
          </ul>
          {trial && (
            <p className={`mt-4 border-t pt-3 text-sm font-semibold ${trial.totalHalalas === 0 ? 'text-brand-700' : 'text-red-700'}`}>
              Total {money(trial.totalHalalas)} {trial.totalHalalas === 0 ? '✓ balanced' : '✗ out of balance'}
            </p>
          )}
        </div>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Service</th>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bookings.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3">{b.user?.name}<div className="text-xs text-slate-500">{b.user?.email}</div></td>
                <td className="px-4 py-3">{b.service.name}</td>
                <td className="px-4 py-3 whitespace-nowrap">{dateTime(b.scheduledAt)}</td>
                <td className="px-4 py-3">
                  {money(b.totalHalalas)}
                  {b.refundedHalalas > 0 && <div className="text-xs text-violet-700">−{money(b.refundedHalalas)} refunded</div>}
                </td>
                <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {b.status === 'CONFIRMED' && (
                    <button className="btn-ghost mr-2" onClick={() => act(() => api(`/admin/bookings/${b.id}/complete`, { method: 'POST' }))}>
                      Complete
                    </button>
                  )}
                  {REFUNDABLE.includes(b.status) && (
                    <button className="btn-ghost" onClick={() => setRefunding(b)}>Refund</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {refunding && (
        <RefundDialog
          booking={refunding}
          onClose={() => setRefunding(null)}
          onDone={() => {
            setRefunding(null);
            load();
          }}
        />
      )}
    </RequireAuth>
  );
}

function RefundDialog({ booking, onClose, onDone }: { booking: Booking; onClose: () => void; onDone: () => void }) {
  const remaining = booking.totalHalalas - booking.refundedHalalas;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/bookings/${booking.id}/refunds`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          amountHalalas: Math.round(Number(f.get('amount')) * 100),
          destination: f.get('destination'),
          reason: f.get('reason'),
        }),
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-20 grid place-items-center bg-slate-900/40 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="card w-full max-w-md space-y-4">
        <h2 className="text-lg font-semibold">Refund {booking.service.name}</h2>
        <p className="text-sm text-slate-500">Up to {money(remaining)} can still be refunded. Cashback already paid is taken back in proportion.</p>
        <div>
          <label className="label" htmlFor="amount">Amount (SAR)</label>
          <input className="input" id="amount" name="amount" type="number" step="0.01" min="0.01" max={remaining / 100} defaultValue={remaining / 100} required />
        </div>
        <div>
          <label className="label" htmlFor="destination">Refund to</label>
          <select className="input" id="destination" name="destination" defaultValue="ORIGINAL_METHOD">
            <option value="ORIGINAL_METHOD">Original payment method (card first)</option>
            <option value="WALLET">Wallet (instant store credit)</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="reason">Reason</label>
          <input className="input" id="reason" name="reason" required minLength={3} placeholder="e.g. Technician arrived late" />
        </div>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>Issue refund</button>
        </div>
      </form>
    </div>
  );
}
