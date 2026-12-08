# ADR 0044: Sync Change Feed Foundation

Status: ACCEPTED
Date: 2026-12-08

## Context

ADR 0034 Phase 2 gave the web client a durable write queue: business writes are
committed to an IndexedDB outbox and replayed until the server confirms them.
That closes the *push* half of offline behavior. The *pull* half does not exist.
A client that has queued writes has no way to learn what changed on the server
while it was away, so it cannot show a trustworthy picture of stock, invoices, or
the catalogue after a reconnect.

`docs/offline/pull-sync.md` and `docs/offline/sync-cursors.md` already fix the
shape of the answer and rule out the obvious shortcuts:

- Ordering must be deterministic and server-owned. `updated_at > last_sync_time`
  is rejected: wall clocks skew, timestamps tie, commits land out of order, and
  deletes leave no row to compare.
- Cursors are opaque server-issued markers. A client never constructs, sorts, or
  edits one.
- A cursor whose history is gone must produce `REBASE_REQUIRED`, not a silent
  gap.
- Deletions must be published as tombstones, because a row that no longer exists
  cannot be discovered by polling.

`docs/offline/sync-event-model.md` is explicitly marked superseded and forbids
introducing a generic event store or a production sync engine ahead of a
dedicated sprint. This ADR is that sprint's foundation, and it deliberately
builds a *change log*, not an event bus: no subscribers, no replay semantics, no
domain-event vocabulary. It records what a client must re-read, nothing more.

## Decision

Add a per-organization append-only change log and a single pull endpoint.

**1. `sync_changes` is the change log.** Each row is one resource that changed:
`organization_id`, a per-organization `sequence`, `resource` (a resource family
such as `product` or `invoice`), `resource_id`, `operation`
(`created` / `updated` / `deleted`), an optional `payload` snapshot, and
`recorded_at`. Rows are append-only; nothing updates or deletes them except the
retention job that does not exist yet.

**2. The sequence is per organization and monotonic.** It is allocated from a
`sync_sequences` row locked inside the writing transaction, so two concurrent
writers in the same organization cannot receive the same number and a rolled-back
write does not consume one. Sequence is the *only* ordering authority. It is not
a timestamp, not a UUID, and not a global counter — a global counter would leak
cross-tenant write volume through the cursor.

**3. Changes are recorded by a model observer, not by call sites.** A
`RecordsSyncChanges` trait on a model writes the change row in the same
transaction as the model write. Call sites cannot forget it, and a write that
rolls back leaves no change behind. The trait is opt-in per model, so the log
stays a curated list of resources a client can actually apply rather than a
mirror of the schema.

**4. `GET /organizations/{organization}/sync/changes` is the pull endpoint.** It
takes an opaque `cursor` and a bounded `limit`, and returns changes strictly
after the cursor in sequence order, plus `next_cursor` and `has_more`. The cursor
encodes the organization and the last delivered sequence; a cursor for another
organization, a malformed cursor, or a sequence beyond the organization's current
head is rejected with `409 REBASE_REQUIRED` rather than being interpreted
leniently.

**5. Pull is authorized by a dedicated permission.** `sync.pull` is granted to
owner, admin, and member. It is a read capability over the organization's own
data, so it does not imply any write permission, and holding it grants nothing
that the corresponding `*.view` permissions do not already grant. The endpoint
still requires an active membership and a verified email is *not* required,
because pulling is a read.

**6. Devices record their own progress.** `devices.last_synced_sequence` and
`devices.last_synced_at` are updated when a pull is made with a device identity.
This is accountability and revocation support, not authorization: a device never
gains access by having synced before, and the cursor the client sends is still
the only thing that determines what it receives.

## Alternatives Considered

**`updated_at` watermark.** Rejected by `docs/offline/sync-cursors.md` and by
this ADR: clock skew, ties, late commits, and deletes make it lossy in exactly
the cases that matter.

**A global monotonic sequence.** Simpler to allocate, but the cursor would encode
platform-wide write volume, and one tenant's burst would advance every other
tenant's cursor. Rejected on tenancy grounds.

**Database triggers.** Would catch writes from any source, including manual SQL,
but puts business meaning in the schema, is hard to test, and cannot see the
application-level operation (`created` vs `updated` vs `deleted`) without
duplicating model logic. Rejected in favour of an observer.

**A generic domain event store.** Explicitly forbidden by
`docs/offline/sync-event-model.md`. A change log answers "what must the client
re-read"; an event bus answers "who wants to react". Only the first is needed.

**Pushing changes over WebSockets.** A live channel is a latency optimization,
not a correctness mechanism. It cannot serve a client that was offline for a day,
and it would need the same change log underneath. Deferred.

## Consequences

### Positive

- A reconnecting client can catch up incrementally and deterministically, with a
  cursor it cannot forge or misorder.
- Deletes are representable, so a client can converge instead of accumulating
  ghosts.
- The log is per-tenant, so cursors leak nothing across organizations.
- Recording is transactional with the write, so the log cannot disagree with the
  data it describes.

### Negative / Trade-offs

- Every observed write costs one extra insert and one sequence allocation.
- The log grows without bound until a retention job exists; retention is
  deliberately not chosen here (see `docs/offline/deletion-and-tombstones.md`).
- The observer only sees writes that go through Eloquent. Bulk `UPDATE`/`DELETE`
  statements bypass it, so any future bulk path must record changes explicitly.
- `payload` snapshots duplicate data. They are included because a client that
  missed several updates needs the current state, not a diff it cannot apply.

## Security / Tenancy Impact

The change log is organization-scoped and carries `organization_id` on every
row. The pull endpoint resolves the organization from the path, requires an
active membership, and checks `sync.pull`; the cursor's embedded organization
must match the path or the request is rejected. A cursor is not a capability: it
grants nothing on its own, and a valid cursor for another organization is
refused rather than honoured. No payload is returned for a resource the caller
could not read through the corresponding `*.view` permission — the resource
families in the log are exactly those the member role can already read.

## Offline / Data Impact

This is the first server-side piece of the pull half of ADR 0012 and ADR 0034.
It does not change the write queue: the outbox still owns push, and a client
applies a pulled batch and its cursor atomically. Conflict resolution is
unchanged and remains domain-specific (`docs/offline/conflict-resolution.md`);
this ADR publishes changes, it does not decide who wins. Retention, rebootstrap,
and the client-side apply loop are follow-up work.

## References

- ADR 0012 (local-first synchronization), ADR 0034 (web write queue)
- `docs/offline/pull-sync.md`, `sync-cursors.md`, `deletion-and-tombstones.md`,
  `sync-security.md`, `device-identity.md`, `conflict-resolution.md`
- `docs/offline/sync-event-model.md` (superseded; constrains this design)

## Supersedes / Superseded By

None. Extends ADR 0034 and ADR 0012; does not supersede them.
