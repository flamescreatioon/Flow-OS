'use client';

import { useEffect, useState } from 'react';
import { listWaitlist } from '@/features/platform/service';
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
import type { PaginatedResponse, PlatformWaitlistEntry } from '@/types';

export default function AdminWaitlistPage() {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [applied, setApplied] = useState('');
  const [result, setResult] = useState<PaginatedResponse<PlatformWaitlistEntry> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listWaitlist({ page, per_page: 25, q: applied || undefined })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load the waitlist.');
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
    setApplied(query.trim());
  }

  function changePage(next: number) {
    setResult(null);
    setPage(next);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Waitlist"
        description="Public landing-page signups. These are not tenant records."
      />

      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search email"
          aria-label="Search waitlist"
          className="max-w-xs"
        />
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </form>

      <ErrorNotice message={error} />

      {loading ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading waitlist…
        </p>
      ) : result.data.length === 0 ? (
        <EmptyState>No waitlist signups match this filter.</EmptyState>
      ) : (
        <TableShell>
          <table className={tableClassName}>
            <thead>
              <tr>
                <th className={thClassName}>Email</th>
                <th className={thClassName}>Source</th>
                <th className={thClassName}>Confirmed</th>
                <th className={thClassName}>Joined</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((entry) => (
                <tr key={entry.id}>
                  <td className={tdClassName}>{entry.email}</td>
                  <td className={tdClassName}>{entry.source}</td>
                  <td className={tdClassName}>
                    {entry.confirmed_at ? formatDateTime(entry.confirmed_at) : '—'}
                  </td>
                  <td className={tdClassName}>{formatDateTime(entry.created_at)}</td>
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
