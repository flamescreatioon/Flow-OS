import { api } from '@/lib/api';
import { toPaginated } from '@/utils/pagination';
import type { ApiResponse, Branch, Organization, PaginatedResponse } from '@/types';

export async function listOrganizations(): Promise<PaginatedResponse<Organization>> {
  return toPaginated(
    await api.get<PaginatedResponse<Organization>>('/organizations?per_page=100'),
  );
}

export async function listBranches(organizationId: string): Promise<PaginatedResponse<Branch>> {
  // The branches group sits behind the tenant middleware, which resolves
  // context from the X-Organization-ID header (selection only; authorization
  // still happens server-side against the active membership).
  return toPaginated(
    await api.get<PaginatedResponse<Branch>>(
      `/organizations/${organizationId}/branches?per_page=100`,
      { 'X-Organization-ID': organizationId },
    ),
  );
}

export async function createOrganization(input: {
  name: string;
  slug: string;
  timezone?: string;
  currency?: string;
}): Promise<Organization> {
  const body = await api.post<ApiResponse<Organization>>('/organizations', input);
  return body.data;
}
