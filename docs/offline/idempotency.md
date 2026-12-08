# Idempotency

Every pushed mutation has a UUIDv7 `operation_id`. The server later records processed operations by operation, organization, device, status, result, and processing time. A repeated operation returns its prior safe result and never repeats sale, payment, stock, or ledger effects.

Idempotency is operation-level and complements record IDs and optimistic versions; none replaces the others.

## Implemented: request-level idempotency

`IdempotencyKeyMiddleware` (`apps/api/app/Http/Middleware/IdempotencyKeyMiddleware.php`) implements the server side of this contract for writes that currently accept an `Idempotency-Key` header: organization creation, invitations, stock movements, counts, transfers, goods receipts, and invoice issue/void/send.

- The key is reserved before the handler runs, so concurrent requests with the same key cannot both execute.
- A completed key replays its stored status and body with `Idempotent-Replayed: true`.
- Reusing a key with a different body returns `409 IDEMPOTENCY_CONFLICT`; a key still in flight returns `409` as well.
- A 5xx response releases the reservation so the caller may retry; reservations expire after a day.
- Records live in `idempotency_keys`, scoped by acting user, route, organization, and key.

The web write queue (ADR 0034 Phase 2) uses the operation ID as this header, which is what makes a replay after a lost response safe. A device-scoped sync operation store keyed by `device_id` is still future work — the current store is user- and route-scoped.
