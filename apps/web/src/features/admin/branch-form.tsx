'use client';

import { useState } from 'react';
import { createBranch, updateBranch } from '@/features/admin/service';
import { toFormErrors, fieldError } from '@/features/auth/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Branch } from '@/types';

interface BranchFormProps {
  organizationId: string;
  /** When set, the form edits this branch instead of creating one. */
  branch?: Branch;
  onCreated: (branch: Branch) => void;
  onUpdated: (branch: Branch) => void;
  onCancelEdit?: () => void;
}

function optional(value: FormDataEntryValue | null): string | null {
  const text = String(value ?? '').trim();
  return text || null;
}

export function BranchForm({
  organizationId,
  branch,
  onCreated,
  onUpdated,
  onCancelEdit,
}: BranchFormProps) {
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<{ form: string | null; fields: Record<string, string[]> }>(
    { form: null, fields: {} },
  );

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    setPending(true);
    setErrors({ form: null, fields: {} });
    try {
      const payload = {
        name: String(data.get('name') ?? '').trim(),
        code: String(data.get('code') ?? '').trim().toUpperCase(),
        phone: optional(data.get('phone')),
        email: optional(data.get('email')),
        address_line_1: optional(data.get('address_line_1')),
        address_line_2: optional(data.get('address_line_2')),
        city: optional(data.get('city')),
        state: optional(data.get('state')),
        country_code: optional(data.get('country_code'))?.toUpperCase() ?? null,
      };
      if (branch) {
        onUpdated(await updateBranch(organizationId, branch.id, payload));
      } else {
        const created = await createBranch(organizationId, payload);
        onCreated(created);
        event.currentTarget.reset();
      }
    } catch (caught) {
      setErrors(toFormErrors(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      key={branch?.id ?? 'create'}
      onSubmit={onSubmit}
      className="space-y-4"
      aria-label={branch ? 'Edit branch' : 'Create branch'}
    >
      {errors.form && (
        <p role="alert" className="text-sm text-red-600">
          {errors.form}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="branch-name">Name</Label>
          <Input
            id="branch-name"
            name="name"
            required
            maxLength={255}
            defaultValue={branch?.name ?? ''}
          />
          {fieldError(errors, 'name') && (
            <p className="text-sm text-red-600">{fieldError(errors, 'name')}</p>
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor="branch-code">Code</Label>
          <Input
            id="branch-code"
            name="code"
            required
            maxLength={50}
            defaultValue={branch?.code ?? ''}
            placeholder="e.g. IKEJA-01"
          />
          {fieldError(errors, 'code') && (
            <p className="text-sm text-red-600">{fieldError(errors, 'code')}</p>
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor="branch-phone">Phone (optional)</Label>
          <Input
            id="branch-phone"
            name="phone"
            maxLength={50}
            defaultValue={branch?.phone ?? ''}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="branch-email">Email (optional)</Label>
          <Input
            id="branch-email"
            name="email"
            type="email"
            maxLength={255}
            defaultValue={branch?.email ?? ''}
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="branch-address-1">Address line 1 (optional)</Label>
          <Input
            id="branch-address-1"
            name="address_line_1"
            maxLength={255}
            defaultValue={branch?.address_line_1 ?? ''}
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="branch-address-2">Address line 2 (optional)</Label>
          <Input
            id="branch-address-2"
            name="address_line_2"
            maxLength={255}
            defaultValue={branch?.address_line_2 ?? ''}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="branch-city">City (optional)</Label>
          <Input
            id="branch-city"
            name="city"
            maxLength={100}
            defaultValue={branch?.city ?? ''}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="branch-state">State (optional)</Label>
          <Input
            id="branch-state"
            name="state"
            maxLength={100}
            defaultValue={branch?.state ?? ''}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="branch-country">Country code (optional)</Label>
          <Input
            id="branch-country"
            name="country_code"
            maxLength={2}
            defaultValue={branch?.country_code ?? ''}
            placeholder="NG"
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : branch ? 'Save changes' : 'Create branch'}
        </Button>
        {branch && onCancelEdit && (
          <Button type="button" variant="ghost" onClick={onCancelEdit} disabled={pending}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
