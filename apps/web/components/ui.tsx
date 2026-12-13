'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Role } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { STATUS_LABEL } from '@/lib/format';

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS_LABEL[status] ?? { label: status, className: 'bg-slate-100 text-slate-700' };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.className}`}>{s.label}</span>;
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{message}</p>;
}

/** Client-side gate for signed-in pages. The API enforces the same rules; this only avoids showing empty screens. */
export function RequireAuth({ role, children }: { role?: Role; children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (ready && !user) router.replace('/login');
  }, [ready, user, router]);

  if (!ready || !user) return <p className="py-20 text-center text-slate-500">Loading…</p>;
  if (role && user.role !== role) return <p className="py-20 text-center text-slate-500">You don&apos;t have access to this page.</p>;
  return <>{children}</>;
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-slate-500">{subtitle}</p>}
    </div>
  );
}
