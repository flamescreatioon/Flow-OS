'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/features/auth/session-context';
import {
  activateOrganization,
  closeOrganization,
  createOrganization,
  listOrganizations,
  suspendOrganization,
} from '@/features/platform/service';
import {
  EmptyState,
  ErrorNotice,
  PageHeader,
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
import type { PaginatedResponse, PlatformOrganization } from '@/types';

export default function AdminOrganizationsPage() {
  const { user } = useSession();
  const canManage = user?.platform_role === 'super_admin';

  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [applied, setApplied] = useState({ q: '', status: '' });
  const [result, setResult] = useState<PaginatedResponse<PlatformOrganization> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [currency, setCurrency] = useState('NGN');
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listOrganizations({
      page,
      per_page: 25,
      q: applied.q || undefined,
      status: applied.status || undefined,
    })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load organizations.');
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
    setApplied({ q: query.trim(), status });
  }

  function changePage(next: number) {
    setResult(null);
    setPage(next);
  }

  async function runAction(
    organization: PlatformOrganization,
    action: 'suspend' | 'activate' | 'close',
  ) {
    setBusyId(organization.id);
    setError(null);
    try {
      if (action === 'suspend') await suspendOrganization(organization.id);
      if (action === 'activate') await activateOrganization(organization.id);
      if (action === 'close') await closeOrganization(organization.id);
      setReloadKey((key) => key + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The action failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function submitCreate(event: React.FormEvent) {
    event.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createOrganization({
        name: name.trim(),
        legal_name: legalName.trim() || undefined,
        owner_email: ownerEmail.trim(),
        currency_code: currency.trim() || undefined,
      });
      setName('');
      setLegalName('');
      setOwnerEmail('');
      setNotice(`${created.name} created. The owner can sign in now.`);
      setReloadKey((key) => key + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create the organization.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organizations"
        description="Every tenant on the platform. Lifecycle changes are audited."
      />

      {canManage && (
        <Card>
          <CardTitle>Add an organisation</CardTitle>
          <p className="mt-1 text-xs text-on-surface-variant">
            The owner must already have an account. They receive the owner role and
            can invite the rest of their team.
          </p>
          <form onSubmit={submitCreate} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
              Name
              <Input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Acme Trading"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
              Legal name
              <Input
                value={legalName}
                onChange={(event) => setLegalName(event.target.value)}
                placeholder="Acme Trading Limited"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
              Owner email
              <Input
                required
                type="email"
                value={ownerEmail}
                onChange={(event) => setOwnerEmail(event.target.value)}
                placeholder="owner@example.com"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
              Currency
              <Input
                value={currency}
                maxLength={3}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              />
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={creating}>
                {creating ? 'Creating…' : 'Create organisation'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {notice && (
        <p
          role="status"
          className="rounded-xl bg-success-container px-4 py-3 text-sm text-on-success-container"
        >
          {notice}
        </p>
      )}

      <form onSubmit={submitFilters} className="flex flex-wrap items-center gap-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, slug, or legal name"
          aria-label="Search organizations"
          className="max-w-xs"
        />
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by status"
          className={selectClassName}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="closed">Closed</option>
        </select>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </form>

      <ErrorNotice message={error} />

      {loading ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading organizations…
        </p>
      ) : result.data.length === 0 ? (
        <EmptyState>No organizations match these filters.</EmptyState>
      ) : (
        <TableShell>
          <table className={tableClassName}>
            <thead>
              <tr>
                <th className={thClassName}>Organization</th>
                <th className={thClassName}>Status</th>
                <th className={thClassName}>Members</th>
                <th className={thClassName}>Branches</th>
                <th className={thClassName}>Invoices</th>
                <th className={thClassName}>Created</th>
                {canManage && <th className={thClassName}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {result.data.map((organization) => (
                <tr key={organization.id}>
                  <td className={tdClassName}>
                    <Link
                      href={`/admin/organizations/${organization.id}`}
                      className="font-medium text-on-surface hover:underline"
                    >
                      {organization.name}
                    </Link>
                    <p className="text-xs text-on-surface-variant">{organization.slug}</p>
                  </td>
                  <td className={tdClassName}>
                    <StatusBadge status={organization.status} />
                  </td>
                  <td className={tdClassName}>{organization.memberships_count ?? 0}</td>
                  <td className={tdClassName}>{organization.branches_count ?? 0}</td>
                  <td className={tdClassName}>{organization.invoices_count ?? 0}</td>
                  <td className={tdClassName}>{formatDateTime(organization.created_at)}</td>
                  {canManage && (
                    <td className={tdClassName}>
                      <div className="flex flex-wrap gap-2">
                        {organization.status === 'active' && (
                          <Button
                            variant="secondary"
                            disabled={busyId === organization.id}
                            onClick={() => void runAction(organization, 'suspend')}
                          >
                            Suspend
                          </Button>
                        )}
                        {organization.status === 'suspended' && (
                          <Button
                            variant="secondary"
                            disabled={busyId === organization.id}
                            onClick={() => void runAction(organization, 'activate')}
                          >
                            Activate
                          </Button>
                        )}
                        {organization.status !== 'closed' && (
                          <Button
                            variant="ghost"
                            disabled={busyId === organization.id}
                            onClick={() => void runAction(organization, 'close')}
                          >
                            Close
                          </Button>
                        )}
                      </div>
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
