# Current Offline Audit (updated 2026-12-07)

| Area | Status | Factual state |
|---|---|---|
| Web write outbox | IMPLEMENTED | ADR 0034 Phase 2 is live for stock movements, counts, and transfers: UUIDv7 operation IDs, an IndexedDB queue (in-memory fallback), sequential bounded drains, exponential backoff with jitter, per-operation states including `blocked` for 401/403, a sync indicator, and a pending-writes list. Reads remain server-authoritative; there is no local read cache. |
| Web operation idempotency | IMPLEMENTED | The operation ID is sent as the `Idempotency-Key`, so replays return the stored response. Server-side store: `idempotency_keys` behind `IdempotencyKeyMiddleware`, applied to organization creation, invitations, stock writes, goods receipts, and invoice issue/void/send. |
| Mobile SQLite | PARTIAL | sqflite schema exists for organizations, branches, users, and a `sync_queue`; it lacks tenant/device/base-version/cursor/tombstone fields and transactional domain/outbox integration. |
| Mobile sync | PLACEHOLDER | `SyncEngine` calls generic unimplemented CRUD paths, uses UUIDv4 operation IDs and timestamps, marks queue items without server idempotency, and replaces pulled records. It is not a production protocol. |
| Desktop SQLite/EF Core | NOT IMPLEMENTED | EF Core SQLite package is referenced, but no DbContext or SQLite registration exists. |
| Desktop sync | PLACEHOLDER | `FlowOS.Sync` is an empty project; host registration is commented out. |
| Laravel sync/device/versioning | NOT IMPLEMENTED | No sync endpoints, change log, version columns, or tombstones exist. Device identity and the operation-idempotency store do exist. |
| Pull sync / cursors | NOT IMPLEMENTED | No incremental pull endpoint, cursor, or change log; web and mobile read the API directly. |
| OpenAPI | PARTIAL | Stock, purchasing, and invoice writes document the `Idempotency-Key` header and `Idempotent-Replayed` response header. No sync endpoint is documented because none exists. |

The mobile prototype and older illustrative offline documents are not implementation commitments. The documents in this directory remain authoritative for future sync work; the web write queue follows `outbox-pattern.md` and `retry-and-recovery.md`.
