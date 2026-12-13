'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ErrorNote } from '@/components/ui';
import { api, Service } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money } from '@/lib/format';

export default function Home() {
  const { user } = useAuth();
  const [services, setServices] = useState<Service[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Service[]>('/services').then(setServices).catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <section className="mb-12 rounded-3xl bg-gradient-to-br from-brand-600 to-brand-700 px-8 py-12 text-white">
        <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-brand-100">Home services</p>
        <h1 className="max-w-2xl text-4xl font-bold leading-tight">Book a cleaner in a minute. Earn 5% back in your wallet.</h1>
        <p className="mt-4 max-w-xl text-brand-50">
          Pay by card, by wallet, or both. Cashback lands in your wallet when the job is done, and you can spend it on your next booking.
        </p>
      </section>

      <ErrorNote message={error} />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {services.map((s) => (
          <article key={s.id} className="card flex flex-col">
            <h2 className="font-semibold">{s.name}</h2>
            <p className="mt-1 flex-1 text-sm text-slate-500">{s.description}</p>
            <p className="mt-4 text-xs text-slate-500">{s.durationMinutes / 60} h</p>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-lg font-bold">{money(s.priceHalalas)}</span>
              <Link href={user ? `/book/${s.id}` : '/login'} className="btn-primary">
                Book
              </Link>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
