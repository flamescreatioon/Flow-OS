/**
 * The web write queue (ADR 0034, Phase 2).
 *
 * An outbox entry is a business write that has been accepted by the client but
 * not yet confirmed by the server. Entries are never deleted because a
 * response was lost: the operation ID doubles as the `Idempotency-Key`, so a
 * later replay returns the original result instead of recording the write
 * twice. See `docs/offline/outbox-pattern.md`.
 */

export type OutboxOperationKind =
  | 'stock_movement'
  | 'stock_count'
  | 'stock_transfer'
  | 'goods_receipt'
  | 'invoice_issue'
  | 'invoice_void'
  | 'invoice_send';

/**
 * `pending`            queued, never sent.
 * `inflight`           a request is out; recovered as `pending` after a reload.
 * `applied`            the server confirmed the write.
 * `retryable_failure`  transient failure; will retry after `next_attempt_at`.
 * `terminal_rejection` the server refused the payload; needs a human decision.
 * `blocked`            authentication/authorization stopped the queue.
 */
export type OutboxOperationStatus =
  | 'pending'
  | 'inflight'
  | 'applied'
  | 'retryable_failure'
  | 'terminal_rejection'
  | 'blocked';

export interface OutboxEntry {
  /** UUIDv7 operation identity, also sent as the `Idempotency-Key` header. */
  operation_id: string;
  organization_id: string;
  /** The user who captured the write; the entry never flushes under another user. */
  user_id: string;
  kind: OutboxOperationKind;
  /** API path relative to the API base URL, e.g. `/organizations/x/stock-counts`. */
  path: string;
  /** The exact request body. Stored so every retry replays a byte-identical payload. */
  payload: Record<string, unknown>;
status: OutboxOperationStatus;
attempts: number;
/**
 * Monotonic per-device counter assigned at enqueue time. `created_at` alone
 * cannot order two writes captured in the same millisecond, and dependent
 * writes (issue then void) must replay in the order the user made them.
 */
sequence: number;
/** Epoch milliseconds; 0 means "due immediately". */
next_attempt_at: number;
  created_at: string;
  updated_at: string;
  last_error: string | null;
  error_code: string | null;
  /** Field-level validation errors, preserved so a rejected write stays explainable. */
  field_errors: Record<string, string[]> | null;
  applied_at: string | null;
  /** The server's `data` payload once applied. */
  result: unknown;
}

export interface NewOutboxEntry {
  organization_id: string;
  user_id: string;
  kind: OutboxOperationKind;
  path: string;
  payload: Record<string, unknown>;
  operation_id: string;
  created_at: string;
}

export function isOutboxEntry(value: unknown): value is OutboxEntry {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<OutboxEntry>;
  return (
    typeof candidate.operation_id === 'string' &&
    typeof candidate.organization_id === 'string' &&
    typeof candidate.kind === 'string' &&
    typeof candidate.path === 'string' &&
    typeof candidate.status === 'string'
  );
}

/** Entries the dispatcher may still send. */
export function isSendable(entry: OutboxEntry): boolean {
  return entry.status === 'pending' || entry.status === 'retryable_failure';
}

/** Entries that represent work a user is still waiting on. */
export function isOutstanding(entry: OutboxEntry): boolean {
  return entry.status !== 'applied';
}
