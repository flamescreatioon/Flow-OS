'use client';

import { useEffect, useState } from 'react';
import {
  grantAdmin,
  listAdmins,
  revokeAdmin,
  updateAdmin,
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
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import type { PaginatedResponse, PlatformAdmin, PlatformRole } from '@/types';

export default function AdminAdminsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<PaginatedResponse<PlatformAdmin> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<PlatformRole>('support');
  const [notes, setNotes] = useState('');
  const [granting, setGranting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listAdmins({ page, per_page: 25, status: status || undefined })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load platform admins.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [page, status, reloadKey]);

  const loading = result === null;

  function changePage(next: number) {
    setResult(null);
    setPage(next);
  }

  function changeStatus(next: string) {
    setResult(null);
    setPage(1);
    setStatus(next);
  }

  async function submitGrant(event: React.FormEvent) {
    event.preventDefault();
    setGranting(true);
    setError(null);
    setNotice(null);
    try {
      const result = await grantAdmin({
        email: email.trim(),
        role,
        notes: notes.trim() || undefined,
      });
      setEmail('');
      setNotes('');
      setNotice(
        result.status === 'invited'
          ? `Invitation sent to ${result.email}. Access starts when they accept and set up their account.`
          : 'Platform access granted. The account has been emailed.',
      );
      setReloadKey((key) => key + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to grant platform access.');
    } finally {
      setGranting(false);
    }
  }

  async function changeRole(admin: PlatformAdmin, nextRole: PlatformRole) {
    setBusyId(admin.id);
    setError(null);
    setNotice(null);
    try {
      await updateAdmin(admin.id, { role: nextRole });
      setNotice('Role updated.');
      setReloadKey((key) => key + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update the role.');
    } finally {
      setBusyId(null);
    }
  }

  async function revoke(admin: PlatformAdmin) {
    setBusyId(admin.id);
    setError(null);
    setNotice(null);
    try {
      await revokeAdmin(admin.id);
      setNotice('Platform access revoked.');
      setReloadKey((key) => key + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to revoke platform access.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform admins"
        description="Platform authority is separate from organization membership. The last super admin cannot be removed."
      />

      <ErrorNotice message={error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl bg-success-container px-4 py-3 text-sm text-on-success-container"
        >
          {notice}
        </p>
      )}

        <Card>
          <CardTitle>Grant platform access</CardTitle>
          <p className="mt-1 text-xs text-on-surface-variant">
            An existing account is granted immediately. An unknown address is emailed
            an invitation to set up an account first.
          </p>
          <form onSubmit={submitGrant} className="mt-4 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
            Account email
            <Input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="ops@flowos.ng"
              className="w-64"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
            Role
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as PlatformRole)}
              className={selectClassName}
            >
              <option value="support">Support</option>
              <option value="super_admin">Super admin</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
            Notes
            <Input
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional"
              className="w-64"
            />
          </label>
          <Button type="submit" disabled={granting}>
            {granting ? 'Granting…' : 'Grant access'}
          </Button>
        </form>
      </Card>

      <div className="flex items-center gap-2">
        <select
          value={status}
          onChange={(event) => changeStatus(event.target.value)}
          aria-label="Filter by grant status"
          className={selectClassName}
        >
          <option value="">All grants</option>
          <option value="active">Active</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading platform admins…
        </p>
      ) : result.data.length === 0 ? (
        <EmptyState>No platform grants match this filter.</EmptyState>
      ) : (
        <TableShell>
          <table className={tableClassName}>
            <thead>
              <tr>
                <th className={thClassName}>Account</th>
                <th className={thClassName}>Role</th>
                <th className={thClassName}>Status</th>
                <th className={thClassName}>Granted</th>
                <th className={thClassName}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((admin) => (
                <tr key={admin.id}>
                  <td className={tdClassName}>
                    <p className="font-medium text-on-surface">{admin.user?.name ?? '—'}</p>
                    <p className="text-xs text-on-surface-variant">{admin.user?.email}</p>
                  </td>
                  <td className={tdClassName}>
                    <RoleBadge role={admin.role} />
                  </td>
                  <td className={tdClassName}>
                    <StatusBadge status={admin.status} />
                  </td>
                  <td className={tdClassName}>{formatDateTime(admin.granted_at)}</td>
                  <td className={tdClassName}>
                    {admin.status === 'active' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={admin.role}
                          disabled={busyId === admin.id}
                          onChange={(event) =>
                            void changeRole(admin, event.target.value as PlatformRole)
                          }
                          aria-label={`Role for ${admin.user?.email ?? admin.id}`}
                          className={selectClassName}
                        >
                          <option value="support">Support</option>
                          <option value="super_admin">Super admin</option>
                        </select>
                        <Button
                          variant="ghost"
                          disabled={busyId === admin.id}
                          onClick={() => void revoke(admin)}
                        >
                          Revoke
                        </Button>
                      </div>
                    ) : (
                      <span className="text-sm text-on-surface-variant">
                        Revoked {formatDateTime(admin.revoked_at)}
                      </span>
                    )}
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
