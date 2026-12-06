'use client';

import type { ReactNode } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/utils/cn';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-on-surface">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-on-surface-variant">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-on-surface-variant">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-on-surface">
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-on-surface-variant">{hint}</p>}
    </Card>
  );
}

export function ErrorNotice({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <p
      role="alert"
      className="rounded-xl bg-danger-container px-4 py-3 text-sm text-on-danger-container"
    >
      {message}
    </p>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl bg-surface p-6 text-sm text-on-surface-variant">
      {children}
    </p>
  );
}

const STATUS_TONES: Record<string, BadgeTone> = {
  active: 'success',
  suspended: 'warning',
  closed: 'danger',
  disabled: 'danger',
  revoked: 'neutral',
  draft: 'neutral',
  issued: 'success',
  voided: 'warning',
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONES[status] ?? 'neutral'}>{status}</Badge>;
}

export function RoleBadge({ role }: { role: string | null }) {
  if (!role) return <span className="text-on-surface-variant">—</span>;

  return (
    <Badge tone={role === 'super_admin' ? 'primary' : 'neutral'}>
      {role === 'super_admin' ? 'Super admin' : 'Support'}
    </Badge>
  );
}

export function formatDateTime(value: string | null): string {
  if (!value) return '—';

  return new Date(value).toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export const selectClassName =
  'h-10 rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';

export const tableClassName = 'w-full text-left text-sm';

export const thClassName =
  'border-b border-outline-variant px-3 py-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant';

export const tdClassName = 'border-b border-outline-variant/60 px-3 py-3 text-on-surface';

export function TableShell({ children }: { children: ReactNode }) {
  return (
    <div className={cn('overflow-x-auto rounded-2xl bg-surface p-2')}>
      {children}
    </div>
  );
}
