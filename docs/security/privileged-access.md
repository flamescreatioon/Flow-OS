# Privileged Access

Organization ownership and platform administration are separate authorities. A platform role never silently makes a tenant current or removes organization query constraints. Future support access requires explicit platform privilege, deliberate organization selection, an audit record, and preferably time-bounded approval. Membership/role changes, owner transfer, permission changes, and privileged support access require auditability when their workflows are introduced.

## Platform administration

Platform authority lives in `platform_admins`, not on `users`. A user is a platform administrator only while an `active` grant exists; revocation is recorded (`status`, `revoked_by_user_id`, `revoked_at`) rather than deleted, so grant history survives. See ADR 0043.

| Role | Capabilities |
|---|---|
| `super_admin` | Every `platform.*` permission: view, organizations, users, admins, settings, audit, waitlist. |
| `support` | `platform.view`, `platform.audit.view`, `platform.waitlist.view` only. Read-only. |

`PlatformPermission` values are namespaced `platform.*` and are disjoint from organization `PermissionKey` values. A platform permission can never satisfy a tenant permission check, and a tenant role can never satisfy a platform check.

### The boundary

- `EnsurePlatformAdmin` guards `/api/v1/platform/*` and admits only active grants. It does not set `TenantContext`, does not select an organization, and does not relax any tenant query.
- Tenant routes are unchanged: they still require a resolved organization plus an active membership. No tenant query gained a platform bypass.
- Platform endpoints read across organizations through explicit platform queries. That is the only place cross-tenant reads are legitimate, and it is why those endpoints carry the tightest review and test requirements.
- Denied platform access returns `403 PLATFORM_ACCESS_DENIED` and logs `platform.access.denied`. It never falls back to tenant authorization.

### Grant and revoke

- Granting, role changes, and revocation run in a transaction with `lockForUpdate`.
- The last active super admin cannot be revoked or demoted; the operation throws instead.
- An administrator cannot revoke their own grant, and cannot suspend or disable their own account. The back office hides those controls on the operator's own row; the API rejects them regardless.
- The first super admin is created out of band with `platform:grant-admin`, never through the API.
- Every grant, role change, and revocation writes an append-only `platform_audit_events` row with actor, event type, entity, and scalar-only metadata.

### Invitations

Granting access to an address with no account creates a `platform_admin_invitations` row instead of a grant, and emails a single-use link. The grant is only written when the link is accepted, so an unaccepted invitation confers no authority.

- Only the SHA-256 hash of the token is stored; the raw token exists only in the emailed link.
- Invitations expire after 7 days, are single-use, and a new invitation for the same address supersedes any outstanding one.
- Acceptance creates the account (name and password, email marked verified because the link proved ownership of the address) and then writes the grant through the same `PlatformAdminService::grant` path as a direct grant.
- An existing account keeps its credentials; acceptance only adds the grant.
- `platform.admin.invited` and `platform.admin.invitation_accepted` are audited. The invitation endpoints are unauthenticated by necessity and throttled.

### Audited platform actions

`platform.admin.granted`, `platform.admin.invited`, `platform.admin.invitation_accepted`, `platform.admin.role_changed`, `platform.admin.revoked`, `platform.organization.created`, `platform.user.suspended`, `platform.user.activated`, `platform.user.disabled`, `platform.user.sessions_revoked`, `platform.user.mfa_reset`, plus organization lifecycle events. `platform_audit_events` stores scalar identifiers only — never request bodies, tokens, or secrets.

### Platform-wide switches

`platform_settings` is a closed allowlist: `signup_enabled`, `waitlist_enabled`, `maintenance_mode`, `support_email`, `announcement`, `landing_content`. Unknown keys are ignored rather than stored. While `maintenance_mode` is on, `EnsureNotInMaintenance` returns `503 MAINTENANCE_MODE` for public and tenant traffic, exempting health, auth, platform, invitation, and CSRF routes so an operator can still sign in and turn it off.

Maintenance mode covers the marketing site as well as the API. `GET /api/v1/status` stays reachable while it is on and is how the web app learns to render the maintenance screen instead of the landing page or the tenant app. The admin back office is deliberately not gated.

### Landing page content

`landing_content` holds the operator's overrides for the marketing copy (hero, feature cards, pricing plans, FAQ, footer). `LandingContentService` merges them over the shipped defaults, so a partial save only changes the fields that were edited and an empty setting renders the original page. The public `GET /api/v1/landing` endpoint serves the merged result; the landing page reads it server-side on each request and falls back to its own copy if the API is unreachable.

### Web surface

`/admin/*` renders behind `AdminGuard`, which requires an authenticated session with a platform role. Support accounts see read-only pages; mutating controls render only for super admins, and the server enforces the same capability set regardless of what the UI shows.

## Still outstanding

- Time-bounded support access and tenant impersonation are not implemented. If added, they must record the operator, the target organization, the reason, and an expiry, and must not become a general tenant bypass.
- Owner transfer and organization role changes are audited within the tenant audit log, not the platform log.
