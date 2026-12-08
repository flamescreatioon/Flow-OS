import type { OutboxAdapter } from './adapter';
import {
  isSendable,
  type NewOutboxEntry,
  type OutboxEntry,
  type OutboxOperationStatus,
} from './types';

export const LAST_SYNCED_AT = 'last_synced_at';

/** How long a confirmed operation is retained for the UI before pruning. */
const APPLIED_RETENTION_MS = 60 * 60 * 1000;

export interface MarkFailureInput {
  error: string;
  errorCode: string | null;
  fieldErrors?: Record<string, string[]> | null;
  nextAttemptAt: number;
}

/**
 * Domain logic for the write queue. Every mutation rewrites the entry from the
 * adapter copy, so two tabs cannot silently diverge on a single operation.
 */
export interface OutboxStore {
  readonly adapterKind: 'indexeddb' | 'memory';
  enqueue(entry: NewOutboxEntry): Promise<OutboxEntry>;
  get(operationId: string): Promise<OutboxEntry | null>;
  list(organizationId: string): Promise<OutboxEntry[]>;
  /** Entries whose retry moment has arrived, oldest first. */
  due(organizationId: string, now: number, limit: number): Promise<OutboxEntry[]>;
  markInFlight(operationId: string): Promise<OutboxEntry | null>;
  markApplied(operationId: string, result: unknown, at: string): Promise<OutboxEntry | null>;
  markRetryable(operationId: string, input: MarkFailureInput, at: string): Promise<OutboxEntry | null>;
  markTerminal(operationId: string, input: MarkFailureInput, at: string): Promise<OutboxEntry | null>;
  markBlocked(operationId: string, input: MarkFailureInput, at: string): Promise<OutboxEntry | null>;
  /** Returns blocked operations to the queue after the cause was addressed. */
  resumeBlocked(organizationId: string): Promise<number>;
  /** Removes an operation the user has explicitly acknowledged as abandoned. */
  dismiss(operationId: string): Promise<void>;
  /** Re-arms operations left `inflight` by a previous session. */
  recoverInflight(): Promise<number>;
  pruneApplied(now: number): Promise<number>;
  clear(): Promise<void>;
  lastSyncedAt(): Promise<string | null>;
  subscribe(listener: () => void): () => void;
}

interface StoreOptions {
  adapter: OutboxAdapter;
}

function byCreation(left: OutboxEntry, right: OutboxEntry): number {
const byCreated = left.created_at.localeCompare(right.created_at);
if (byCreated !== 0) return byCreated;
// Same millisecond: fall back to capture order, then to the ID so the sort is
// total. Entries written before `sequence` existed read as 0 and keep the old
// behaviour.
const bySequence = (left.sequence ?? 0) - (right.sequence ?? 0);
return bySequence !== 0 ? bySequence : left.operation_id.localeCompare(right.operation_id);
}

export function createOutboxStore({ adapter }: StoreOptions): OutboxStore {
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) listener();
  }

  async function read(operationId: string): Promise<OutboxEntry | null> {
    const entries = await adapter.all();
    return entries.find((entry) => entry.operation_id === operationId) ?? null;
  }

  async function transition(
    operationId: string,
    status: OutboxOperationStatus,
    at: string,
    changes: Partial<OutboxEntry> = {},
  ): Promise<OutboxEntry | null> {
    const current = await read(operationId);
    if (!current) return null;

    const updated: OutboxEntry = {
      ...current,
      ...changes,
      status,
      updated_at: at,
    };
    await adapter.put(updated);
    notify();
    return updated;
  }

  return {
    adapterKind: adapter.kind,

async enqueue(entry) {
const existing = await adapter.all();
const sequence =
existing.reduce((highest, current) => Math.max(highest, current.sequence ?? 0), 0) + 1;
const created: OutboxEntry = {
operation_id: entry.operation_id,
organization_id: entry.organization_id,
user_id: entry.user_id,
kind: entry.kind,
path: entry.path,
payload: entry.payload,
status: 'pending',
attempts: 0,
sequence,
next_attempt_at: 0,
        created_at: entry.created_at,
        updated_at: entry.created_at,
        last_error: null,
        error_code: null,
        field_errors: null,
        applied_at: null,
        result: null,
      };
      await adapter.put(created);
      notify();
      return created;
    },

    get: read,

    async list(organizationId) {
      const entries = await adapter.all();
      return entries
        .filter((entry) => entry.organization_id === organizationId)
        .sort(byCreation);
    },

    async due(organizationId, now, limit) {
      const entries = await adapter.all();
      return entries
        .filter((entry) => entry.organization_id === organizationId)
        .filter((entry) => isSendable(entry) && entry.next_attempt_at <= now)
        .sort(byCreation)
        .slice(0, Math.max(0, limit));
    },

    async markInFlight(operationId) {
      const current = await read(operationId);
      if (!current) return null;

      const updated: OutboxEntry = {
        ...current,
        status: 'inflight',
        attempts: current.attempts + 1,
        updated_at: new Date().toISOString(),
      };
      await adapter.put(updated);
      notify();
      return updated;
    },

    markApplied(operationId, result, at) {
      return transition(operationId, 'applied', at, {
        applied_at: at,
        result,
        last_error: null,
        error_code: null,
        field_errors: null,
      }).then(async (updated) => {
        await adapter.writeMeta(LAST_SYNCED_AT, at);
        return updated;
      });
    },

    markRetryable(operationId, input, at) {
      return transition(operationId, 'retryable_failure', at, {
        last_error: input.error,
        error_code: input.errorCode,
        field_errors: input.fieldErrors ?? null,
        next_attempt_at: input.nextAttemptAt,
      });
    },

    markTerminal(operationId, input, at) {
      return transition(operationId, 'terminal_rejection', at, {
        last_error: input.error,
        error_code: input.errorCode,
        field_errors: input.fieldErrors ?? null,
        next_attempt_at: 0,
      });
    },

    markBlocked(operationId, input, at) {
      return transition(operationId, 'blocked', at, {
        last_error: input.error,
        error_code: input.errorCode,
        field_errors: input.fieldErrors ?? null,
        next_attempt_at: 0,
      });
    },

    async resumeBlocked(organizationId) {
      const entries = await adapter.all();
      const blocked = entries.filter(
        (entry) =>
          entry.organization_id === organizationId && entry.status === 'blocked',
      );
      const at = new Date().toISOString();
      for (const entry of blocked) {
        await adapter.put({
          ...entry,
          status: 'pending',
          next_attempt_at: 0,
          last_error: null,
          error_code: null,
          updated_at: at,
        });
      }
      if (blocked.length > 0) notify();
      return blocked.length;
    },

    async dismiss(operationId) {
      await adapter.remove(operationId);
      notify();
    },

    async recoverInflight() {
      const entries = await adapter.all();
      const stale = entries.filter((entry) => entry.status === 'inflight');
      const at = new Date().toISOString();
      for (const entry of stale) {
        // The attempt may or may not have reached the server. Replaying is
        // safe because the operation ID is the idempotency key.
        await adapter.put({
          ...entry,
          status: 'pending',
          next_attempt_at: 0,
          updated_at: at,
        });
      }
      if (stale.length > 0) notify();
      return stale.length;
    },

    async pruneApplied(now) {
      const entries = await adapter.all();
      const stale = entries.filter(
        (entry) =>
          entry.status === 'applied' &&
          entry.applied_at !== null &&
          now - Date.parse(entry.applied_at) > APPLIED_RETENTION_MS,
      );
      for (const entry of stale) {
        await adapter.remove(entry.operation_id);
      }
      if (stale.length > 0) notify();
      return stale.length;
    },

    async clear() {
      await adapter.clear();
      notify();
    },

    lastSyncedAt() {
      return adapter.readMeta(LAST_SYNCED_AT);
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
