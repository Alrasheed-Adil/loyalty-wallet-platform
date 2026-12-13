import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/lib/api';

export interface Resource<T> {
  data: T | undefined;
  error: string | null;
  /** First load, with nothing to show yet. */
  loading: boolean;
  /** Pull-to-refresh in progress, with the previous data still on screen. */
  refreshing: boolean;
  refresh: () => Promise<void>;
  reload: () => Promise<void>;
}

/**
 * Loads data for a screen and exposes the loading / error / refreshing states every list screen needs.
 * `load` must be stable (wrap it in useCallback). With `refetchOnFocus`, the data is refreshed whenever the
 * screen comes back into view, e.g. the bookings tab after paying.
 */
export function useResource<T>(load: () => Promise<T>, { refetchOnFocus = false } = {}): Resource<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const loaded = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent') => {
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const value = await load();
        if (!mounted.current) return;
        setData(value);
        setError(null);
        loaded.current = true;
      } catch (e) {
        if (mounted.current) setError(errorMessage(e));
      } finally {
        if (mounted.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [load],
  );

  useEffect(() => {
    void run('initial');
  }, [run]);

  useFocusEffect(
    useCallback(() => {
      // Skip the first focus: the effect above already loads on mount.
      if (refetchOnFocus && loaded.current) void run('silent');
    }, [refetchOnFocus, run]),
  );

  return {
    data,
    error,
    loading,
    refreshing,
    refresh: useCallback(() => run('refresh'), [run]),
    reload: useCallback(() => run('initial'), [run]),
  };
}
