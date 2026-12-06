'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getOverview } from '@/features/platform/service';
import {
  ErrorNotice,
  PageHeader,
  StatCard,
  StatusBadge,
  formatDateTime,
} from '@/features/platform/components';
import { Card, CardTitle } from '@/components/ui/card';
import type { PlatformOverview } from '@/types';

export default function AdminOverviewPage() {
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getOverview()
      .then((data) => {
        if (!cancelled) setOverview(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load the overview.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform overview"
        description="Aggregate health across every organization. No tenant business records are shown here."
      />

      <ErrorNotice message={error} />

      {overview === null ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading overview…
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Organizations"
              value={overview.organizations.total}
              hint={`${overview.organizations.active} active · ${overview.organizations.suspended} suspended`}
            />
            <StatCard
              label="Users"
              value={overview.users.total}
              hint={`${overview.users.created_last_7_days} joined in the last 7 days`}
            />
            <StatCard
              label="Active memberships"
              value={overview.memberships.active}
              hint="Across all organizations"
            />
            <StatCard
              label="Invoices"
              value={overview.invoices.total}
              hint={`${overview.invoices.issued} issued`}
            />
            <StatCard
              label="Waitlist"
              value={overview.waitlist.total}
              hint={`${overview.waitlist.created_last_7_days} in the last 7 days`}
            />
            <StatCard
              label="Platform admins"
              value={overview.platform_admins.active}
              hint={`${overview.platform_admins.super_admins} super admin(s)`}
            />
            <StatCard
              label="New organizations"
              value={overview.organizations.created_last_7_days}
              hint="Created in the last 7 days"
            />
            <StatCard
              label="Suspended accounts"
              value={overview.users.suspended + overview.users.disabled}
              hint={`${overview.users.suspended} suspended · ${overview.users.disabled} disabled`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between">
                <CardTitle>Recent organizations</CardTitle>
                <Link
                  href="/admin/organizations"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  View all
                </Link>
              </div>
              <ul className="mt-4 divide-y divide-outline-variant/60">
                {overview.recent_organizations.length === 0 && (
                  <li className="py-3 text-sm text-on-surface-variant">No organizations yet.</li>
                )}
                {overview.recent_organizations.map((organization) => (
                  <li key={organization.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/admin/organizations/${organization.id}`}
                        className="truncate text-sm font-medium text-on-surface hover:underline"
                      >
                        {organization.name}
                      </Link>
                      <p className="truncate text-xs text-on-surface-variant">
                        {organization.slug} · {formatDateTime(organization.created_at)}
                      </p>
                    </div>
                    <StatusBadge status={organization.status} />
                  </li>
                ))}
              </ul>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <CardTitle>Recent users</CardTitle>
                <Link
                  href="/admin/users"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  View all
                </Link>
              </div>
              <ul className="mt-4 divide-y divide-outline-variant/60">
                {overview.recent_users.length === 0 && (
                  <li className="py-3 text-sm text-on-surface-variant">No users yet.</li>
                )}
                {overview.recent_users.map((user) => (
                  <li key={user.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="truncate text-sm font-medium text-on-surface hover:underline"
                      >
                        {user.name}
                      </Link>
                      <p className="truncate text-xs text-on-surface-variant">{user.email}</p>
                    </div>
                    <StatusBadge status={user.status} />
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
