'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { listPlatformOrganizations } from '@/features/platform/service';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination } from '@/components/ui/pagination';
import type { OrganizationStatus, PaginatedResponse, PlatformOrganization } from '@/types';

const EMPTY_PAGE: PaginatedResponse<PlatformOrganization> = {
  data: [],
  current_page: 1,
  last_page: 1,
  per_page: 25,
  total: 0,
};

const statusTone: Record<OrganizationStatus, BadgeTone> = {
  active: 'success',
  suspended: 'warning',
  closed: 'danger',
};

export default function PlatformOrganizationsPage() {
  const [organizations, setOrganizations] =
    useState<PaginatedResponse<PlatformOrganization>>(EMPTY_PAGE);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'' | OrganizationStatus>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await listPlatformOrganizations({
          status: statusFilter || undefined,
          q: search.trim() || undefined,
          sort: '-created_at',
          page,
          perPage: 25,
        });
        if (!cancelled) setOrganizations(result);
      } catch {
        if (!cancelled) setLoadError('Unable to load organizations. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, search, page]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-on-surface">Organizations</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Every tenant on the platform, including organizations you hold no
          membership in.
        </p>
      </header>

      <section aria-label="Organizations" className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="platform-org-search">Search</Label>
            <Input
              id="platform-org-search"
              value={search}
              onChange={(event) => {
                setPage(1);
                setLoading(true);
                setSearch(event.target.value);
              }}
              placeholder="Name or slug"
              maxLength={255}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="platform-org-status">Status</Label>
            <select
              id="platform-org-status"
              value={statusFilter}
              onChange={(event) => {
                setPage(1);
                setLoading(true);
                setStatusFilter(event.target.value as '' | OrganizationStatus);
              }}
              className="h-10 rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>

        {loadError && (
          <p role="alert" className="text-sm text-red-600">
            {loadError}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-on-surface-variant" aria-live="polite">
            Loading organizations…
          </p>
        ) : organizations.data.length === 0 ? (
          <p className="text-sm text-on-surface-variant">No organizations match these filters.</p>
        ) : (
          <ul className="space-y-2">
            {organizations.data.map((organization) => (
              <li
                key={organization.id}
                className="flex flex-col gap-3 rounded-2xl bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/platform/organizations/${organization.id}`}
                      className="truncate font-medium text-on-surface hover:underline"
                    >
                      {organization.name}
                    </Link>
                    <Badge tone={statusTone[organization.status]} className="capitalize">
                      {organization.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-on-surface-variant">
                    {organization.slug}
                    {typeof organization.memberships_count === 'number'
                      ? ` · ${organization.memberships_count} member${organization.memberships_count === 1 ? '' : 's'}`
                      : ''}
                    {` · created ${new Date(organization.created_at).toLocaleDateString()}`}
                  </p>
                </div>
                <Link
                  href={`/platform/organizations/${organization.id}`}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  View
                </Link>
              </li>
            ))}
          </ul>
        )}

        <Pagination
          currentPage={organizations.current_page}
          lastPage={organizations.last_page}
          disabled={loading}
          onPageChange={(target) => {
            setLoading(true);
            setPage(target);
          }}
        />
      </section>
    </div>
  );
}
