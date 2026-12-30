# Offline Architecture

This directory defines the synchronization foundation. The push half (the web write queue, ADR 0034) and the pull half (the per-organization change feed, ADR 0044) are implemented; retention, rebootstrap, and the client-side apply loop are not.

- [Principles](offline-first-principles.md): local-first scope and cloud authority.
- [Local data model](local-data-model.md), [outbox](outbox-pattern.md), [device identity](device-identity.md).
- [Protocol](sync-protocol.md), [push/pull](synchronization-strategy.md), [cursors](sync-cursors.md), [idempotency](idempotency.md).
- [Versions/conflicts](conflict-resolution.md), [deletion](deletion-and-tombstones.md), [recovery](retry-and-recovery.md).
- [Authorization and security](offline-authorization.md), [sync security](sync-security.md).
- [Current audit](current-offline-audit.md).
