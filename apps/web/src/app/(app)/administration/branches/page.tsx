'use client';

import { useEffect, useState } from 'react';
import { listBranches, transitionBranch } from '@/features/admin/service';
import { BranchForm } from '@/features/admin/branch-form';
import { ConfirmButton } from '@/features/admin/confirm-button';
import { ADMIN_PERMISSIONS } from '@/features/admin/permissions';
import { useAdminPermissions } from '@/features/admin/admin-permissions-context';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import type { Branch, BranchStatus, PaginatedResponse } from '@/types';

const EMPTY_PAGE: PaginatedResponse<Branch> = {
  data: [],
  current_page: 1,
  last_page: 1,
  per_page: 100,
  total: 0,
};

const statusTone: Record<BranchStatus, BadgeTone> = {
  active: 'success',
  inactive: 'warning',
  closed: 'danger',
};

export default function AdminBranchesPage() {
  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id;
  const { can, permissions } = useAdminPermissions();

  const [branches, setBranches] = useState<PaginatedResponse<Branch>>(EMPTY_PAGE);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  const canView = can(ADMIN_PERMISSIONS.branchView);
  const canUpdate = can(ADMIN_PERMISSIONS.branchUpdate);
  const canLifecycle = can(ADMIN_PERMISSIONS.branchLifecycle);
  const canSetPrimary = can(ADMIN_PERMISSIONS.branchSetPrimary);

  useEffect(() => {
    if (!organizationId || !canView) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await listBranches(organizationId);
        if (!cancelled) setBranches(result);
      } catch {
        if (!cancelled) setLoadError('Unable to load branches. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, canView, reload]);

  function applyUpdate(updated: Branch): void {
    setBranches((current) => ({
      ...current,
      data: current.data.map((item) => {
        if (item.id === updated.id) return updated;
        // Making a branch primary demotes the previous primary branch.
        if (updated.is_primary && item.is_primary) {
          return { ...item, is_primary: false };
        }
        return item;
      }),
    }));
  }

  async function runTransition(
    branch: Branch,
    transition: 'activate' | 'deactivate' | 'close' | 'make-primary',
  ): Promise<void> {
    if (!organizationId) return;
    setRowError(null);
    try {
      applyUpdate(await transitionBranch(organizationId, branch.id, transition));
    } catch {
      setRowError('Unable to update the branch. Please try again.');
    }
  }

  if (!activeOrganization) {
    return (
      <p className="text-sm text-on-surface-variant">
        Select an organization to manage its branches.
      </p>
    );
  }

  if (permissions !== null && !canView) {
    return (
      <p className="text-sm text-on-surface-variant">
        You do not have permission to view branches of {activeOrganization.name}.
      </p>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section aria-label="Branches" className="space-y-4">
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
            Loading branches…
          </p>
        ) : branches.data.length === 0 ? (
          <p className="text-sm text-on-surface-variant">No branches yet.</p>
        ) : (
          <ul className="space-y-2">
            {branches.data.map((branch) => (
              <li
                key={branch.id}
                className="flex flex-col gap-3 rounded-2xl bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-on-surface">{branch.name}</p>
                    {branch.is_primary && <Badge tone="primary">Primary</Badge>}
                    <Badge tone={statusTone[branch.status]} className="capitalize">
                      {branch.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-on-surface-variant">
                    {branch.code}
                    {branch.city ? ` · ${branch.city}` : ''}
                    {branch.state ? `, ${branch.state}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canSetPrimary && !branch.is_primary && branch.status === 'active' && (
                    <Button
                      variant="ghost"
                      onClick={() => void runTransition(branch, 'make-primary')}
                    >
                      Make primary
                    </Button>
                  )}
                  {canUpdate && branch.status !== 'closed' && (
                    <Button variant="ghost" onClick={() => setEditingBranch(branch)}>
                      Edit
                    </Button>
                  )}
                  {canLifecycle && branch.status === 'active' && (
                    <ConfirmButton
                      variant="ghost"
                      label="Deactivate"
                      confirmLabel="Confirm deactivate"
                      onConfirm={() => void runTransition(branch, 'deactivate')}
                    />
                  )}
                  {canLifecycle && branch.status === 'inactive' && (
                    <Button
                      variant="ghost"
                      onClick={() => void runTransition(branch, 'activate')}
                    >
                      Activate
                    </Button>
                  )}
                  {canLifecycle && branch.status !== 'closed' && (
                    <ConfirmButton
                      variant="ghost"
                      label="Close"
                      confirmLabel="Confirm close"
                      onConfirm={() => void runTransition(branch, 'close')}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="space-y-4">
        {canUpdate && (
          <Card>
            <CardTitle>
              {editingBranch ? `Edit ${editingBranch.name}` : 'Create a branch'}
            </CardTitle>
            <div className="mt-4">
              <BranchForm
                organizationId={activeOrganization.id}
                branch={editingBranch ?? undefined}
                onCreated={(created) => {
                  setBranches((current) => ({
                    ...current,
                    data: [...current.data, created],
                    total: current.total + 1,
                  }));
                }}
                onUpdated={(updated) => {
                  applyUpdate(updated);
                  setEditingBranch(null);
                }}
                onCancelEdit={() => setEditingBranch(null)}
              />
            </div>
          </Card>
        )}
        {!canUpdate && (
          <p className="text-sm text-on-surface-variant">
            You can view branches but cannot change them in {activeOrganization.name}.
          </p>
        )}
      </div>
    </div>
  );
}
