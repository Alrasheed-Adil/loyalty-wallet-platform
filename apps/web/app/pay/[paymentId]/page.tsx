'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorNote } from '@/components/ui';
import { api } from '@/lib/api';
import { money } from '@/lib/format';

interface GatewayPayment {
  providerPaymentId: string;
  bookingId: string;
  amountHalalas: number;
  status: string;
  description: string;
  testCards: { success: string; declined: string };
}

/** Stands in for a gateway's hosted payment page. In production this page belongs to the gateway, not to us. */
export default function SandboxPayPage() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const router = useRouter();
  const [payment, setPayment] = useState<GatewayPayment | null>(null);
  const [card, setCard] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<GatewayPayment>(`/sandbox-gateway/payments/${paymentId}`)
      .then((p) => {
        setPayment(p);
        setCard(p.testCards.success);
      })
      .catch((e) => setError(e.message));
  }, [paymentId]);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ status: string; bookingId: string }>(`/sandbox-gateway/payments/${paymentId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ cardNumber: card.replace(/\s/g, '') }),
      });
      if (res.status === 'paid') router.push('/bookings?paid=1');
      else setDeclined(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-4 rounded-xl bg-amber-50 px-4 py-2 text-center text-xs font-semibold uppercase tracking-wider text-amber-800">
        Sandbox payment page · no real money
      </div>
      <div className="card space-y-5">
        {payment && (
          <div className="text-center">
            <p className="text-sm text-slate-500">{payment.description}</p>
            <p className="mt-1 text-3xl font-bold">{money(payment.amountHalalas)}</p>
          </div>
        )}
        {declined ? (
          <div className="space-y-4 text-center">
            <p className="font-semibold text-red-700">Your card was declined.</p>
            <p className="text-sm text-slate-500">Any wallet amount you used has been returned. You can try again from your bookings.</p>
            <button className="btn-primary w-full" onClick={() => router.push(`/bookings/${payment?.bookingId}/checkout`)}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <div>
              <label className="label" htmlFor="card">Card number</label>
              <input id="card" className="input font-mono tracking-wider" value={card} onChange={(e) => setCard(e.target.value)} inputMode="numeric" />
              {payment && (
                <p className="mt-2 text-xs text-slate-500">
                  Test cards: <button className="font-mono underline" onClick={() => setCard(payment.testCards.success)}>{payment.testCards.success}</button> succeeds,{' '}
                  <button className="font-mono underline" onClick={() => setCard(payment.testCards.declined)}>{payment.testCards.declined}</button> is declined.
                </p>
              )}
            </div>
            <ErrorNote message={error} />
            <button className="btn-primary w-full" onClick={pay} disabled={busy || !payment || payment.status !== 'INITIATED'}>
              {busy ? 'Processing…' : 'Pay now'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
