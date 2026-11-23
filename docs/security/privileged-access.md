# Privileged Access

Organization ownership and platform administration are separate authorities. A platform role never silently makes a tenant current or removes organization query constraints. Future support access requires explicit platform privilege, deliberate organization selection, an audit record, and preferably time-bounded approval. Membership/role changes, owner transfer, permission changes, and privileged support access require auditability when their workflows are introduced.

Status: the first implemented slice of platform administration is the guarded `/platform/*` back office (organization listing and suspend/activate, with platform-attributed audit events) — see ADR 0038. Support impersonation / act-on-behalf access remains unimplemented future work.
