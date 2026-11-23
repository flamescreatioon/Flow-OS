# ADR 0038: Platform Administration Back Office

Status: ACCEPTED
Date: 2026-11-07

## Context

flowOS now has a tenant-facing workspace (web, `apps/web`) and a Laravel API
with membership-based authorization (ADR 0023), Sanctum authentication
(ADR 0026), organization-scoped RBAC (ADR 0030), and organization lifecycle
(ADR 0027). Documentation has consistently described a platform-side
authority that does not exist in code:

- `docs/architecture/identity-access.md` names platform actors
  (`platform_admin`, `support_operator`, `system_service`) as "separate from
  memberships and never receive an implicit tenant-isolation bypass".
- `docs/security/privileged-access.md` defers platform administration:
  "Future support access requires explicit platform privilege, deliberate
  organization selection, an audit record, and preferably time-bounded
  approval."

The operator of a multi-tenant SaaS needs a minimal ability to see and manage
tenants they hold no membership in — at minimum to suspend and restore an
organization. Building this without a decision would risk exactly the
admin-bypass hazard `docs/security/tenant-isolation.md` warns about, so the
foundation is decided here before more capability is added.

## Decision

### Platform authority lives on the user, not on memberships

A nullable `platform_role` column is added to the `users` table
(`App\Enums\PlatformRole`; only `platform_admin` exists today). It is:

- a property of the global platform identity, never derived from, nor
  grantable through, an organization membership or a tenant selector;
- never mass-assignable: no controller or form request may set it from client
  input; there is no self-service grant path. The role is granted or revoked
  on the server via `php artisan flowos:platform-admin {email} [--revoke]`,
  which requires server access and refuses unknown or inactive users;
- reported only in the user's own `/auth/me` response so the web client can
  route to the right surface.

### A guarded, separate API surface

Platform endpoints live under `/api/v1/platform/*` behind the
`platform-admin` middleware alias, in addition to the standard
`auth:sanctum` + `active-user` stack and the `verified-writes` guard for
mutations. A platform admin needs no membership in the organizations they
manage; membership-based authorization (`AuthorizationService`) is
deliberately not consulted on this surface, and the platform role never
satisfies organization-scoped permission checks either. The two authorities
are disjoint.

The initial surface is intentionally minimal:

- `GET /platform/organizations` — list all organizations with search, status
  filter, sorting, pagination, and member counts.
- `GET /platform/organizations/{organization}` — detail with membership and
  branch counts.
- `POST /platform/organizations/{organization}/suspend` and `/activate` —
  lifecycle transitions reusing `OrganizationLifecycleService`, which keeps
  the closed-is-terminal invariant and writes audit events attributed to the
  acting platform administrator with `via: platform` metadata.

Suspending an organization has the same effect as an owner-initiated
suspension: the tenant middleware refuses tenant context for non-active
organizations. Closing remains an owner-side action; the platform surface
cannot close organizations in this phase.

### Web portal inside the existing web app

The platform portal is a separate route group (`(platform)`) of the existing
Next.js app at `/platform`, with its own client-side guard and distinct
chrome. It is presentation-only routing: the API middleware is the authority.
Platform administration is an online-required activity
(`docs/offline/offline-first-principles.md`), so no offline behavior applies.

### Audit expectations

Every platform action on a tenant produces an `AuditEvent` on the affected
organization with `actor_user_id` of the acting administrator and
`metadata.via = "platform"`, so platform-initiated lifecycle changes are
distinguishable from owner-initiated ones. This satisfies the privileged
access requirements sketched in `docs/security/privileged-access.md` for the
implemented surface.

## Non-goals (explicit)

- **No impersonation or act-on-behalf access.** Platform admins cannot sign
  in as a tenant user or execute tenant operations in an organization's
  context. That capability, if ever needed, requires its own ADR with
  time-bounded approval and richer audit trails.
- **No `support_operator` or `system_service` roles yet.** The enum is
  extensible, but only `platform_admin` exists.
- **No billing, plans, or subscriptions.** Nothing in this decision assumes
  a commercial model.
- **No platform-side user administration** (password resets, disable users)
  beyond what already exists for the users themselves.

## Consequences

- Cross-tenant reads on this surface are a deliberate, guarded exception to
  tenant isolation; the surface must stay small and each addition needs
  negative-path tests proving non-admins (including organization owners) are
  refused.
- The `users.platform_role` column must be considered sensitive context in
  logs and API responses: it is included in `/auth/me` only.
- The OpenAPI contract (`packages/contracts/openapi/v1.yaml`) documents the
  platform surface under a `Platform` tag.
