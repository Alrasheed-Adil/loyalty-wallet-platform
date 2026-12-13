'use client';

import { useEffect, useState } from 'react';
import { ErrorNote, PageTitle, RequireAuth } from '@/components/ui';
import { api, WalletTx } from '@/lib/api';
import { dateTime, ENTRY_LABEL, money } from '@/lib/format';

export default function WalletPage() {
  const [data, setData] = useState<{ balanceHalalas: number; transactions: WalletTx[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ balanceHalalas: number; transactions: WalletTx[] }>('/wallet').then(setData).catch((e) => setError(e.message));
  }, []);

  return (
    <RequireAuth>
      <PageTitle title="Wallet" subtitle="Cashback and refunds you can spend on your next booking." />
      <ErrorNote message={error} />
      {data && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card bg-gradient-to-br from-brand-600 to-brand-700 text-white">
            <p className="text-sm text-brand-100">Available balance</p>
            <p className="mt-2 text-4xl font-bold">{money(data.balanceHalalas)}</p>
          </div>
          <div className="card lg:col-span-2">
            <h2 className="mb-4 font-semibold">Activity</h2>
            {data.transactions.length === 0 && <p className="text-sm text-slate-500">No activity yet. Complete a booking to earn cashback.</p>}
            <ul className="divide-y divide-slate-100">
              {data.transactions.map((t) => (
                <li key={t.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium">{ENTRY_LABEL[t.type] ?? t.type}</p>
                    <p className="text-xs text-slate-500">{dateTime(t.createdAt)}</p>
                  </div>
                  <span className={`font-semibold ${t.amountHalalas > 0 ? 'text-brand-700' : 'text-slate-700'}`}>
                    {t.amountHalalas > 0 ? '+' : '−'}
                    {money(Math.abs(t.amountHalalas))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </RequireAuth>
  );
}
