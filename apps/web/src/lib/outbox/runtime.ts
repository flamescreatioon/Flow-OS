import { api } from '@/lib/api';
import { createDefaultAdapter, type OutboxAdapter } from './adapter';
import { createDispatcher, type OutboxDispatcher, type OutboxSender } from './dispatcher';
import { createOutboxStore, type OutboxStore } from './store';
import type { OutboxEntry } from './types';

export interface OutboxRuntime {
  store: OutboxStore;
  dispatcher: OutboxDispatcher;
  /** `memory` means the queue cannot survive a reload in this browser. */
  storage: 'indexeddb' | 'memory';
}

export interface OutboxRuntimeOptions {
  adapter?: OutboxAdapter;
  send?: OutboxSender;
  now?: () => number;
  isOnline?: () => boolean;
}

/**
 * The default transport. The stored operation ID is the `Idempotency-Key`, so
 * the server replays its original result instead of applying the write twice —
 * the guarantee this queue depends on (`docs/offline/idempotency.md`).
 */
export const postOperation: OutboxSender = async (entry: OutboxEntry) => {
  const response = await api.post<{ data?: unknown }>(entry.path, entry.payload, {
    'Idempotency-Key': entry.operation_id,
  });
  return response && typeof response === 'object' && 'data' in response
    ? response.data
    : response;
};

export function createOutboxRuntime(options: OutboxRuntimeOptions = {}): OutboxRuntime {
  const adapter = options.adapter ?? createDefaultAdapter();
  const store = createOutboxStore({ adapter });
  const dispatcher = createDispatcher({
    store,
    send: options.send ?? postOperation,
    now: options.now,
    isOnline: options.isOnline,
  });

  // A previous tab may have died mid-send. Those operations are re-armed
  // rather than dropped; replaying them is safe.
  void store.recoverInflight();

  return { store, dispatcher, storage: adapter.kind };
}

let runtime: OutboxRuntime | null = null;

/** The process-wide runtime. Created on first use. */
export function getOutboxRuntime(): OutboxRuntime {
  if (!runtime) runtime = createOutboxRuntime();
  return runtime;
}

/** Test seam: replaces the runtime, or resets it when passed `null`. */
export function setOutboxRuntime(next: OutboxRuntime | null): void {
  runtime = next;
}
