'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, User } from './api';

interface AuthState {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem('lwp_token')) return setReady(true);
    api<User>('/auth/me')
      .then(setUser)
      .catch(() => localStorage.removeItem('lwp_token'))
      .finally(() => setReady(true));
  }, []);

  const start = useCallback((session: { accessToken: string; user: User }) => {
    localStorage.setItem('lwp_token', session.accessToken);
    setUser(session.user);
    return session.user;
  }, []);

  const value: AuthState = {
    user,
    ready,
    login: async (email, password) =>
      start(await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })),
    register: async (name, email, password) =>
      start(await api('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) })),
    logout: () => {
      localStorage.removeItem('lwp_token');
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
