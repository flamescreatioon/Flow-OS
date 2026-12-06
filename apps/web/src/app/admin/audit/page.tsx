'use client';

import { useEffect, useState } from 'react';
import { listAuditEvents } from '@/features/platform/service';
import {
  EmptyState,
  ErrorNotice,
  PageHeader,
  TableShell,
  formatDateTime,
  tableClassName,
  tdClassName,
  thClassName,
} from '@/features/platform/components';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import type { PaginatedResponse, PlatformAuditEvent } from '@/types';

export default function AdminAuditPage() {
  const [page, setPage] = useState(1);
  const [eventType, setEventType] = useState('');
  const [applied, setApplied] = useState('');
  const [result, setResult] = useState<PaginatedResponse<PlatformAuditEvent> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listAuditEvents({ page, per_page: 25, event_type: applied || undefined })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load the audit log.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [page, applied]);

  const loading = result === null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setResult(null);
    setError(null);
    setPage(1);
    setApplied(eventType.trim());
  }

  function changePage(next: number) {
    setResult(null);
    setPage(next);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform audit log"
        description="Append-only record of platform actions. Organization audit events live with each tenant."
      />

      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <Input
          value={eventType}
          onChange={(event) => setEventType(event.target.value)}
          placeholder="Filter by event type, e.g. platform.user.suspended"
          aria-label="Filter by event type"
          className="max-w-md"
        />
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </form>

      <ErrorNotice message={error} />

      {loading ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading audit events…
        </p>
      ) : result.data.length === 0 ? (
        <EmptyState>No platform audit events match this filter.</EmptyState>
      ) : (
        <TableShell>
          <table className={tableClassName}>
            <thead>
              <tr>
                <th className={thClassName}>When</th>
                <th className={thClassName}>Event</th>
                <th className={thClassName}>Entity</th>
                <th className={thClassName}>Actor</th>
                <th className={thClassName}>Organization</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((event) => (
                <tr key={event.id}>
                  <td className={tdClassName}>{formatDateTime(event.created_at)}</td>
                  <td className={tdClassName}>
                    <span className="font-mono text-xs">{event.event_type}</span>
                  </td>
                  <td className={tdClassName}>
                    <span className="text-xs text-on-surface-variant">
                      {event.entity_type}
                      {event.entity_id ? ` · ${event.entity_id.slice(0, 8)}…` : ''}
                    </span>
                  </td>
                  <td className={tdClassName}>
                    {event.actor ? (
                      <>
                        <p className="text-sm text-on-surface">{event.actor.name}</p>
                        <p className="text-xs text-on-surface-variant">{event.actor.email}</p>
                      </>
                    ) : (
                      <span className="text-sm text-on-surface-variant">System</span>
                    )}
                  </td>
                  <td className={tdClassName}>
                    <span className="font-mono text-xs text-on-surface-variant">
                      {event.organization_id ? `${event.organization_id.slice(0, 8)}…` : '—'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}

      <Pagination
        currentPage={result?.current_page ?? 1}
        lastPage={result?.last_page ?? 1}
        disabled={loading}
        onPageChange={changePage}
      />
    </div>
  );
}
