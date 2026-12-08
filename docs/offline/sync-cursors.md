# Sync Cursors

Cursors are opaque server-issued markers of progress through a deterministic change stream. They are not `updated_at > last_sync_time`: timestamps have clock skew, ties, commit-order races, late commits, and deletion gaps. Clients store and return cursors unchanged.

When a cursor expires or its retained history is unavailable, the server returns `REBASE_REQUIRED`. The client protects unsynced outbox data, performs a controlled scoped rebootstrap, then resumes incremental pull.

## Implemented (ADR 0044)

A cursor encodes the organization it belongs to and the last delivered `sequence`, base64url-encoded so it reads as an opaque token. It is deliberately not signed: a cursor grants nothing on its own, and the pull endpoint still authorizes the caller and refuses a cursor that belongs to another organization.

`REBASE_REQUIRED` (HTTP 409) is returned for a malformed cursor, a cursor for another organization, and a cursor ahead of the organization's current head. Retention-based expiry is not implemented yet, so a cursor never expires today.
