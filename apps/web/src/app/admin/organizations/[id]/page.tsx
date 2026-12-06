'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useSession } from '@/features/auth/session-context';
import {
  activateOrganization,
  closeOrganization,
  getOrganization,
  suspendOrganization,
} from '@/features/platform/service';
import {
  ErrorNotice,
  PageHeader,
  StatCard,
  StatusBadge,
  formatDateTime,
} from '@/features/platform/components';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import type { PlatformOrganization } from '@/types';

function DetailRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-outline-variant/60 py-2 last:border-0">
      <dt className="text-sm text-on-surface-variant">{label}</dt>
      <dd className="text-right text-sm text-on-surface">{value ?? '—'}</dd>
    </div>
  );
}

export default function AdminOrganizationDetailPage() {
  const params = useParams<{ id: string }>();
  const organizationId = params.id;
  const { user } = useSession();
  const canManage = user?.platform_role === 'super_admin';

  const [organization, setOrganization] = useState<PlatformOrganization | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getOrganization(organizationId)
      .then((data) => {
        if (!cancelled) setOrganization(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load the organization.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId, reloadKey]);

  async function runAction(action: 'suspend' | 'activate' | 'close') {
    setBusy(true);
    setError(null);
    try {
      if (action === 'suspend') await suspendOrganization(organizationId);
      if (action === 'activate') await activateOrganization(organizationId);
      if (action === 'close') await closeOrganization(organizationId);
      setReloadKey((key) => key + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The action failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={organization?.name ?? 'Organization'}
        description={organization ? `Slug: ${organization.slug}` : undefined}
        actions={
          <Link
            href="/admin/organizations"
            className="text-sm font-medium text-on-surface-variant hover:text-on-surface"
          >
            Back to organizations
          </Link>
        }
      />

      <ErrorNotice message={error} />

      {organization === null ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading organization…
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Status" value={organization.status} />
            <StatCard label="Members" value={organization.memberships_count ?? 0} />
            <StatCard label="Branches" value={organization.branches_count ?? 0} />
            <StatCard label="Invoices" value={organization.invoices_count ?? 0} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardTitle>Profile</CardTitle>
              <dl className="mt-3">
                <DetailRow label="Legal name" value={organization.legal_name} />
                <DetailRow label="Registration number" value={organization.registration_number} />
                <DetailRow
                  label="Tax identification"
                  value={organization.tax_identification_number}
                />
                <DetailRow label="Email" value={organization.email} />
                <DetailRow label="Phone" value={organization.phone} />
                <DetailRow label="Country" value={organization.country_code} />
                <DetailRow label="Currency" value={organization.currency_code} />
                <DetailRow label="Timezone" value={organization.timezone} />
                <DetailRow label="Created" value={formatDateTime(organization.created_at)} />
                <DetailRow label="Updated" value={formatDateTime(organization.updated_at)} />
              </dl>
            </Card>

            <Card>
              <CardTitle>Lifecycle</CardTitle>
              <p className="mt-2 text-sm text-on-surface-variant">
                Suspending blocks tenant access without deleting data. Closing is terminal.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <StatusBadge status={organization.status} />
                {canManage ? (
                  <>
                    {organization.status === 'active' && (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void runAction('suspend')}
                      >
                        Suspend
                      </Button>
                    )}
                    {organization.status === 'suspended' && (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void runAction('activate')}
                      >
                        Activate
                      </Button>
                    )}
                    {organization.status !== 'closed' && (
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void runAction('close')}
                      >
                        Close organization
                      </Button>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-on-surface-variant">
                    Support accounts have read-only access.
                  </p>
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
