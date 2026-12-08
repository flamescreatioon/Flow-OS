# Outbox Pattern

Each offline-capable local mutation commits with its outbox entry in the same SQLite transaction. This prevents a changed local record with no operation available to sync.

The conceptual `sync_outbox` contains UUIDv7 `operation_id`, `organization_id`, `device_id`, entity type/id, operation, payload, base version, creation/attempt timestamps, attempt count, and status. `operation_id` identifies the mutation, not the business record. States distinguish pending, in-flight, applied, conflict, retryable failure, and terminal rejection.

Outbox processing uses bounded batches and does not delete an operation merely because a response was lost. Observability later includes pending/failed/conflict counts and last successful sync.

## Implemented: web write queue

The web client implements this pattern for the inventory writes (ADR 0034 Phase 2). It is a write queue only — reads stay server-authoritative, so there is no local draft record to commit alongside the entry and no `base_version`.

- `apps/web/src/lib/outbox/types.ts` — the entry shape (`operation_id`, `organization_id`, `user_id`, kind, path, payload, status, attempts, `next_attempt_at`, timestamps, last error, result).
- `apps/web/src/lib/outbox/adapter.ts` — storage boundary: IndexedDB in a secure context, in-memory fallback otherwise. No wrapper dependency.
- `apps/web/src/lib/outbox/store.ts` — queue state transitions; every one notifies subscribers.
- `apps/web/src/lib/outbox/dispatcher.ts` — sequential bounded drains, failure classification, exponential backoff with jitter, one drain at a time.
- `apps/web/src/lib/outbox/runtime.ts` — the singleton wiring and the default transport, which sends the operation ID as the `Idempotency-Key`.

States in use: `pending`, `inflight`, `applied`, `retryable_failure`, `terminal_rejection`, and `blocked` (authentication or authorization stopped the queue). Rejected and blocked operations are kept until a user dismisses them explicitly.
