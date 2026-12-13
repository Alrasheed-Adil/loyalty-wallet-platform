'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

export function Nav() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();

  const link = (href: string, label: string) => (
    <Link
      href={href}
      className={`rounded-lg px-3 py-2 text-sm font-medium ${path.startsWith(href) && href !== '/' ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:text-ink'}`}
    >
      {label}
    </Link>
  );

  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center gap-2 px-6 py-3">
        <Link href="/" className="mr-4 flex items-center gap-2 font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">L</span>
          Loyalty Wallet
        </Link>
        {user && link('/bookings', 'My bookings')}
        {user && link('/wallet', 'Wallet')}
        {user?.role === 'ADMIN' && link('/admin', 'Admin')}
        <div className="ml-auto flex items-center gap-3">
          {user ? (
            <>
              <span className="hidden text-sm text-slate-500 sm:inline">{user.name}</span>
              <button
                className="btn-ghost"
                onClick={() => {
                  logout();
                  router.push('/');
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost">
                Log in
              </Link>
              <Link href="/register" className="btn-primary">
                Create account
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
