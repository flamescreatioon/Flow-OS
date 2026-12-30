# ADR 0034: Web Client Offline Behavior and Write Queue

Status: ACCEPTED
Date: 2026-10-26
Updated: 2026-12-07 (Phase 2 implemented; see "Implementation notes")

## Context

ADR 0012 accepted local-first synchronization for supported mobile and desktop
workflows and states explicitly that "the web app is not currently a full
local-first client". The `docs/offline/` suite (outbox pattern, idempotency,
conflict resolution, cursors, pull sync) defines the future direction, and
`docs/offline/local-storage-strategy.md` sketches an IndexedDB (Dexie) design
for the web platform. None of the server-side sync machinery exists yet: ADR
0012 records that full sync endpoints, the change log, the device registry,
the idempotency operation store, and conflict UX "require later
implementation".

The web client (`apps/web`) has now grown real business writes: stock
movements, counts, and transfers. Every such write already sends a
client-generated `Idempotency-Key` (replay-safe at the request level), but the
page itself is lost if the browser is offline, the tab closes, or a response
is never observed.

A decision is needed before any offline behavior is built for the web, because
making the web a local-first client would extend the accepted scope of ADR
0012 and must not happen implicitly.

## Decision

Adopt a phased position for the web client.

**Phase 1 (accepted behavior, retained for all other writes).** The web client
is a connected client. It does not cache business records locally and it does
not queue writes. Every write still carries a client-generated
`Idempotency-Key` at submit time, so a retried submission or a lost response
replays the original result instead of recording the operation twice.

**Phase 2 (accepted and implemented).** An IndexedDB write outbox for the
idempotent inventory writes only (stock movements, counts, transfers),
following `docs/offline/outbox-pattern.md` and the web row of
`docs/offline/local-storage-strategy.md`:

- UUIDv7 operation IDs; the outbox entry commits with the local draft in one
  IndexedDB transaction.
- Bounded batches, retry with backoff, and a visible sync state per operation
  (pending, in flight, applied, retryable failure, terminal rejection,
  blocked).
- Reads stay server-authoritative; the outbox is a write queue, not a local
  database of record.
- Replays are safe for movements (inventory converges through movements, per
  `docs/offline/conflict-resolution.md`) and for counts (an absolute
  observation whose effect is computed by the server and keyed by the
  idempotency key).

**Phase 3 (deferred).** Full local-first web — local reads, incremental pull
with opaque cursors, optimistic versions, conflict UX — only after the server
implements the sync endpoints ADR 0012 requires, and only through its own
follow-up decision. This ADR does not approve Phase 3.

## Alternatives Considered

- **Implement full local-first web now** (Dexie cache of record plus pull
  sync). Rejected: the server-side sync endpoints do not exist, and ADR 0012
  deliberately excludes the web from its accepted scope.
- **Do nothing further.** Rejected: it leaves the web with no story beyond
  per-request idempotency and gives the Phase 2 work no agreed shape; the
  cost of recording the position now is low.

## Consequences

### Positive

- Today's web writes are replay-safe without any new infrastructure.
- The web's relationship to ADR 0012 is explicit instead of implied.
- Phase 2 has a concrete, reviewable shape that reuses the documented outbox
  and idempotency direction.

### Negative / Trade-offs

- Before Phase 2, an offline browser simply failed the write with an error.
- Phase 2 was expected to add a client dependency (an IndexedDB wrapper such as
  Dexie) requiring separate approval. It shipped on the platform `IndexedDB`
  API instead, so no dependency was added (AGENTS.md rule 8: prefer the
  standard library).
- IndexedDB is only available in secure contexts; where it is absent the queue
  degrades to an in-session in-memory queue and the sync indicator says so.

## Implementation notes (Phase 2)

- Queue logic lives in `apps/web/src/lib/outbox/` (`adapter`, `store`,
  `dispatcher`, `runtime`) with no React and no direct transport; the storage
  adapter and the sender are both injected, so the whole queue is unit-testable
  under jsdom without a browser database or a live API.
- The three inventory writes submit through
  `apps/web/src/features/inventory/outbox-writes.ts`. An accepted-locally write
  returns `queued` and the form says so; a repudiated write (validation,
  conflict, refusal) is re-raised with its field errors so the operator fixes
  the input, and it is kept as `terminal_rejection` rather than retried.
- `occurred_at` is captured once when the operation is queued and becomes part
  of the stored payload, so every retry is byte-identical (the server hashes the
  body against the idempotency key) and the record shows when the operator says
  the movement happened rather than when it synced.
- Retry uses exponential backoff with full jitter over the upper half of each
  window; the attempt count grows without abandoning the operation.
- Authentication (401) and authorization (403) failures move the operation to
  `blocked` and stop the whole queue, because those are session problems rather
  than payload problems. Blocked work is resumed explicitly by the user after
  signing in again.
- Draining is sequential and oldest-first, because a count replayed after a
  transfer must see the transfer's effect — the server computes count variance
  from the balance it finds.
- Operations left `inflight` by a closed tab are re-armed on the next load
  instead of being dropped; replaying them is safe.
- Confirmed operations are retained briefly for the UI and pruned after an
  hour. Unconfirmed operations are never deleted automatically; a user may
  dismiss a blocked or rejected operation explicitly.
- One deliberate refinement of the security requirement below: entries
  **survive an organization switch** and keep flushing only for the
  organization that captured them, but the queue is **cleared on sign-out**.
  Dropping pending writes on a switch would destroy accepted work for no
  security gain, since the entries are already organization-scoped.

## Security / Tenancy Impact

- The outbox is organization-scoped and is cleared on sign-out, mirroring the
  active-organization selection rules. Superseded: entries survive an
  organization switch (see implementation notes).
- Credentials stay in the Sanctum session cookie per ADR 0026; no tokens are
  stored in IndexedDB or localStorage.
- Queued payloads are tenant-context-only; the server re-authorizes every
  replayed operation as it would a live one.

## Offline / Data Impact

- Aligns the web with `docs/offline/offline-first-principles.md` (cloud
  authority, local-first only where scoped) and `outbox-pattern.md`
  (operation IDs, states, bounded batches, no deletion of unconfirmed
  operations).
- Inventory conflict semantics remain movement-based per
  `docs/offline/conflict-resolution.md`; the queue never writes a balance
  directly.

## References

- ADR 0012 (Offline-First Synchronization) and ADR 0026 (Platform
  Authentication Foundation)
- `docs/offline/` suite, in particular `outbox-pattern.md`,
  `idempotency.md`, `conflict-resolution.md`, and
  `local-storage-strategy.md`

## Supersedes / Superseded By

Supersedes nothing. Refines the web scope of ADR 0012. Phase 2 is accepted and
implemented; Phase 3 still requires a later ADR rather than an edit to this
one.
