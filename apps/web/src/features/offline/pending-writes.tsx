'use client';

import { useOutbox } from '@/features/offline/outbox-context';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { config } from '@/config';
import type { OutboxEntry, OutboxOperationStatus } from '@/lib/outbox/types';

const statusTone: Record<OutboxOperationStatus, BadgeTone> = {
  pending: 'warning',
  inflight: 'primary',
  applied: 'success',
  retryable_failure: 'warning',
  terminal_rejection: 'danger',
  blocked: 'danger',
};

const statusLabel: Record<OutboxOperationStatus, string> = {
  pending: 'queued',
  inflight: 'sending',
  applied: 'synced',
  retryable_failure: 'retrying',
  terminal_rejection: 'rejected',
  blocked: 'paused',
};

const kindLabel: Record<OutboxEntry['kind'], string> = {
  stock_movement: 'Movement',
  stock_count: 'Count',
  stock_transfer: 'Transfer',
  goods_receipt: 'Goods receipt',
  invoice_issue: 'Invoice issue',
  invoice_void: 'Invoice void',
  invoice_send: 'Invoice send',
};

function submittedAt(entry: OutboxEntry): string {
  return new Intl.DateTimeFormat(config.date.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: config.date.timezone,
  }).format(new Date(entry.created_at));
}

/**
 * Work captured on this device that the server has not confirmed yet. Reads
 * stay server-authoritative (ADR 0034), so this is the only place a queued
 * write is visible until it lands.
 */
export function PendingWrites() {
  const { pending, flushNow, resumeBlocked, dismiss } = useOutbox();

  if (pending.length === 0) return null;

  return (
    <section aria-label="Changes waiting to sync" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-on-surface">
          Waiting to sync
        </h2>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => void flushNow()}>
            Sync now
          </Button>
          {pending.some((entry) => entry.status === 'blocked') ? (
            <Button variant="secondary" onClick={() => void resumeBlocked()}>
              Resume
            </Button>
          ) : null}
        </div>
      </div>

      <ul className="space-y-2">
        {pending.map((entry) => (
          <li
            key={entry.operation_id}
            className="flex flex-col gap-2 rounded-2xl bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusTone[entry.status]}>{statusLabel[entry.status]}</Badge>
                <p className="font-medium text-on-surface">{kindLabel[entry.kind]}</p>
                <span className="text-sm text-on-surface-variant">
                  saved {submittedAt(entry)}
                </span>
              </div>
              {entry.last_error ? (
                <p className="mt-0.5 text-xs text-red-600">{entry.last_error}</p>
              ) : null}
            </div>
            {entry.status === 'terminal_rejection' || entry.status === 'blocked' ? (
              <Button
                variant="ghost"
                onClick={() => void dismiss(entry.operation_id)}
                aria-label={`Dismiss rejected ${kindLabel[entry.kind].toLowerCase()}`}
              >
                Dismiss
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
