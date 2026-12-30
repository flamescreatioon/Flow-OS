'use client';

import { useMemo, useState } from 'react';
import { createRole, updateRole } from '@/features/admin/service';
import { toFormErrors, fieldError } from '@/features/auth/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Permission, Role } from '@/types';

/** Display names for the canonical permission catalogue prefixes. */
const GROUP_LABELS: Record<string, string> = {
  organization: 'Organization',
  branch: 'Branches',
  membership: 'Memberships',
  role: 'Roles',
  product: 'Products',
  catalogue: 'Catalogue',
  stock: 'Inventory',
  supplier: 'Suppliers',
  purchase: 'Purchasing',
  customer: 'Customers',
  invoice: 'Invoicing',
};

interface PermissionGroup {
  label: string;
  permissions: Permission[];
}

/** Groups the flat permission catalogue by its `area.action` prefix. */
export function groupPermissions(permissions: Permission[]): PermissionGroup[] {
  const groups = new Map<string, Permission[]>();
  for (const permission of permissions) {
    const prefix = permission.key.split('.')[0] ?? permission.key;
    const bucket = groups.get(prefix) ?? [];
    bucket.push(permission);
    groups.set(prefix, bucket);
  }
  return [...groups.entries()].map(([prefix, groupPermissions]) => ({
    label: GROUP_LABELS[prefix] ?? prefix.charAt(0).toUpperCase() + prefix.slice(1),
    permissions: groupPermissions,
  }));
}

interface RoleFormProps {
  organizationId: string;
  permissions: Permission[];
  /** When set, the form edits this custom role instead of creating one. */
  role?: Role;
  onCreated: (role: Role) => void;
  onUpdated: (role: Role) => void;
  onCancelEdit?: () => void;
}

export function RoleForm({
  organizationId,
  permissions,
  role,
  onCreated,
  onUpdated,
  onCancelEdit,
}: RoleFormProps) {
  const groups = useMemo(() => groupPermissions(permissions), [permissions]);
  const [selected, setSelected] = useState<Set<string>>(
    new Set((role?.permissions ?? []).map((permission) => permission.id)),
  );
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<{ form: string | null; fields: Record<string, string[]> }>(
    { form: null, fields: {} },
  );

  function toggle(permissionId: string): void {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(permissionId)) {
        next.delete(permissionId);
      } else {
        next.add(permissionId);
      }
      return next;
    });
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const description = String(data.get('description') ?? '').trim();

    setPending(true);
    setErrors({ form: null, fields: {} });
    try {
      const payload = {
        name,
        description: description || null,
        permission_ids: [...selected],
      };
      if (role) {
        onUpdated(await updateRole(organizationId, role.id, payload));
      } else {
        const created = await createRole(organizationId, payload);
        onCreated(created);
        event.currentTarget.reset();
        setSelected(new Set());
      }
    } catch (caught) {
      setErrors(toFormErrors(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      key={role?.id ?? 'create'}
      onSubmit={onSubmit}
      className="space-y-4"
      aria-label={role ? 'Edit role' : 'Create role'}
    >
      {errors.form && (
        <p role="alert" className="text-sm text-red-600">
          {errors.form}
        </p>
      )}
      <div className="space-y-1">
        <Label htmlFor="role-name">Name</Label>
        <Input
          id="role-name"
          name="name"
          required
          maxLength={255}
          defaultValue={role?.name ?? ''}
        />
        {fieldError(errors, 'name') && (
          <p className="text-sm text-red-600">{fieldError(errors, 'name')}</p>
        )}
      </div>
      <div className="space-y-1">
        <Label htmlFor="role-description">Description (optional)</Label>
        <Input
          id="role-description"
          name="description"
          maxLength={500}
          defaultValue={role?.description ?? ''}
        />
      </div>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-on-surface">Permissions</legend>
        {groups.length === 0 ? (
          <p className="text-sm text-on-surface-variant">
            The permission catalogue is unavailable.
          </p>
        ) : (
          groups.map((group) => (
            <div
              key={group.label}
              className="rounded-2xl bg-surface-container-high p-3"
            >
              <p className="text-sm font-medium text-on-surface">{group.label}</p>
              <div className="mt-2 space-y-1.5">
                {group.permissions.map((permission) => (
                  <label
                    key={permission.id}
                    className="flex items-start gap-3 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(permission.id)}
                      onChange={() => toggle(permission.id)}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>
                      <span className="text-on-surface">{permission.key}</span>
                      {permission.description &&
                        permission.description !== permission.key && (
                          <span className="block text-xs text-on-surface-variant">
                            {permission.description}
                          </span>
                        )}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))
        )}
      </fieldset>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : role ? 'Save changes' : 'Create role'}
        </Button>
        {role && onCancelEdit && (
          <Button type="button" variant="ghost" onClick={onCancelEdit} disabled={pending}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
