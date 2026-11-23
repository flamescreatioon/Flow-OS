import { api } from '@/lib/api';
import { toPaginated } from '@/utils/pagination';
import type {
  ApiResponse,
  Organization,
  PaginatedResponse,
  PlatformOrganization,
} from '@/types';

export interface ListPlatformOrganizationsParams {
  status?: Organization['status'];
  q?: string;
  sort?: 'name' | '-name' | 'created_at' | '-created_at';
  page?: number;
  perPage?: number;
}

export async function listPlatformOrganizations(
  params: ListPlatformOrganizationsParams = {},
): Promise<PaginatedResponse<PlatformOrganization>> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries({
    status: params.status,
    q: params.q,
    sort: params.sort,
    page: params.page,
    per_page: params.perPage,
  })) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const encoded = search.toString();
  return toPaginated(
    await api.get<PaginatedResponse<PlatformOrganization>>(
    `/platform/organizations${encoded ? `?${encoded}` : ''}`,
  ));
}

export async function showPlatformOrganization(
  organizationId: string,
): Promise<PlatformOrganization> {
  const body = await api.get<ApiResponse<PlatformOrganization>>(
    `/platform/organizations/${organizationId}`,
  );
  return body.data;
}

export type PlatformOrganizationTransition = 'suspend' | 'activate';

export async function transitionPlatformOrganization(
  organizationId: string,
  transition: PlatformOrganizationTransition,
): Promise<PlatformOrganization> {
  const body = await api.post<ApiResponse<PlatformOrganization>>(
    `/platform/organizations/${organizationId}/${transition}`,
  );
  return body.data;
}
