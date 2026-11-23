'use client';

import { useEffect, useState } from 'react';
import { deleteRole, listPermissions, listRoles } from '@/features/admin/service';
import { RoleForm } from '@/features/admin/role-form';
import { ConfirmButton } from '@/features/admin/confirm-button';
import { ADMIN_PERMISSIONS } from '@/features/admin/permissions';
import { useAdminPermissions } from '@/features/admin/admin-permissions-context';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import type { PaginatedResponse, Permission, Role } from '@/types';

const EMPTY_PAGE: PaginatedResponse<Role> = {
  data: [],
  current_page: 1,
  last_page: 1,
  per_page: 100,
  total: 0,
};

export default function AdminRolesPage() {
  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id;
  const { can, permissions } = useAdminPermissions();

  const [roles, setRoles] = useState<PaginatedResponse<Role>>(EMPTY_PAGE);
  const [catalogue, setCatalogue] = useState<Permission[]>([]);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [editingRole, setEditingRole] = useState<Role | null>(null);

  const canView = can(ADMIN_PERMISSIONS.roleView);
  const canCreate = can(ADMIN_PERMISSIONS.roleCreate);
  const canUpdate = can(ADMIN_PERMISSIONS.roleUpdate);
  const canDelete = can(ADMIN_PERMISSIONS.roleDelete);

  useEffect(() => {
    if (!organizationId || !canView) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await listRoles(organizationId, { perPage: 100 });
        if (!cancelled) setRoles(result);
      } catch {
        if (!cancelled) setLoadError('Unable to load roles. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, canView, reload]);

  useEffect(() => {
    if (!organizationId || !(canCreate || canUpdate)) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await listPermissions(organizationId);
        if (!cancelled) setCatalogue(result);
      } catch {
        // The catalogue only feeds the editor forms; the list still renders.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, canCreate, canUpdate]);

  async function removeRole(role: Role): Promise<void> {
    if (!organizationId) return;
    setRowError(null);
    try {
      await deleteRole(organizationId, role.id);
      setRoles((current) => ({
        ...current,
        data: current.data.filter((item) => item.id !== role.id),
      }));
    } catch {
      setRowError('Unable to delete the role. Roles assigned to members cannot be deleted.');
    }
  }

  if (!activeOrganization) {
    return (
      <p className="text-sm text-on-surface-variant">
        Select an organization to manage its roles.
      </p>
    );
  }

  if (permissions !== null && !canView) {
    return (
      <p className="text-sm text-on-surface-variant">
        You do not have permission to view roles in {activeOrganization.name}.
      </p>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section aria-label="Roles" className="space-y-4">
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
            Loading roles…
          </p>
        ) : roles.data.length === 0 ? (
          <p className="text-sm text-on-surface-variant">No roles yet.</p>
        ) : (
          <ul className="space-y-2">
            {roles.data.map((role) => (
              <li
                key={role.id}
                className="flex flex-col gap-3 rounded-2xl bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-on-surface">{role.name}</p>
                    {role.is_system && <Badge>System</Badge>}
                  </div>
                  <p className="mt-0.5 text-sm text-on-surface-variant">
                    {role.is_system && role.slug === 'owner'
                      ? 'All permissions (implicit)'
                      : role.permissions
                        ? `${role.permissions.length} permission${role.permissions.length === 1 ? '' : 's'}`
                        : role.slug}
                    {role.description ? ` · ${role.description}` : ''}
                  </p>
                </div>
                {(canUpdate || canDelete) && !role.is_system && (
                  <div className="flex items-center gap-2">
                    {canUpdate && (
                      <Button variant="ghost" onClick={() => setEditingRole(role)}>
                        Edit
                      </Button>
                    )}
                    {canDelete && (
                      <ConfirmButton
                        variant="ghost"
                        label="Delete"
                        confirmLabel="Confirm delete"
                        onConfirm={() => void removeRole(role)}
                      />
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="space-y-4">
        {(canCreate || canUpdate) && catalogue.length > 0 && (
          <Card>
            <CardTitle>{editingRole ? `Edit ${editingRole.name}` : 'Create a custom role'}</CardTitle>
            <div className="mt-4">
              <RoleForm
                organizationId={activeOrganization.id}
                permissions={catalogue}
                role={editingRole ?? undefined}
                onCreated={(created) => {
                  setRoles((current) => ({
                    ...current,
                    data: [...current.data, created],
                    total: current.total + 1,
                  }));
                  setReload((value) => value + 1);
                }}
                onUpdated={(updated) => {
                  setRoles((current) => ({
                    ...current,
                    data: current.data.map((item) =>
                      item.id === updated.id ? updated : item,
                    ),
                  }));
                  setEditingRole(null);
                }}
                onCancelEdit={() => setEditingRole(null)}
              />
            </div>
          </Card>
        )}
        {!canCreate && !canUpdate && (
          <p className="text-sm text-on-surface-variant">
            You can view roles but cannot change them in {activeOrganization.name}.
          </p>
        )}
      </div>
    </div>
  );
}
