'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  showPlatformOrganization,
  transitionPlatformOrganization,
} from '@/features/platform/service';
import { ConfirmButton } from '@/features/admin/confirm-button';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import type { OrganizationStatus, PlatformOrganization } from '@/types';

const statusTone: Record<OrganizationStatus, BadgeTone> = {
  active: 'success',
  suspended: 'warning',
  closed: 'danger',
};

export default function PlatformOrganizationDetailPage() {
  const params = useParams<{ organizationId: string }>();
  const organizationId = typeof params.organizationId === 'string' ? params.organizationId : '';

  const [organization, setOrganization] = useState<PlatformOrganization | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await showPlatformOrganization(organizationId);
        if (!cancelled) setOrganization(result);
      } catch {
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  async function runTransition(transition: 'suspend' | 'activate'): Promise<void> {
    if (!organization) return;
    setActionError(null);
    try {
      setOrganization(
        await transitionPlatformOrganization(organization.id, transition),
      );
    } catch {
      setActionError('Unable to change the organization status. Please try again.');
    }
  }

  if (loading) {
    return (
      <p className="text-sm text-on-surface-variant" aria-live="polite">
        Loading organization…
      </p>
    );
  }

  if (loadError || !organization) {
    return (
      <div className="space-y-4">
        <p role="alert" className="text-sm text-red-600">
          Organization not found.
        </p>
        <Link href="/platform" className="text-sm font-medium text-primary hover:underline">
          Back to organizations
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/platform" className="font-medium text-primary hover:underline">
          Organizations
        </Link>
        <span className="text-on-surface-variant"> / {organization.name}</span>
      </nav>

      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-on-surface">{organization.name}</h1>
        <Badge tone={statusTone[organization.status]} className="capitalize">
          {organization.status}
        </Badge>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Profile</CardTitle>
          <dl className="mt-4 space-y-2 text-sm">
            {[
              ['Slug', organization.slug],
              ['Legal name', organization.legal_name],
              ['Registration number', organization.registration_number],
              ['Tax identification number', organization.tax_identification_number],
              ['Phone', organization.phone],
              ['Email', organization.email],
              ['Country', organization.country_code],
              ['Currency', organization.currency_code],
              ['Timezone', organization.timezone],
              ['Members', organization.memberships_count],
              ['Branches', organization.branches_count],
              ['Created', new Date(organization.created_at).toLocaleString()],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between gap-4">
                <dt className="text-on-surface-variant">{label}</dt>
                <dd className="text-right font-medium text-on-surface">
                  {value === null || value === undefined || value === '' ? '—' : String(value)}
                </dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <CardTitle>Lifecycle</CardTitle>
          <p className="mt-3 text-sm text-on-surface-variant">
            {organization.status === 'active'
              ? 'Suspending pauses all member access immediately.'
              : organization.status === 'suspended'
                ? 'Activating restores member access.'
                : 'This organization is permanently closed.'}
          </p>
          {actionError && (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {actionError}
            </p>
          )}
          {organization.status === 'active' && (
            <div className="mt-4">
              <ConfirmButton
                variant="secondary"
                label="Suspend"
                confirmLabel="Confirm suspend"
                onConfirm={() => void runTransition('suspend')}
              />
            </div>
          )}
          {organization.status === 'suspended' && (
            <div className="mt-4">
              <Button
                variant="secondary"
                onClick={() => void runTransition('activate')}
              >
                Activate
              </Button>
            </div>
          )}
          <p className="mt-4 text-xs text-on-surface-variant">
            Every action here is recorded in the organization&apos;s audit trail
            with your account, marked as a platform action.
          </p>
        </Card>
      </div>
    </div>
  );
}
