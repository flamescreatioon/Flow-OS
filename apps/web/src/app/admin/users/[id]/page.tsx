'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useSession } from '@/features/auth/session-context';
import {
  activateUser,
  disableUser,
  getUser,
  resetUserMfa,
  revokeUserSessions,
  suspendUser,
} from '@/features/platform/service';
import {
  ErrorNotice,
  PageHeader,
  RoleBadge,
  StatusBadge,
  formatDateTime,
} from '@/features/platform/components';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import type { PlatformUser } from '@/types';

function DetailRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-outline-variant/60 py-2 last:border-0">
      <dt className="text-sm text-on-surface-variant">{label}</dt>
      <dd className="text-right text-sm text-on-surface">{value ?? '—'}</dd>
    </div>
  );
}

export default function AdminUserDetailPage() {
  const params = useParams<{ id: string }>();
  const userId = params.id;
  const { user } = useSession();
  const canManage = user?.platform_role === 'super_admin';

  const [account, setAccount] = useState<PlatformUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getUser(userId)
      .then((data) => {
        if (!cancelled) setAccount(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load the account.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(message);
      setReloadKey((key) => key + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The action failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={account?.name ?? 'Account'}
        description={account?.email}
        actions={
          <Link
            href="/admin/users"
            className="text-sm font-medium text-on-surface-variant hover:text-on-surface"
          >
            Back to users
          </Link>
        }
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

      {account === null ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading account…
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle>Account</CardTitle>
            <dl className="mt-3">
              <DetailRow label="Status" value={account.status} />
              <DetailRow label="Platform role" value={account.platform_role ?? 'None'} />
              <DetailRow
                label="Email verified"
                value={account.email_verified_at ? formatDateTime(account.email_verified_at) : 'No'}
              />
              <DetailRow label="MFA enrolled" value={account.mfa_enrolled ? 'Yes' : 'No'} />
              <DetailRow label="Joined" value={formatDateTime(account.created_at)} />
              <DetailRow label="Updated" value={formatDateTime(account.updated_at)} />
            </dl>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <StatusBadge status={account.status} />
              <RoleBadge role={account.platform_role} />
            </div>
          </Card>

          <Card>
            <CardTitle>Memberships</CardTitle>
            {account.memberships && account.memberships.length > 0 ? (
              <ul className="mt-3 divide-y divide-outline-variant/60">
                {account.memberships.map((membership) => (
                  <li
                    key={membership.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-on-surface">
                        {membership.organization_name ?? membership.organization_id}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        Joined {formatDateTime(membership.joined_at)}
                      </p>
                    </div>
                    <StatusBadge status={membership.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-on-surface-variant">
                This account does not belong to any organization.
              </p>
            )}
          </Card>

        {canManage && (
          <Card className="lg:col-span-2">
            <CardTitle>Administration</CardTitle>
            {account.is_self ? (
              <p className="mt-2 text-sm text-on-surface-variant">
                This is your own account. Status changes are blocked so you cannot
                lock yourself out of the back office.
              </p>
            ) : (
              <>
                <p className="mt-2 text-sm text-on-surface-variant">
                  Suspending or disabling an account revokes its tokens and devices.
                  Resetting MFA forces re-enrollment on next sign-in.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {account.status === 'active' ? (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void run(() => suspendUser(account.id), 'Account suspended.')}
                    >
                      Suspend account
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void run(() => activateUser(account.id), 'Account activated.')}
                    >
                      Activate account
                    </Button>
                  )}
                  {account.status !== 'disabled' && (
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void run(() => disableUser(account.id), 'Account disabled.')}
                    >
                      Disable account
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => revokeUserSessions(account.id),
                        'All sessions and devices were revoked.',
                      )
                    }
                  >
                    Revoke sessions
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy || !account.mfa_enrolled}
                    onClick={() => void run(() => resetUserMfa(account.id), 'MFA enrollment reset.')}
                  >
                    Reset MFA
                  </Button>
                </div>
              </>
            )}
          </Card>
        )}
        </div>
      )}
    </div>
  );
}
