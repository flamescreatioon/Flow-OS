# Pull Synchronization

Pull is incremental server-to-client synchronization, not repeated full downloads. The server publishes an ordered change stream containing creates, updates, and deletions. It requires deterministic server-side ordering, implemented through a monotonic sequence/change log—not wall-clock timestamps or UUID ordering alone.

The client submits its scoped opaque cursor, receives a bounded change batch and next cursor, then atomically applies both. Cursors are organization scoped; device scoping is added only when required. A stale/invalid cursor returns `REBASE_REQUIRED`.

## Implemented (ADR 0044)

`GET /organizations/{organization}/sync/changes?cursor=&limit=&resource=` returns changes after the cursor in ascending `sequence` order, plus `next_cursor` and `has_more`. It requires `sync.pull`.

- The log is `sync_changes`: one row per changed resource, appended by a model observer in the same transaction as the write.
- `sequence` is allocated per organization from `sync_sequences` under a locked increment, so it is monotonic and a rolled-back write consumes no number.
- `operation: deleted` is a tombstone with a `null` payload.
- A malformed cursor, a cursor for another organization, or a cursor past the current head returns `409 REBASE_REQUIRED`.

Not implemented yet: retention, rebootstrap, and the client-side apply loop.
