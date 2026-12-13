'use client';

import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { ErrorNote, PageTitle, RequireAuth } from '@/components/ui';
import { api, Booking, Service } from '@/lib/api';
import { money } from '@/lib/format';

function tomorrowAt9() {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  d.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00`;
}

export default function BookPage() {
  const { serviceId } = useParams<{ serviceId: string }>();
  const router = useRouter();
  const [service, setService] = useState<Service | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Service[]>('/services')
      .then((list) => setService(list.find((s) => s.id === serviceId) ?? null))
      .catch((e) => setError(e.message));
  }, [serviceId]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const booking = await api<Booking>('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          serviceId,
          scheduledAt: new Date(String(form.get('scheduledAt'))).toISOString(),
          address: form.get('address'),
        }),
      });
      router.push(`/bookings/${booking.id}/checkout`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <RequireAuth>
      <div className="mx-auto max-w-lg">
        <PageTitle title={service ? `Book: ${service.name}` : 'Book a service'} subtitle={service ? `${money(service.priceHalalas)} · ${service.durationMinutes / 60} h` : undefined} />
        <form onSubmit={onSubmit} className="card space-y-4">
          <div>
            <label className="label" htmlFor="scheduledAt">Date and time</label>
            <input className="input" id="scheduledAt" name="scheduledAt" type="datetime-local" defaultValue={tomorrowAt9()} required />
          </div>
          <div>
            <label className="label" htmlFor="address">Address</label>
            <input className="input" id="address" name="address" placeholder="Building, street, district" minLength={5} required />
          </div>
          <ErrorNote message={error} />
          <button className="btn-primary w-full" disabled={busy || !service}>
            Continue to payment
          </button>
        </form>
      </div>
    </RequireAuth>
  );
}
