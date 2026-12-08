# ADR 0043: Platform Administration as a Separate Authority

Status: ACCEPTED
Date: 2026-12-07

## Context

flowOS is a shared-schema multi-tenant platform (ADR 0023). Every tenant-scoped request resolves an organization through `TenantMiddleware` and authorizes against the caller's membership and organization role (ADR 0030). That model deliberately has no notion of "operator": there is no way for the platform owner to see the tenant list, suspend an abusive organization, disable a compromised account, or flip a platform-wide switch without either impersonating a tenant user or reaching into the database.

The platform needs an operator surface. The obvious shortcut — giving an operator a super-user flag that skips tenant scoping — would collapse the boundary the whole tenancy model rests on: one flag would silently make every organization readable, and every future tenant query would have to remember to check it. ADR 0021 and `docs/security/tenant-isolation.md` treat that as a production blocker.

The platform also needs a small set of global switches (signup, waitlist, maintenance mode, support contact, announcement) that are not tenant settings and must not be stored per organization.

## Decision

1. **Platform authority is its own table, not a user column.** `platform_admins` holds `user_id`, `role`, `status`, `granted_by_user_id`, `granted_at`, `revoked_by_user_id`, `revoked_at`, and `notes`. A user is a platform administrator only while an `active` grant exists. Revocation is recorded, not deleted, so the grant history survives.

2. **Two roles, explicit capability sets.** `PlatformRole::SuperAdmin` holds every `PlatformPermission`; `PlatformRole::Support` holds only `platform.view`, `platform.audit.view`, and `platform.waitlist.view`. `PlatformPermission` values are namespaced `platform.*` and are deliberately disjoint from organization `PermissionKey` values — a platform permission can never be satisfied by, or satisfy, a tenant permission check.

3. **A platform role never establishes tenant context.** `EnsurePlatformAdmin` admits a request to the `/api/v1/platform/*` group only when the caller holds an active grant. It does not set `TenantContext`, does not select an organization, and does not relax any tenant query. Platform endpoints read across organizations through explicit platform queries; tenant endpoints are unchanged and still require a resolved organization plus a membership.

4. **Platform routes are a separate group.** `/api/v1/platform/*` sits behind `auth:sanctum` + `platform` and is exempt from tenant middleware. It exposes overview counts, organization lifecycle (suspend/activate/close), user administration (suspend/activate/disable/revoke sessions/reset MFA), platform admin grants, the platform audit log, the waitlist, and platform settings.

5. **Every privileged mutation is audited.** `PlatformAuditLogger` writes append-only rows to `platform_audit_events` with actor, event type, entity, optional organization, and a scalar-only metadata allowlist (no payload dumps). Event types are `platform.admin.granted`, `platform.admin.role_changed`, `platform.admin.revoked`, `platform.user.suspended`, `platform.user.activated`, `platform.user.disabled`, `platform.user.sessions_revoked`, `platform.user.mfa_reset`, and the organization lifecycle events. Denied platform access is logged as `platform.access.denied` without granting anything.

6. **The platform cannot be locked out or self-escalated.** Granting, role changes, and revocation run in a transaction with `lockForUpdate`. Revoking or demoting the last active super admin throws; an administrator cannot revoke their own grant. The first grant is created out of band by `platform:grant-admin`, not through the API.

7. **Platform settings are a closed allowlist.** `platform_settings` stores `signup_enabled`, `waitlist_enabled`, `maintenance_mode`, `support_email`, and `announcement`. Unknown keys are ignored rather than stored. Values are cached for 60 seconds because maintenance mode is read on every API request. `EnsureNotInMaintenance` returns `503 MAINTENANCE_MODE` for public and tenant traffic while exempting health, auth, platform, and CSRF routes so an operator can still sign in and turn it off.

8. **The web surface is a guarded shell.** `/admin/*` renders behind `AdminGuard`, which requires an authenticated session with a platform role and shows a denial state otherwise. Support accounts see read-only pages; mutating controls render only for super admins. The tenant sidebar links to `/admin` only for platform administrators.

## Alternatives Considered

- **`is_super_admin` boolean on `users`**: rejected. It is a single flag with no role granularity, no grant/revoke history, no actor, and it invites `if ($user->is_super_admin)` checks inside tenant code — exactly the bypass this ADR exists to prevent.
- **A reserved "platform" organization with memberships**: rejected. It reuses tenant machinery for something that is not a tenant, and every cross-organization read would still need a bypass.
- **Impersonation-only support access**: rejected as the primary mechanism. Impersonation is a plausible future feature for reproducing tenant bugs, but it cannot express "suspend this organization" or "disable this account", and it makes the operator indistinguishable from the tenant user in the audit trail.
- **Per-organization operator memberships**: rejected. It scales linearly with tenants and still leaves no platform-wide view.
- **Storing platform switches in tenant settings**: rejected. Signup and maintenance are not tenant properties.

## Consequences

### Positive

- Tenant isolation is untouched: no tenant query gained a bypass, and `TenantMiddleware` still runs on every tenant route.
- Privilege is explicit, revocable, attributable, and auditable — the grant table is the single source of truth.
- Support staff can investigate without the ability to mutate, because the capability set is enforced server-side rather than by hiding buttons.
- Platform-wide switches have one home and one cache, so maintenance mode is a single read on the request path.

### Negative / Trade-offs

- Two authorization systems now exist (organization RBAC and platform RBAC). They must stay disjoint, and reviewers must reject any attempt to bridge them.
- Platform endpoints intentionally read across organizations, so they are the highest-value target in the system; they need the strongest tests and the tightest review.
- The 60-second settings cache means a maintenance-mode flip is not instantaneous across all workers.
- Bootstrapping the first super admin is a console command, not a UI flow, so it is an operator runbook step rather than a self-service action.

## Security / Tenancy Impact

- `EnsurePlatformAdmin` denies with `403 PLATFORM_ACCESS_DENIED` and logs `platform.access.denied`; it never falls back to tenant authorization.
- Platform routes are exempt from `TenantMiddleware` by design, and that exemption is scoped to the `/api/v1/platform/*` prefix only.
- `platform_audit_events` is append-only and stores scalar identifiers only; no request bodies, tokens, or secrets are recorded.
- Last-super-admin protection and self-revocation protection are enforced inside a transaction with row locks, so concurrent revocations cannot empty the platform.
- Account suspension, disabling, session revocation, and MFA reset all invalidate existing tokens and devices, so a compromised account loses access immediately.
- `docs/security/privileged-access.md` records the boundary; `docs/security/tenant-isolation.md` remains authoritative for tenant scoping.

## Offline / Data Impact

- None. Platform administration is a connected-only surface: it is not part of the sync protocol (ADR 0012), is not queued by the web write outbox (ADR 0034), and has no offline read model. A client that cannot reach the API cannot administer the platform.
- `platform_admins`, `platform_audit_events`, and `platform_settings` are platform-global tables with no `organization_id` scoping requirement; `platform_audit_events.organization_id` is a nullable reference for context, not a tenancy constraint.

## References

- `apps/api/app/Enums/PlatformRole.php`, `PlatformPermission.php`, `PlatformAdminStatus.php`
- `apps/api/app/Application/Platform/` (`PlatformAuthorizationService`, `PlatformAdminService`, `PlatformUserService`, `PlatformSettingsService`, `PlatformOverviewService`, `PlatformAuditLogger`)
- `apps/api/app/Http/Middleware/EnsurePlatformAdmin.php`, `EnsureNotInMaintenance.php`
- `apps/api/app/Console/Commands/GrantPlatformAdmin.php`
- `apps/api/routes/api.php` (`/api/v1/platform/*`)
- `apps/web/src/features/platform/`, `apps/web/src/app/admin/`
- ADR 0021 (security foundation), ADR 0023 (shared-schema tenancy), ADR 0030 (organization RBAC), ADR 0012 (offline sync), ADR 0034 (web write queue)
- `docs/security/privileged-access.md`, `docs/security/tenant-isolation.md`, `docs/security/authorization.md`

## Supersedes / Superseded By

- Extends ADR 0023 and ADR 0030 with a second, disjoint authority. Does not supersede either: organization RBAC remains the only authority inside a tenant.

## Amendments

- **Invitations.** Granting access to an address with no account creates a `platform_admin_invitations` row and emails a single-use, 7-day link; the grant is written only on acceptance. Only the token hash is stored. This keeps the "no grant without an account" invariant while letting an operator onboard someone who has never signed up.
- **Self-protection.** An operator cannot suspend or disable their own account, matching the existing self-revocation rule. The back office hides the controls; the API rejects them.
- **Organisation creation.** `POST /api/v1/platform/organizations` creates a tenant on a customer's behalf and requires an existing account to hold the owner role, so no organisation is created without an owner.
- **Maintenance covers the marketing site.** `GET /api/v1/status` is exempt from `EnsureNotInMaintenance` and is how the web app decides to render the maintenance screen instead of the landing page or the tenant app. The back office stays reachable.
- **Landing page CMS.** `landing_content` is a `platform_settings` key holding operator overrides for the marketing copy, merged over shipped defaults by `LandingContentService` and served publicly at `GET /api/v1/landing`.
