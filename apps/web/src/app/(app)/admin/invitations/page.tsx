'use client';

import { useEffect, useState } from 'react';
import {
  cancelInvitation,
  createInvitation,
  listInvitations,
  resendInvitation,
} from '@/features/admin/service';
import { toFormErrors, fieldError } from '@/features/auth/form-errors';
import { ADMIN_PERMISSIONS } from '@/features/admin/permissions';
import { useAdminPermissions } from '@/features/admin/admin-permissions-context';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination } from '@/components/ui/pagination';
import type { Invitation, InvitationState, PaginatedResponse } from '@/types';

const EMPTY_PAGE: PaginatedResponse<Invitation> = {
  data: [],
  current_page: 1,
  last_page: 1,
  per_page: 25,
  total: 0,
};

const stateTone: Record<InvitationState, BadgeTone> = {
  pending: 'primary',
  accepted: 'success',
  declined: 'warning',
  cancelled: 'neutral',
  expired: 'danger',
};

interface InvitationFormProps {
  organizationId: string;
  onCreated: (invitation: Invitation) => void;
}

/** Invitations are created by email alone; roles are assigned after joining. */
function InvitationForm({ organizationId, onCreated }: InvitationFormProps) {
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<{ form: string | null; fields: Record<string, string[]> }>(
    { form: null, fields: {} },
  );
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim();

    setPending(true);
    setErrors({ form: null, fields: {} });
    try {
      const invitation = await createInvitation(organizationId, email);
      onCreated(invitation);
      setSentTo(invitation.email);
      event.currentTarget.reset();
    } catch (caught) {
      setErrors(toFormErrors(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" aria-label="Invite a member">
      {errors.form && (
        <p role="alert" className="text-sm text-red-600">
          {errors.form}
        </p>
      )}
      {sentTo && (
        <p role="status" className="text-sm text-green-700">
          Invitation sent to {sentTo}.
        </p>
      )}
      <div className="space-y-1">
        <Label htmlFor="invitation-email">Email</Label>
        <Input id="invitation-email" name="email" type="email" required maxLength={255} />
        {fieldError(errors, 'email') && (
          <p className="text-sm text-red-600">{fieldError(errors, 'email')}</p>
        )}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Sending…' : 'Send invitation'}
      </Button>
    </form>
  );
}

export default function AdminInvitationsPage() {
  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id;
  const { can, permissions } = useAdminPermissions();

  const [invitations, setInvitations] = useState<PaginatedResponse<Invitation>>(EMPTY_PAGE);
  const [page, setPage] = useState(1);
  const [stateFilter, setStateFilter] = useState<'' | InvitationState>('');
  const [search, setSearch] = useState('');
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  const canInvite = can(ADMIN_PERMISSIONS.membershipInvite);

  useEffect(() => {
    if (!organizationId || !canInvite) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await listInvitations(organizationId, {
          state: stateFilter || undefined,
          q: search.trim() || undefined,
          page,
          perPage: 25,
        });
        if (!cancelled) setInvitations(result);
      } catch {
        if (!cancelled) setLoadError('Unable to load invitations. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, stateFilter, search, page, reload, canInvite]);

  function replaceInvitation(updated: Invitation): void {
    setInvitations((current) => ({
      ...current,
      data: current.data.map((item) => (item.id === updated.id ? updated : item)),
    }));
  }

  async function runAction(
    invitation: Invitation,
    action: 'resend' | 'cancel',
  ): Promise<void> {
    if (!organizationId) return;
    setRowError(null);
    try {
      const updated =
        action === 'resend'
          ? await resendInvitation(organizationId, invitation.id)
          : await cancelInvitation(organizationId, invitation.id);
      replaceInvitation(updated);
    } catch {
      setRowError(
        action === 'resend'
          ? 'Unable to resend the invitation. Only pending invitations can be resent.'
          : 'Unable to cancel the invitation. Only pending invitations can be cancelled.',
      );
    }
  }

  if (!activeOrganization) {
    return (
      <p className="text-sm text-on-surface-variant">
        Select an organization to manage its invitations.
      </p>
    );
  }

  if (permissions !== null && !canInvite) {
    return (
      <p className="text-sm text-on-surface-variant">
        You do not have permission to manage invitations for {activeOrganization.name}.
      </p>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section aria-label="Invitations" className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="invitation-search">Search</Label>
            <Input
              id="invitation-search"
              value={search}
              onChange={(event) => {
                setPage(1);
                setLoading(true);
                setSearch(event.target.value);
              }}
              placeholder="Email"
              maxLength={255}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="invitation-state-filter">State</Label>
            <select
              id="invitation-state-filter"
              value={stateFilter}
              onChange={(event) => {
                setPage(1);
                setLoading(true);
                setStateFilter(event.target.value as '' | InvitationState);
              }}
              className="h-10 rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
            >
              <option value="">All states</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="declined">Declined</option>
              <option value="cancelled">Cancelled</option>
              <option value="expired">Expired</option>
            </select>
          </div>
        </div>

        {loadError && (
          <p role="alert" className="text-sm text-red-600">
            {loadError}
          </p>
        )}
        {rowError && (
          <p role="alert" className="text-sm text-red-600">
            {rowError}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-on-surface-variant" aria-live="polite">
            Loading invitations…
          </p>
        ) : invitations.data.length === 0 ? (
          <p className="text-sm text-on-surface-variant">No invitations match these filters.</p>
        ) : (
          <ul className="space-y-2">
            {invitations.data.map((invitation) => (
              <li
                key={invitation.id}
                className="flex flex-col gap-3 rounded-2xl bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-on-surface">{invitation.email}</p>
                    <Badge tone={stateTone[invitation.state]} className="capitalize">
                      {invitation.state}
                    </Badge>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-on-surface-variant">
                    Invited by {invitation.invited_by?.name ?? '—'} ·
                    expires {new Date(invitation.expires_at).toLocaleDateString()}
                  </p>
                </div>
                {invitation.state === 'pending' && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => void runAction(invitation, 'resend')}
                    >
                      Resend
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => void runAction(invitation, 'cancel')}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <Pagination
          currentPage={invitations.current_page}
          lastPage={invitations.last_page}
          disabled={loading}
          onPageChange={(target) => {
            setLoading(true);
            setPage(target);
          }}
        />
      </section>

      <Card>
        <CardTitle>Invite a member</CardTitle>
        <div className="mt-4">
          <InvitationForm
            organizationId={activeOrganization.id}
            onCreated={(created) => {
              setInvitations((current) => ({
                ...current,
                data: [created, ...current.data],
                total: current.total + 1,
              }));
              setReload((value) => value + 1);
            }}
          />
        </div>
        <p className="mt-4 text-sm text-on-surface-variant">
          New members choose their own password through the email link and can be
          given roles once they join.
        </p>
      </Card>
    </div>
  );
}
