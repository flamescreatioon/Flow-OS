'use client';

import { useState } from 'react';
import { transitionOrganization, updateOrganization } from '@/features/admin/service';
import { ConfirmButton } from '@/features/admin/confirm-button';
import { toFormErrors, fieldError } from '@/features/auth/form-errors';
import { ADMIN_PERMISSIONS } from '@/features/admin/permissions';
import { useAdminPermissions } from '@/features/admin/admin-permissions-context';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Organization, OrganizationStatus } from '@/types';

const statusTone: Record<OrganizationStatus, BadgeTone> = {
  active: 'success',
  suspended: 'warning',
  closed: 'danger',
};

interface OrganizationProfileFormProps {
  organization: Organization;
  onUpdated: (organization: Organization) => void;
}

function OrganizationProfileForm({
  organization,
  onUpdated,
}: OrganizationProfileFormProps) {
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<{ form: string | null; fields: Record<string, string[]> }>(
    { form: null, fields: {} },
  );
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    setPending(true);
    setErrors({ form: null, fields: {} });
    setSaved(false);
    try {
      const updated = await updateOrganization(organization.id, {
        name: String(data.get('name') ?? '').trim(),
        legal_name: String(data.get('legal_name') ?? '').trim() || null,
        registration_number: String(data.get('registration_number') ?? '').trim() || null,
        tax_identification_number:
          String(data.get('tax_identification_number') ?? '').trim() || null,
        phone: String(data.get('phone') ?? '').trim() || null,
        email: String(data.get('email') ?? '').trim() || null,
        country_code: String(data.get('country_code') ?? '').trim().toUpperCase() || null,
        currency_code: String(data.get('currency_code') ?? '').trim().toUpperCase(),
        timezone: String(data.get('timezone') ?? '').trim(),
      });
      onUpdated(updated);
      setSaved(true);
    } catch (caught) {
      setErrors(toFormErrors(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" aria-label="Organization profile">
      {errors.form && (
        <p role="alert" className="text-sm text-red-600">
          {errors.form}
        </p>
      )}
      {saved && !errors.form && (
        <p role="status" className="text-sm text-green-700">
          Profile saved.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="organization-name">Name</Label>
          <Input
            id="organization-name"
            name="name"
            required
            maxLength={255}
            defaultValue={organization.name}
          />
          {fieldError(errors, 'name') && (
            <p className="text-sm text-red-600">{fieldError(errors, 'name')}</p>
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor="organization-legal-name">Legal name (optional)</Label>
          <Input
            id="organization-legal-name"
            name="legal_name"
            maxLength={255}
            defaultValue={organization.legal_name ?? ''}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="organization-registration">Registration number (optional)</Label>
          <Input
            id="organization-registration"
            name="registration_number"
            maxLength={100}
            defaultValue={organization.registration_number ?? ''}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="organization-tax-id">Tax identification number (optional)</Label>
          <Input
            id="organization-tax-id"
            name="tax_identification_number"
            maxLength={100}
            defaultValue={organization.tax_identification_number ?? ''}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="organization-phone">Phone (optional)</Label>
          <Input
            id="organization-phone"
            name="phone"
            maxLength={50}
            defaultValue={organization.phone ?? ''}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="organization-email">Email (optional)</Label>
          <Input
            id="organization-email"
            name="email"
            type="email"
            maxLength={255}
            defaultValue={organization.email ?? ''}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="organization-country">Country code</Label>
          <Input
            id="organization-country"
            name="country_code"
            maxLength={2}
            defaultValue={organization.country_code ?? ''}
            placeholder="NG"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="organization-currency">Currency code</Label>
          <Input
            id="organization-currency"
            name="currency_code"
            required
            maxLength={3}
            defaultValue={organization.currency_code}
            placeholder="NGN"
          />
          {fieldError(errors, 'currency_code') && (
            <p className="text-sm text-red-600">{fieldError(errors, 'currency_code')}</p>
          )}
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="organization-timezone">Timezone</Label>
          <Input
            id="organization-timezone"
            name="timezone"
            required
            maxLength={64}
            defaultValue={organization.timezone}
            placeholder="Africa/Lagos"
          />
          {fieldError(errors, 'timezone') && (
            <p className="text-sm text-red-600">{fieldError(errors, 'timezone')}</p>
          )}
        </div>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Save profile'}
      </Button>
    </form>
  );
}

export default function AdminOrganizationPage() {
  const { activeOrganization } = useActiveOrganization();
  const { can, permissions } = useAdminPermissions();

  if (!activeOrganization) {
    return (
      <p className="text-sm text-on-surface-variant">
        Select an organization to manage its settings.
      </p>
    );
  }

  if (permissions !== null && !can(ADMIN_PERMISSIONS.organizationView)) {
    return (
      <p className="text-sm text-on-surface-variant">
        You do not have permission to view settings of {activeOrganization.name}.
      </p>
    );
  }

  // Keying by organization id remounts the settings view when the picker
  // changes, so its local state never goes stale across organizations.
  return (
    <OrganizationSettings
      key={activeOrganization.id}
      organization={activeOrganization}
    />
  );
}

interface OrganizationSettingsProps {
  organization: Organization;
}

function OrganizationSettings({ organization: initialOrganization }: OrganizationSettingsProps) {
  const { selectOrganization } = useActiveOrganization();
  const { can, permissions } = useAdminPermissions();

  const [organization, setOrganization] = useState(initialOrganization);
  const [actionError, setActionError] = useState<string | null>(null);
  const [closeConfirming, setCloseConfirming] = useState(false);

  const canView = can(ADMIN_PERMISSIONS.organizationView);
  const canUpdate = can(ADMIN_PERMISSIONS.organizationUpdate);
  const canLifecycle = can(ADMIN_PERMISSIONS.organizationLifecycle);

  async function runTransition(transition: 'suspend' | 'activate' | 'close'): Promise<void> {
    if (!organization) return;
    setActionError(null);
    try {
      const updated = await transitionOrganization(organization.id, transition);
      setOrganization(updated);
      // Keep the shell and other admin screens in sync with the new status.
      selectOrganization(updated);
    } catch {
      setActionError(
        transition === 'close'
          ? 'Unable to close the organization. Please try again.'
          : 'Unable to change the organization status. Please try again.',
      );
    }
  }

  const status = organization.status;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section aria-label="Organization status" className="space-y-4">
        <Card>
          <CardTitle>Status</CardTitle>
          <div className="mt-3 flex items-center gap-2">
            <Badge tone={statusTone[status]} className="capitalize">
              {status}
            </Badge>
            <span className="text-sm text-on-surface-variant">
              {status === 'active'
                ? 'Members can sign in and work in this organization.'
                : status === 'suspended'
                  ? 'Access is paused until the organization is activated again.'
                  : 'This organization is permanently closed.'}
            </span>
          </div>
          {actionError && (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {actionError}
            </p>
          )}
          {canLifecycle && status !== 'closed' && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {status === 'active' && (
                <ConfirmButton
                  variant="secondary"
                  label="Suspend"
                  confirmLabel="Confirm suspend"
                  onConfirm={() => void runTransition('suspend')}
                />
              )}
              {status === 'suspended' && (
                <Button
                  variant="secondary"
                  onClick={() => void runTransition('activate')}
                >
                  Activate
                </Button>
              )}
              {closeConfirming ? (
                <>
                  <Button
                    variant="primary"
                    onClick={() => void runTransition('close')}
                  >
                    Confirm close permanently
                  </Button>
                  <Button variant="ghost" onClick={() => setCloseConfirming(false)}>
                    Keep organization
                  </Button>
                </>
              ) : (
                <Button variant="ghost" onClick={() => setCloseConfirming(true)}>
                  Close organization…
                </Button>
              )}
            </div>
          )}
          {canLifecycle && status !== 'closed' && (
            <p className="mt-3 text-xs text-on-surface-variant">
              Closing is permanent: a closed organization cannot be reopened.
            </p>
          )}
        </Card>
      </section>

      {canUpdate ? (
        <Card>
          <CardTitle>Profile</CardTitle>
          <div className="mt-4">
            <OrganizationProfileForm
              organization={organization}
              onUpdated={(updated) => {
                setOrganization(updated);
                selectOrganization(updated);
              }}
            />
          </div>
        </Card>
      ) : (
        <Card>
          <CardTitle>Profile</CardTitle>
          <p className="mt-3 text-sm text-on-surface-variant">
            You can view but not change the profile of {organization.name}.
          </p>
        </Card>
      )}
    </div>
  );
}
