import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type Session, type User } from '@/lib/api';
import { session } from '@/lib/session';

interface AuthState {
  user: User | null;
  /** False until the stored token has been checked, so the app doesn't flash the sign-in screen on launch. */
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (await session.restore()) {
          const me = await api.me();
          if (active) setUser(me);
        }
      } catch {
        // A rejected token (401) has already been cleared by the API client. On a network error the token is kept,
        // so the next launch can try again, and the customer sees sign-in for now.
      } finally {
        if (active) setReady(true);
      }
    })();
    const unsubscribe = session.onExpire(() => setUser(null));
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const start = useCallback(async ({ accessToken, user: signedIn }: Session) => {
    await session.save(accessToken);
    setUser(signedIn);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      signIn: async (email, password) => start(await api.login(email.trim(), password)),
      register: async (name, email, password) => start(await api.register(name.trim(), email.trim(), password)),
      signOut: async () => {
        await session.clear();
        setUser(null);
      },
    }),
    [user, ready, start],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
