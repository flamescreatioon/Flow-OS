'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getOutboxRuntime } from '@/lib/outbox/runtime';
import type { OutboxEntry } from '@/lib/outbox/types';
import { useSession } from '@/features/auth/session-context';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';

/** How often an unresolved queue is retried while the tab is open. */
const RETRY_INTERVAL_MS = 20_000;

export interface OutboxContextValue {
  /** Operations captured on this device that the server has not confirmed. */
  pending: OutboxEntry[];
  pendingCount: number;
  blockedCount: number;
  rejectedCount: number;
  /** `memory` means queued work will not survive a reload. */
  storage: 'indexeddb' | 'memory';
  online: boolean;
  lastSyncedAt: string | null;
  syncing: boolean;
  flushNow: () => Promise<void>;
  resumeBlocked: () => Promise<void>;
  dismiss: (operationId: string) => Promise<void>;
}

const OutboxContext = createContext<OutboxContextValue | null>(null);

function readOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

/**
 * Owns the sync lifecycle for the authenticated shell: initial drain, retry
 * while work is outstanding, resume when the connection returns, and clearing
 * the queue when the user signs out (ADR 0034 security requirement).
 */
export function OutboxProvider({ children }: { children: React.ReactNode }) {
  const { status, user } = useSession();
  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id ?? null;

  const [pending, setPending] = useState<OutboxEntry[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [online, setOnline] = useState(readOnline);
  const [syncing, setSyncing] = useState(false);

  const { store, dispatcher, storage } = useMemo(() => getOutboxRuntime(), []);
  const activeUserId = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (!organizationId) {
      setPending([]);
      setLastSyncedAt(await store.lastSyncedAt());
      return;
    }
    const entries = await store.list(organizationId);
    setPending(entries.filter((entry) => entry.status !== 'applied'));
    setLastSyncedAt(await store.lastSyncedAt());
  }, [organizationId, store]);

  const flushNow = useCallback(async () => {
    if (!organizationId) return;
    setSyncing(true);
    try {
      await dispatcher.flush(organizationId);
    } finally {
      setSyncing(false);
      await refresh();
    }
  }, [dispatcher, organizationId, refresh]);

  // Sign-out clears the local queue: the device must not retain one tenant's
  // business writes after the session ends. A different user signing in on the
  // same browser inherits nothing.
  useEffect(() => {
    // The session starts in `loading`; only a confirmed sign-out may clear the
    // queue, otherwise a page reload would discard queued work.
    if (status === 'loading') return;

    if (status === 'unauthenticated') {
      activeUserId.current = null;
      void store.clear().then(refresh);
      return;
    }

    if (activeUserId.current !== null && activeUserId.current !== user?.id) {
      void store.clear().then(refresh);
    }
    activeUserId.current = user?.id ?? null;
  }, [status, user?.id, store, refresh]);

  useEffect(() => {
    let cancelled = false;
    const load = (): void => {
      if (!cancelled) void refresh();
    };

    // Read through the queue, then keep following it while the shell is mounted.
    void Promise.resolve().then(load);
    const unsubscribe = store.subscribe(load);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [store, refresh]);

  // Drain on open, on reconnect, and on returning to the tab.
  useEffect(() => {
    if (status !== 'authenticated' || !organizationId) return;
    const timer = window.setTimeout(() => {
      void flushNow();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [status, organizationId, flushNow]);

  useEffect(() => {
    function handleOnline(): void {
      setOnline(true);
      void flushNow();
    }
    function handleOffline(): void {
      setOnline(false);
    }
    function handleVisibility(): void {
      if (document.visibilityState === 'visible') void flushNow();
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flushNow]);

  // Retry only while something is unresolved, and never while the queue is
  // blocked: a signed-out session would just re-block every operation.
  const hasOutstanding = pending.some(
    (entry) => entry.status === 'pending' || entry.status === 'retryable_failure',
  );
  const blockedCount = pending.filter((entry) => entry.status === 'blocked').length;

  useEffect(() => {
    if (!hasOutstanding || blockedCount > 0 || !online) return;
    const timer = window.setInterval(() => {
      void flushNow();
    }, RETRY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [hasOutstanding, blockedCount, online, flushNow]);

  const resumeBlocked = useCallback(async () => {
    if (!organizationId) return;
    await dispatcher.resume(organizationId);
    await flushNow();
  }, [dispatcher, flushNow, organizationId]);

  const dismiss = useCallback(
    async (operationId: string) => {
      await store.dismiss(operationId);
      await refresh();
    },
    [store, refresh],
  );

  const value = useMemo<OutboxContextValue>(
    () => ({
      pending,
      pendingCount: pending.length,
      blockedCount,
      rejectedCount: pending.filter((entry) => entry.status === 'terminal_rejection').length,
      storage,
      online,
      lastSyncedAt,
      syncing,
      flushNow,
      resumeBlocked,
      dismiss,
    }),
    [
      pending,
      blockedCount,
      storage,
      online,
      lastSyncedAt,
      syncing,
      flushNow,
      resumeBlocked,
      dismiss,
    ],
  );

  return <OutboxContext.Provider value={value}>{children}</OutboxContext.Provider>;
}

export function useOutbox(): OutboxContextValue {
  const context = useContext(OutboxContext);
  if (!context) {
    throw new Error('useOutbox must be used within an OutboxProvider.');
  }
  return context;
}

/**
 * For components that must render outside the provider (and in isolation) but
 * still want to warn about unsent work when it exists.
 */
export function useOptionalOutbox(): OutboxContextValue | null {
  return useContext(OutboxContext);
}
