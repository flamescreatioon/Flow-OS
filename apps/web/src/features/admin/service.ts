import { api } from '@/lib/api';
import { toPaginated } from '@/utils/pagination';
import type {
  ApiResponse,
  Branch,
  BranchStatus,
  EffectivePermissions,
  Invitation,
  InvitationInspect,
  InvitationState,
  Membership,
  MembershipStatus,
  Organization,
  OrganizationStatus,
  PaginatedResponse,
  Permission,
  Role,
  RoleAssignment,
} from '@/types';

function organizationPath(organizationId: string): string {
  return `/organizations/${organizationId}`;
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

/**
 * The branches route group sits behind the tenant middleware, which resolves
 * context from the X-Organization-ID header (selection only; authorization
 * still happens server-side against the active membership).
 */
function tenantHeaders(organizationId: string): Record<string, string> {
  return { 'X-Organization-ID': organizationId };
}

// ============================================
// Memberships
// ============================================

export interface ListMembershipsParams {
  status?: MembershipStatus;
  q?: string;
  page?: number;
  perPage?: number;
}

export async function listMemberships(
  organizationId: string,
  params: ListMembershipsParams = {},
): Promise<PaginatedResponse<Membership>> {
  return toPaginated(
    await api.get<PaginatedResponse<Membership>>(
    `${organizationPath(organizationId)}/memberships${query({
      status: params.status,
      q: params.q,
      page: params.page,
      per_page: params.perPage,
    })}`,
  ));
}

export type MembershipTransition = 'suspend' | 'activate' | 'revoke';

export async function transitionMembership(
  organizationId: string,
  membershipId: string,
  transition: MembershipTransition,
): Promise<Membership> {
  const body = await api.post<ApiResponse<Membership>>(
    `${organizationPath(organizationId)}/memberships/${membershipId}/${transition}`,
  );
  return body.data;
}

/** Replaces the membership's roles; returns the assigned roles. */
export async function assignMembershipRoles(
  organizationId: string,
  membershipId: string,
  roleIds: string[],
): Promise<RoleAssignment[]> {
  const body = await api.put<ApiResponse<RoleAssignment[]>>(
    `${organizationPath(organizationId)}/memberships/${membershipId}/roles`,
    { role_ids: roleIds },
  );
  return body.data;
}

// ============================================
// Roles and permissions
// ============================================

export async function listRoles(
  organizationId: string,
  params: { q?: string; page?: number; perPage?: number } = {},
): Promise<PaginatedResponse<Role>> {
  return toPaginated(
    await api.get<PaginatedResponse<Role>>(
    `${organizationPath(organizationId)}/roles${query({
      q: params.q,
      page: params.page,
      per_page: params.perPage ?? 100,
    })}`,
  ));
}

export async function listPermissions(
  organizationId: string,
): Promise<Permission[]> {
  const body = await api.get<ApiResponse<Permission[]>>(
    `${organizationPath(organizationId)}/permissions`,
  );
  return body.data;
}

export async function getEffectivePermissions(
  organizationId: string,
): Promise<EffectivePermissions> {
  const body = await api.get<ApiResponse<EffectivePermissions>>(
    `${organizationPath(organizationId)}/me/permissions`,
  );
  return body.data;
}

export interface CreateRoleInput {
  name: string;
  description?: string | null;
  permission_ids: string[];
}

export async function createRole(
  organizationId: string,
  input: CreateRoleInput,
): Promise<Role> {
  const body = await api.post<ApiResponse<Role>>(
    `${organizationPath(organizationId)}/roles`,
    input,
  );
  return body.data;
}

export type UpdateRoleInput = Partial<CreateRoleInput>;

export async function updateRole(
  organizationId: string,
  roleId: string,
  input: UpdateRoleInput,
): Promise<Role> {
  const body = await api.patch<ApiResponse<Role>>(
    `${organizationPath(organizationId)}/roles/${roleId}`,
    input,
  );
  return body.data;
}

export async function deleteRole(
  organizationId: string,
  roleId: string,
): Promise<void> {
  await api.delete<void>(`${organizationPath(organizationId)}/roles/${roleId}`);
}

// ============================================
// Invitations
// ============================================

export interface ListInvitationsParams {
  state?: InvitationState;
  q?: string;
  page?: number;
  perPage?: number;
}

export async function listInvitations(
  organizationId: string,
  params: ListInvitationsParams = {},
): Promise<PaginatedResponse<Invitation>> {
  return toPaginated(
    await api.get<PaginatedResponse<Invitation>>(
    `${organizationPath(organizationId)}/invitations${query({
      state: params.state,
      q: params.q,
      page: params.page,
      per_page: params.perPage,
    })}`,
  ));
}

export async function createInvitation(
  organizationId: string,
  email: string,
): Promise<Invitation> {
  const body = await api.post<ApiResponse<Invitation>>(
    `${organizationPath(organizationId)}/invitations`,
    { email },
  );
  return body.data;
}

export async function resendInvitation(
  organizationId: string,
  invitationId: string,
): Promise<Invitation> {
  const body = await api.post<ApiResponse<Invitation>>(
    `${organizationPath(organizationId)}/invitations/${invitationId}/resend`,
  );
  return body.data;
}

export async function cancelInvitation(
  organizationId: string,
  invitationId: string,
): Promise<Invitation> {
  const body = await api.post<ApiResponse<Invitation>>(
    `${organizationPath(organizationId)}/invitations/${invitationId}/cancel`,
  );
  return body.data;
}

/**
 * Token-based invitation workflows. The acceptance URL contract is
 * ${FRONTEND_URL}/invitations/{token}; see docs/engineering/membership-lifecycle.md.
 */
export async function inspectInvitation(token: string): Promise<InvitationInspect> {
  const body = await api.get<ApiResponse<InvitationInspect>>(
    `/invitations/${encodeURIComponent(token)}`,
  );
  return body.data;
}

export async function acceptInvitation(token: string): Promise<Invitation> {
  const body = await api.post<ApiResponse<Invitation>>(
    `/invitations/${encodeURIComponent(token)}/accept`,
  );
  return body.data;
}

export async function declineInvitation(token: string): Promise<Invitation> {
  const body = await api.post<ApiResponse<Invitation>>(
    `/invitations/${encodeURIComponent(token)}/decline`,
  );
  return body.data;
}

// ============================================
// Branches
// ============================================

export async function listBranches(
  organizationId: string,
): Promise<PaginatedResponse<Branch>> {
  return toPaginated(
    await api.get<PaginatedResponse<Branch>>(
    `${organizationPath(organizationId)}/branches?per_page=100`,
    tenantHeaders(organizationId),
  ));
}

export interface BranchInput {
  name: string;
  code: string;
  phone?: string | null;
  email?: string | null;
  address_line_1?: string | null;
  address_line_2?: string | null;
  city?: string | null;
  state?: string | null;
  country_code?: string | null;
}

export async function createBranch(
  organizationId: string,
  input: BranchInput,
): Promise<Branch> {
  const body = await api.post<ApiResponse<Branch>>(
    `${organizationPath(organizationId)}/branches`,
    input,
    tenantHeaders(organizationId),
  );
  return body.data;
}

export async function updateBranch(
  organizationId: string,
  branchId: string,
  input: Partial<BranchInput>,
): Promise<Branch> {
  const body = await api.patch<ApiResponse<Branch>>(
    `${organizationPath(organizationId)}/branches/${branchId}`,
    input,
    tenantHeaders(organizationId),
  );
  return body.data;
}

export type BranchTransition = 'activate' | 'deactivate' | 'close' | 'make-primary';

export async function transitionBranch(
  organizationId: string,
  branchId: string,
  transition: BranchTransition,
): Promise<Branch> {
  const body = await api.post<ApiResponse<Branch>>(
    `${organizationPath(organizationId)}/branches/${branchId}/${transition}`,
    undefined,
    tenantHeaders(organizationId),
  );
  return body.data;
}

// ============================================
// Organization profile and lifecycle
// ============================================

export interface UpdateOrganizationInput {
  name?: string;
  legal_name?: string | null;
  registration_number?: string | null;
  tax_identification_number?: string | null;
  phone?: string | null;
  email?: string | null;
  country_code?: string | null;
  currency_code?: string;
  timezone?: string;
}

export async function updateOrganization(
  organizationId: string,
  input: UpdateOrganizationInput,
): Promise<Organization> {
  const body = await api.patch<ApiResponse<Organization>>(
    `${organizationPath(organizationId)}`,
    input,
  );
  return body.data;
}

export type OrganizationTransition = 'suspend' | 'activate' | 'close';

export async function transitionOrganization(
  organizationId: string,
  transition: OrganizationTransition,
): Promise<Organization> {
  const body = await api.post<ApiResponse<Organization>>(
    `${organizationPath(organizationId)}/${transition}`,
  );
  return body.data;
}

// Convenience re-exports keep page imports aligned with status vocabulary.
export type { BranchStatus, MembershipStatus, OrganizationStatus };
