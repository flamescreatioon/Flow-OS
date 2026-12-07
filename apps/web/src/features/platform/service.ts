import { api } from '@/lib/api';
import type {
  ApiResponse,
  GrantAdminResult,
  LandingContent,
  PaginatedResponse,
  PlatformAdmin,
  PlatformAuditEvent,
  PlatformInvitation,
  PlatformOrganization,
  PlatformOverview,
  PlatformRole,
  PlatformSettings,
  PlatformUser,
  PlatformWaitlistEntry,
  PublicStatus,
} from '@/types';

/**
 * Laravel resource collections put pagination under `meta`; the rest of the
 * web app consumes a flat page shape, so normalize at the boundary.
 */
interface LaravelPage<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

function toPage<T>(page: LaravelPage<T>): PaginatedResponse<T> {
  return {
    data: page.data,
    current_page: page.meta.current_page,
    last_page: page.meta.last_page,
    per_page: page.meta.per_page,
    total: page.meta.total,
  };
}

export interface PlatformListParams {
  page?: number;
  per_page?: number;
  q?: string;
  status?: string;
  sort?: string;
  [key: string]: string | number | undefined;
}

function query(params: PlatformListParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export async function getOverview(): Promise<PlatformOverview> {
  const body = await api.get<ApiResponse<PlatformOverview>>('/platform/overview');
  return body.data;
}

export async function listOrganizations(
  params: PlatformListParams = {},
): Promise<PaginatedResponse<PlatformOrganization>> {
  const page = await api.get<LaravelPage<PlatformOrganization>>(
    `/platform/organizations${query(params)}`,
  );
  return toPage(page);
}

export async function getOrganization(id: string): Promise<PlatformOrganization> {
  const body = await api.get<ApiResponse<PlatformOrganization>>(
    `/platform/organizations/${id}`,
  );
  return body.data;
}

export interface CreateOrganizationInput {
  name: string;
  legal_name?: string;
  owner_email: string;
  phone?: string;
  email?: string;
  country_code?: string;
  currency_code?: string;
  timezone?: string;
}

export async function createOrganization(
  input: CreateOrganizationInput,
): Promise<PlatformOrganization> {
  const body = await api.post<ApiResponse<PlatformOrganization>>(
    '/platform/organizations',
    input,
  );
  return body.data;
}

export async function suspendOrganization(id: string): Promise<PlatformOrganization> {
  const body = await api.post<ApiResponse<PlatformOrganization>>(
    `/platform/organizations/${id}/suspend`,
  );
  return body.data;
}

export async function activateOrganization(id: string): Promise<PlatformOrganization> {
  const body = await api.post<ApiResponse<PlatformOrganization>>(
    `/platform/organizations/${id}/activate`,
  );
  return body.data;
}

export async function closeOrganization(id: string): Promise<PlatformOrganization> {
  const body = await api.post<ApiResponse<PlatformOrganization>>(
    `/platform/organizations/${id}/close`,
  );
  return body.data;
}

export async function listUsers(
  params: PlatformListParams = {},
): Promise<PaginatedResponse<PlatformUser>> {
  const page = await api.get<LaravelPage<PlatformUser>>(
    `/platform/users${query(params)}`,
  );
  return toPage(page);
}

export async function getUser(id: string): Promise<PlatformUser> {
  const body = await api.get<ApiResponse<PlatformUser>>(`/platform/users/${id}`);
  return body.data;
}

export async function suspendUser(id: string): Promise<PlatformUser> {
  const body = await api.post<ApiResponse<PlatformUser>>(`/platform/users/${id}/suspend`);
  return body.data;
}

export async function activateUser(id: string): Promise<PlatformUser> {
  const body = await api.post<ApiResponse<PlatformUser>>(`/platform/users/${id}/activate`);
  return body.data;
}

export async function disableUser(id: string): Promise<PlatformUser> {
  const body = await api.post<ApiResponse<PlatformUser>>(`/platform/users/${id}/disable`);
  return body.data;
}

export async function revokeUserSessions(id: string): Promise<number> {
  const body = await api.post<ApiResponse<{ tokens_revoked: number }>>(
    `/platform/users/${id}/revoke-sessions`,
  );
  return body.data.tokens_revoked;
}

export async function resetUserMfa(id: string): Promise<PlatformUser> {
  const body = await api.post<ApiResponse<PlatformUser>>(`/platform/users/${id}/reset-mfa`);
  return body.data;
}

export async function listAdmins(
  params: PlatformListParams = {},
): Promise<PaginatedResponse<PlatformAdmin>> {
  const page = await api.get<LaravelPage<PlatformAdmin>>(
    `/platform/admins${query(params)}`,
  );
  return toPage(page);
}

export async function grantAdmin(input: {
  email: string;
  role: PlatformRole;
  notes?: string;
}): Promise<GrantAdminResult> {
  const body = await api.post<ApiResponse<GrantAdminResult>>('/platform/admins', input);
  return body.data;
}

export async function updateAdmin(
  id: string,
  input: { role: PlatformRole; notes?: string },
): Promise<PlatformAdmin> {
  const body = await api.patch<ApiResponse<PlatformAdmin>>(`/platform/admins/${id}`, input);
  return body.data;
}

export async function revokeAdmin(id: string): Promise<PlatformAdmin> {
  const body = await api.delete<ApiResponse<PlatformAdmin>>(`/platform/admins/${id}`);
  return body.data;
}

export async function listAuditEvents(
  params: PlatformListParams = {},
): Promise<PaginatedResponse<PlatformAuditEvent>> {
  const page = await api.get<LaravelPage<PlatformAuditEvent>>(
    `/platform/audit-events${query(params)}`,
  );
  return toPage(page);
}

export async function listWaitlist(
  params: PlatformListParams = {},
): Promise<PaginatedResponse<PlatformWaitlistEntry>> {
  const page = await api.get<LaravelPage<PlatformWaitlistEntry>>(
    `/platform/waitlist${query(params)}`,
  );
  return toPage(page);
}

export async function getSettings(): Promise<PlatformSettings> {
  const body = await api.get<ApiResponse<PlatformSettings>>('/platform/settings');
  return body.data;
}

export async function updateSettings(
  input: Partial<PlatformSettings>,
): Promise<PlatformSettings> {
  const body = await api.patch<ApiResponse<PlatformSettings>>('/platform/settings', input);
  return body.data;
}

/** Public: the marketing site's maintenance switch and copy. */
export async function getPublicStatus(): Promise<PublicStatus> {
  const body = await api.get<ApiResponse<PublicStatus>>('/status');
  return body.data;
}

export async function getLandingContent(): Promise<LandingContent> {
  const body = await api.get<ApiResponse<LandingContent>>('/landing');
  return body.data;
}

/** Public: the emailed invitation link, redeemed before the recipient has a session. */
export async function getInvitation(token: string): Promise<PlatformInvitation> {
  const body = await api.get<ApiResponse<PlatformInvitation>>(
    `/platform-invitations/${token}`,
  );
  return body.data;
}

export async function acceptInvitation(
  token: string,
  input: { name?: string; password?: string; password_confirmation?: string },
): Promise<void> {
  await api.post(`/platform-invitations/${token}/accept`, input);
}
