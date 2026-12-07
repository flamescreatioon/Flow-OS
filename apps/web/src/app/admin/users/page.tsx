'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/features/auth/session-context';
import {
  activateUser,
  disableUser,
  listUsers,
  suspendUser,
} from '@/features/platform/service';
import {
  EmptyState,
  ErrorNotice,
  PageHeader,
  RoleBadge,
  StatusBadge,
  TableShell,
  formatDateTime,
  selectClassName,
  tableClassName,
  tdClassName,
  thClassName,
} from '@/features/platform/components';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import type { PaginatedResponse, PlatformUser } from '@/types';

export default function AdminUsersPage() {
  const { user } = useSession();
  const canManage = user?.platform_role === 'super_admin';

  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [platform, setPlatform] = useState('');
  const [applied, setApplied] = useState({ q: '', status: '', platform: '' });
  const [result, setResult] = useState<PaginatedResponse<PlatformUser> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listUsers({
      page,
      per_page: 25,
      q: applied.q || undefined,
      status: applied.status || undefined,
      platform: applied.platform || undefined,
    })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load users.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [page, applied, reloadKey]);

  const loading = result === null;

  function submitFilters(event: React.FormEvent) {
    event.preventDefault();
    setResult(null);
    setError(null);
    setPage(1);
    setApplied({ q: query.trim(), status, platform });
  }

  function changePage(next: number) {
    setResult(null);
    setPage(next);
  }

  async function runAction(target: PlatformUser, action: 'suspend' | 'activate' | 'disable') {
    setBusyId(target.id);
    setError(null);
    try {
      if (action === 'suspend') await suspendUser(target.id);
      if (action === 'activate') await activateUser(target.id);
      if (action === 'disable') await disableUser(target.id);
      setReloadKey((key) => key + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The action failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Every account on the platform. Status changes revoke active sessions."
      />

      <form onSubmit={submitFilters} className="flex flex-wrap items-center gap-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name or email"
          aria-label="Search users"
          className="max-w-xs"
        />
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by account status"
          className={selectClassName}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="disabled">Disabled</option>
        </select>
        <select
          value={platform}
          onChange={(event) => setPlatform(event.target.value)}
          aria-label="Filter by platform access"
          className={selectClassName}
        >
          <option value="">All accounts</option>
          <option value="yes">Platform admins</option>
          <option value="no">Non-admins</option>
        </select>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </form>

      <ErrorNotice message={error} />

      {loading ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading users…
        </p>
      ) : result.data.length === 0 ? (
        <EmptyState>No users match these filters.</EmptyState>
      ) : (
        <TableShell>
          <table className={tableClassName}>
            <thead>
              <tr>
                <th className={thClassName}>User</th>
                <th className={thClassName}>Status</th>
                <th className={thClassName}>Platform</th>
                <th className={thClassName}>Memberships</th>
                <th className={thClassName}>Joined</th>
                {canManage && <th className={thClassName}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {result.data.map((account) => (
                <tr key={account.id}>
                  <td className={tdClassName}>
                    <Link
                      href={`/admin/users/${account.id}`}
                      className="font-medium text-on-surface hover:underline"
                    >
                      {account.name}
                    </Link>
                    <p className="text-xs text-on-surface-variant">{account.email}</p>
                  </td>
                  <td className={tdClassName}>
                    <StatusBadge status={account.status} />
                  </td>
                  <td className={tdClassName}>
                    <RoleBadge role={account.platform_role} />
                  </td>
                  <td className={tdClassName}>{account.memberships_count ?? 0}</td>
                  <td className={tdClassName}>{formatDateTime(account.created_at)}</td>
                {canManage && (
                  <td className={tdClassName}>
                    {account.is_self ? (
                      <span className="text-xs text-on-surface-variant">
                        This is you
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {account.status === 'active' && (
                          <Button
                            variant="secondary"
                            disabled={busyId === account.id}
                            onClick={() => void runAction(account, 'suspend')}
                          >
                            Suspend
                          </Button>
                        )}
                        {account.status !== 'active' && (
                          <Button
                            variant="secondary"
                            disabled={busyId === account.id}
                            onClick={() => void runAction(account, 'activate')}
                          >
                            Activate
                          </Button>
                        )}
                        {account.status !== 'disabled' && (
                          <Button
                            variant="ghost"
                            disabled={busyId === account.id}
                            onClick={() => void runAction(account, 'disable')}
                          >
                            Disable
                          </Button>
                        )}
                      </div>
                    )}
                  </td>
                )}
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
