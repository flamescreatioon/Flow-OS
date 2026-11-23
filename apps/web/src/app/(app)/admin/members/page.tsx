'use client';

import { useEffect, useState } from 'react';
import {
  listMemberships,
  listRoles,
  transitionMembership,
  type MembershipTransition,
} from '@/features/admin/service';
import { MemberRolesForm } from '@/features/admin/member-roles-form';
import { ConfirmButton } from '@/features/admin/confirm-button';
import { ADMIN_PERMISSIONS } from '@/features/admin/permissions';
import { useAdminPermissions } from '@/features/admin/admin-permissions-context';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination } from '@/components/ui/pagination';
import type { Membership, MembershipStatus, PaginatedResponse, Role } from '@/types';

const EMPTY_PAGE: PaginatedResponse<Membership> = {
  data: [],
  current_page: 1,
  last_page: 1,
  per_page: 25,
  total: 0,
};

const statusTone: Record<MembershipStatus, BadgeTone> = {
  active: 'success',
  suspended: 'warning',
  revoked: 'danger',
};

export default function AdminMembersPage() {
  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id;
  const { can, permissions } = useAdminPermissions();

  const [members, setMembers] = useState<PaginatedResponse<Membership>>(EMPTY_PAGE);
  const [roles, setRoles] = useState<Role[]>([]);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'' | MembershipStatus>('');
  const [search, setSearch] = useState('');
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [editingRolesFor, setEditingRolesFor] = useState<Membership | null>(null);

  const canView = can(ADMIN_PERMISSIONS.membershipView);
  const canManageLifecycle =
    can(ADMIN_PERMISSIONS.membershipSuspend) ||
    can(ADMIN_PERMISSIONS.membershipActivate) ||
    can(ADMIN_PERMISSIONS.membershipRevoke);
  const canAssignRoles = can(ADMIN_PERMISSIONS.roleAssign);

  useEffect(() => {
    if (!organizationId || !canView) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await listMemberships(organizationId, {
          status: statusFilter || undefined,
          q: search.trim() || undefined,
          page,
          perPage: 25,
        });
        if (!cancelled) setMembers(result);
      } catch {
        if (!cancelled) setLoadError('Unable to load members. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, statusFilter, search, page, reload, canView]);

  useEffect(() => {
    if (!organizationId || !canAssignRoles) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await listRoles(organizationId, { perPage: 100 });
        if (!cancelled) setRoles(result.data);
      } catch {
        // Role options load alongside the list; lifecycle actions still work.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, canAssignRoles]);

  async function runTransition(
    membership: Membership,
    transition: MembershipTransition,
  ): Promise<void> {
    if (!organizationId) return;
    setRowError(null);
    try {
      const updated = await transitionMembership(organizationId, membership.id, transition);
      setMembers((current) => ({
        ...current,
        data: current.data.map((item) => (item.id === updated.id ? updated : item)),
      }));
    } catch {
      setRowError('Unable to update the member. Please try again.');
    }
  }

  if (!activeOrganization) {
    return (
      <p className="text-sm text-on-surface-variant">
        Select an organization to manage its members.
      </p>
    );
  }

  if (permissions !== null && !canView) {
    return (
      <p className="text-sm text-on-surface-variant">
        You do not have permission to view members of {activeOrganization.name}.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <section aria-label="Members" className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="member-search">Search</Label>
            <Input
              id="member-search"
              value={search}
              onChange={(event) => {
                setPage(1);
                setLoading(true);
                setSearch(event.target.value);
              }}
              placeholder="Name or email"
              maxLength={255}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="member-status-filter">Status</Label>
            <select
              id="member-status-filter"
              value={statusFilter}
              onChange={(event) => {
                setPage(1);
                setLoading(true);
                setStatusFilter(event.target.value as '' | MembershipStatus);
              }}
              className="h-10 rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="revoked">Revoked</option>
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
            Loading members…
          </p>
        ) : members.data.length === 0 ? (
          <p className="text-sm text-on-surface-variant">No members match these filters.</p>
        ) : (
          <ul className="space-y-2">
            {members.data.map((member) => (
              <li
                key={member.id}
                className="flex flex-col gap-3 rounded-2xl bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-on-surface">
                      {member.user?.name ?? 'Unknown user'}
                    </p>
                    <Badge tone={statusTone[member.status]} className="capitalize">
                      {member.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-on-surface-variant">
                    {member.user?.email ?? '—'}
                  </p>
                  {member.roles && member.roles.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {member.roles.map((role) => (
                        <Badge key={role.id} className="capitalize">
                          {role.slug}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canAssignRoles && (
                    <Button variant="ghost" onClick={() => setEditingRolesFor(member)}>
                      Roles
                    </Button>
                  )}
                  {can(ADMIN_PERMISSIONS.membershipSuspend) &&
                    member.status === 'active' && (
                      <ConfirmButton
                        variant="ghost"
                        label="Suspend"
                        confirmLabel="Confirm suspend"
                        onConfirm={() => void runTransition(member, 'suspend')}
                      />
                    )}
                  {can(ADMIN_PERMISSIONS.membershipActivate) &&
                    member.status === 'suspended' && (
                      <Button
                        variant="ghost"
                        onClick={() => void runTransition(member, 'activate')}
                      >
                        Activate
                      </Button>
                    )}
                  {can(ADMIN_PERMISSIONS.membershipRevoke) &&
                    member.status === 'active' && (
                      <ConfirmButton
                        variant="ghost"
                        label="Revoke"
                        confirmLabel="Confirm revoke"
                        onConfirm={() => void runTransition(member, 'revoke')}
                      />
                    )}
                </div>
              </li>
            ))}
          </ul>
        )}

        <Pagination
          currentPage={members.current_page}
          lastPage={members.last_page}
          disabled={loading}
          onPageChange={(target) => {
            setLoading(true);
            setPage(target);
          }}
        />
      </section>

      {editingRolesFor && canAssignRoles && (
        <Card>
          <CardTitle>
            Roles for {editingRolesFor.user?.name ?? 'member'}
          </CardTitle>
          <div className="mt-4">
            <MemberRolesForm
              organizationId={activeOrganization.id}
              membership={editingRolesFor}
              roles={roles}
              onSaved={(updated) => {
                setMembers((current) => ({
                  ...current,
                  data: current.data.map((item) =>
                    item.id === updated.id ? updated : item,
                  ),
                }));
                setEditingRolesFor(null);
              }}
              onCancel={() => setEditingRolesFor(null)}
            />
          </div>
        </Card>
      )}

      {!canManageLifecycle && !canAssignRoles && (
        <p className="text-sm text-on-surface-variant">
          You can view members but cannot change them in {activeOrganization.name}.
        </p>
      )}
    </div>
  );
}
