import { ApiError } from '@/lib/api';
import type { OutboxEntry } from './types';
import type { OutboxStore } from './store';

/**
 * Failure classes from `docs/offline/retry-and-recovery.md`. Only `retryable`
 * failures re-enter the queue automatically; everything else stops and keeps
 * the operation so a human can see it.
 */
export type FailureClass =
  | 'retryable'
  | 'authentication'
  | 'authorization'
  | 'validation'
  | 'conflict'
  | 'terminal';

export interface FailureClassification {
  kind: FailureClass;
  code: string;
  message: string;
  fieldErrors: Record<string, string[]> | null;
}

const NETWORK_MESSAGE = 'Could not reach the server. The change is queued.';
const BACKOFF_BASE_MS = 2_000;
const BACKOFF_CAP_MS = 5 * 60 * 1000;

/**
 * Sends one stored operation and resolves with the server's `data` payload.
 * Injected so the queue can be exercised without a network or a browser.
 */
export type OutboxSender = (entry: OutboxEntry) => Promise<unknown>;

export interface FlushSummary {
  attempted: number;
  applied: number;
  outstanding: number;
  terminal: number;
  blocked: boolean;
  offline: boolean;
}

export interface DispatcherOptions {
  store: OutboxStore;
  send: OutboxSender;
  now?: () => number;
  isOnline?: () => boolean;
  batchSize?: number;
  random?: () => number;
}

export interface OutboxDispatcher {
  flush(organizationId: string): Promise<FlushSummary>;
  /** Re-arms blocked operations after the cause was fixed. */
  resume(organizationId: string): Promise<number>;
}

export function classifyFailure(error: unknown): FailureClassification {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return {
        kind: 'authentication',
        code: error.code,
        message: 'Your session ended. Sign in again to send this change.',
        fieldErrors: null,
      };
    }
    if (error.status === 403) {
      return {
        kind: 'authorization',
        code: error.code,
        message: 'You are no longer allowed to record this change.',
        fieldErrors: null,
      };
    }
    if (error.status === 409) {
      return {
        kind: 'conflict',
        code: error.code,
        message: error.message,
        fieldErrors: null,
      };
    }
    if (error.status === 422) {
      return {
        kind: 'validation',
        code: error.code,
        message: error.message,
        fieldErrors: Object.keys(error.fieldErrors).length > 0 ? error.fieldErrors : null,
      };
    }
    if (error.status === 429 || error.status >= 500) {
      return {
        kind: 'retryable',
        code: error.code,
        message: 'The server is busy. This change will be retried.',
        fieldErrors: null,
      };
    }
    return {
      kind: 'terminal',
      code: error.code,
      message: error.message,
      fieldErrors: null,
    };
  }

  // fetch rejects with a TypeError when the network is unavailable, and the
  // CSRF bootstrap can fail the same way.
  return {
    kind: 'retryable',
    code: 'NETWORK_ERROR',
    message: NETWORK_MESSAGE,
    fieldErrors: null,
  };
}

function backoffDelay(attempts: number, random: () => number): number {
  const exponent = Math.min(Math.max(attempts, 1), 12);
  const base = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** (exponent - 1));
  // Full jitter across the upper half of the window so clients that lost the
  // network together do not retry in lockstep.
  return Math.round(base / 2 + random() * (base / 2));
}

/**
 * Drains the outbox for one organization, oldest operation first.
 *
 * Sequential rather than parallel: a count replayed after a transfer must see
 * the transfer's effect, and the server computes count variance from the
 * balance it finds. Order is the only thing that keeps a queue meaningful.
 */
export function createDispatcher({
  store,
  send,
  now = () => Date.now(),
  isOnline = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
  batchSize = 10,
  random = Math.random,
}: DispatcherOptions): OutboxDispatcher {
  let inFlight: Promise<FlushSummary> | null = null;

  async function drainOnce(organizationId: string): Promise<FlushSummary> {
    let attempted = 0;
    let applied = 0;
    let terminal = 0;
    let blocked = false;

    const batch = await store.due(organizationId, now(), batchSize);

    for (const entry of batch) {
      // A blocked operation stops the queue: authentication and authorization
      // failures apply to the session, not to one payload.
      const pendingEntries = await store.list(organizationId);
      if (pendingEntries.some((item) => item.status === 'blocked')) {
        blocked = true;
        break;
      }

      const claimed = await store.markInFlight(entry.operation_id);
      if (!claimed) continue;
      attempted += 1;

      try {
        const result = await send(claimed);
        await store.markApplied(claimed.operation_id, result, new Date(now()).toISOString());
        applied += 1;
      } catch (caught) {
        const failure = classifyFailure(caught);
        const at = new Date(now()).toISOString();

        if (failure.kind === 'retryable') {
          await store.markRetryable(
            claimed.operation_id,
            {
              error: failure.message,
              errorCode: failure.code,
              fieldErrors: failure.fieldErrors,
              nextAttemptAt: now() + backoffDelay(claimed.attempts, random),
            },
            at,
          );
        } else if (failure.kind === 'authentication' || failure.kind === 'authorization') {
          await store.markBlocked(
            claimed.operation_id,
            {
              error: failure.message,
              errorCode: failure.code,
              fieldErrors: null,
              nextAttemptAt: 0,
            },
            at,
          );
          blocked = true;
          break;
        } else {
          await store.markTerminal(
            claimed.operation_id,
            {
              error: failure.message,
              errorCode: failure.code,
              fieldErrors: failure.fieldErrors,
              nextAttemptAt: 0,
            },
            at,
          );
          terminal += 1;
        }
      }
    }

    const outstanding = (await store.list(organizationId)).filter(
      (entry) =>
        entry.status === 'pending' ||
        entry.status === 'inflight' ||
        entry.status === 'retryable_failure' ||
        entry.status === 'blocked',
    ).length;

    return {
      attempted,
      applied,
      outstanding,
      terminal,
      blocked,
      offline: false,
    };
  }

  return {
    async flush(organizationId) {
      if (!organizationId) {
        return {
          attempted: 0,
          applied: 0,
          outstanding: 0,
          terminal: 0,
          blocked: false,
          offline: !isOnline(),
        };
      }

      if (!isOnline()) {
        const outstanding = (await store.list(organizationId)).filter(
          (entry) => entry.status !== 'applied',
        ).length;
        return {
          attempted: 0,
          applied: 0,
          outstanding,
          terminal: 0,
          blocked: false,
          offline: true,
        };
      }

      // One drain at a time; concurrent callers share the running flush so a
      // burst of submissions cannot double-send the same operation.
      if (inFlight) return inFlight;

      inFlight = (async () => {
        try {
          const summary = await drainOnce(organizationId);
          await store.pruneApplied(now());
          return summary;
        } finally {
          inFlight = null;
        }
      })();

      return inFlight;
    },

    resume(organizationId) {
      return store.resumeBlocked(organizationId);
    },
  };
}
