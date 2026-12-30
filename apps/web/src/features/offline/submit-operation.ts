import { ApiError } from '@/lib/api';
import { getOutboxRuntime } from '@/lib/outbox/runtime';
import { uuidv7 } from '@/lib/uuid';
import type { OutboxOperationKind } from '@/lib/outbox/types';

/**
 * The one path every offline-capable write takes (ADR 0034 Phase 2).
 *
 * The write is committed to the local outbox first and sent immediately when
 * there is a connection. A transient failure leaves it queued rather than
 * failing the form; a decision the server actually made (validation, conflict,
 * permission) is raised so the user sees it.
 */

export type SubmitOutcome<T> =
  | { kind: 'applied'; operationId: string; data: T }
  | { kind: 'queued'; operationId: string };

export interface SubmitContext {
  organizationId: string;
  userId: string;
}

export interface SubmitRequest {
  kind: OutboxOperationKind;
  /** API path relative to the API base URL. */
  path: string;
  payload: Record<string, unknown>;
  /**
   * Whether the payload carries a business date the server should keep. When
   * true, `occurred_at` is captured once at queue time so every retry sends a
   * byte-identical body (the server hashes it against the idempotency key).
   */
  captureOccurredAt?: boolean;
}

export async function submitOperation<T>(
  context: SubmitContext,
  request: SubmitRequest,
): Promise<SubmitOutcome<T>> {
  const { store, dispatcher } = getOutboxRuntime();
  const operationId = uuidv7();
  const createdAt = new Date().toISOString();

  const payload: Record<string, unknown> = request.captureOccurredAt
    ? { ...request.payload, occurred_at: request.payload.occurred_at ?? createdAt }
    : { ...request.payload };

  await store.enqueue({
    operation_id: operationId,
    organization_id: context.organizationId,
    user_id: context.userId,
    kind: request.kind,
    path: request.path,
    payload,
    created_at: createdAt,
  });

  await dispatcher.flush(context.organizationId);

  const entry = await store.get(operationId);

  if (!entry) {
    // The operation left the queue without a trace; report it as queued rather
    // than claiming a result the client cannot see.
    return { kind: 'queued', operationId };
  }

  if (entry.status === 'applied') {
    return { kind: 'applied', operationId, data: entry.result as T };
  }

  if (entry.status === 'terminal_rejection') {
    throw new ApiError(
      422,
      entry.error_code ?? 'REJECTED',
      entry.last_error ?? 'The server rejected this change.',
      entry.field_errors ?? {},
    );
  }

  return { kind: 'queued', operationId };
}

export function organizationPath(organizationId: string): string {
  return `/organizations/${organizationId}`;
}
