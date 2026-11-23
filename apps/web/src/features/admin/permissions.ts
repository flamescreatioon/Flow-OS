/**
 * Permission keys from the API's canonical RBAC catalogue
 * (apps/api/app/Enums/PermissionKey.php) that the admin area uses for
 * presentation-only gating. The server re-authorizes every request.
 */
export const ADMIN_PERMISSIONS = {
  organizationView: 'organization.view',
  organizationUpdate: 'organization.update',
  organizationLifecycle: 'organization.lifecycle',
  branchView: 'branch.view',
  branchCreate: 'branch.create',
  branchUpdate: 'branch.update',
  branchLifecycle: 'branch.lifecycle',
  branchSetPrimary: 'branch.set_primary',
  membershipView: 'membership.view',
  membershipInvite: 'membership.invite',
  membershipSuspend: 'membership.suspend',
  membershipActivate: 'membership.activate',
  membershipRevoke: 'membership.revoke',
  roleView: 'role.view',
  roleCreate: 'role.create',
  roleUpdate: 'role.update',
  roleDelete: 'role.delete',
  roleAssign: 'role.assign',
} as const;
