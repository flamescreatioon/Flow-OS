'use client';

import { useState } from 'react';
import { assignMembershipRoles } from '@/features/admin/service';
import { toFormErrors } from '@/features/auth/form-errors';
import { Button } from '@/components/ui/button';
import type { Membership, Role } from '@/types';

interface MemberRolesFormProps {
  organizationId: string;
  membership: Membership;
  roles: Role[];
  onSaved: (membership: Membership, assignedRoleIds: string[]) => void;
  onCancel: () => void;
}

/**
 * Replaces a member's roles. The API enforces the last-owner and
 * self-service invariants; this form only reflects what the server accepts.
 */
export function MemberRolesForm({
  organizationId,
  membership,
  roles,
  onSaved,
  onCancel,
}: MemberRolesFormProps) {
  const currentRoleIds = new Set((membership.roles ?? []).map((role) => role.id));
  const [selected, setSelected] = useState<Set<string>>(currentRoleIds);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function toggle(roleId: string): void {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(roleId)) {
        next.delete(roleId);
      } else {
        next.add(roleId);
      }
      return next;
    });
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setFormError(null);
    try {
      await assignMembershipRoles(organizationId, membership.id, [...selected]);
      onSaved(
        {
          ...membership,
          roles: roles
            .filter((role) => selected.has(role.id))
            .map((role) => ({
              id: role.id,
              name: role.name,
              slug: role.slug,
              description: role.description,
              is_system: role.is_system,
            })),
        },
        [...selected],
      );
    } catch (caught) {
      setFormError(toFormErrors(caught).form);
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4"
      aria-label={`Manage roles for ${membership.user?.name ?? 'member'}`}
    >
      {formError && (
        <p role="alert" className="text-sm text-red-600">
          {formError}
        </p>
      )}
      {roles.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No roles available.</p>
      ) : (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-on-surface">Roles</legend>
          {roles.map((role) => (
            <label
              key={role.id}
              className="flex items-start gap-3 rounded-xl bg-surface-container-high px-3 py-2 text-sm"
            >
              <input
                type="checkbox"
                checked={selected.has(role.id)}
                onChange={() => toggle(role.id)}
                className="mt-0.5 h-4 w-4"
              />
              <span>
                <span className="font-medium text-on-surface">{role.name}</span>
                {role.description && (
                  <span className="block text-xs text-on-surface-variant">
                    {role.description}
                  </span>
                )}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save roles'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
