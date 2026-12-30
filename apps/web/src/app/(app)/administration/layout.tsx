'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AdminPermissionsProvider, useAdminPermissions } from '@/features/admin/admin-permissions-context';
import { ADMIN_PERMISSIONS } from '@/features/admin/permissions';
import { cn } from '@/utils/cn';

interface AdminTab {
  label: string;
  href: string;
  /** Presentation-only gate; the API re-authorizes every request. */
  permission: string;
}

const adminTabs: AdminTab[] = [
  { label: 'Members', href: '/administration/members', permission: ADMIN_PERMISSIONS.membershipView },
  { label: 'Roles', href: '/administration/roles', permission: ADMIN_PERMISSIONS.roleView },
  { label: 'Invitations', href: '/administration/invitations', permission: ADMIN_PERMISSIONS.membershipInvite },
  { label: 'Branches', href: '/administration/branches', permission: ADMIN_PERMISSIONS.branchView },
  { label: 'Organization', href: '/administration/organization', permission: ADMIN_PERMISSIONS.organizationView },
];

function AdminTabs() {
  const pathname = usePathname();
  const { permissions, loadFailed } = useAdminPermissions();

  if (permissions === null) {
    return (
      <nav aria-label="Administration sections" aria-busy={loadFailed ? undefined : 'true'}>
        {loadFailed ? (
          <p role="alert" className="text-sm text-on-surface-variant">
            Unable to load your permissions. Tabs may be incomplete; the server
            still enforces access on every action.
          </p>
        ) : (
          <p className="text-sm text-on-surface-variant" aria-live="polite">
            Loading…
          </p>
        )}
      </nav>
    );
  }

  const visibleTabs = adminTabs.filter((tab) => permissions.has(tab.permission));

  return (
    <nav aria-label="Administration sections" className="flex flex-wrap gap-2">
      {visibleTabs.map((tab) => {
        const active = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex h-9 items-center rounded-full px-4 text-sm font-medium transition-colors',
              active
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-variant hover:bg-secondary-container',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminPermissionsProvider>
      <div className="space-y-6">
        <header className="space-y-4">
          <div>
            <h1 className="text-2xl font-semibold text-on-surface">Administration</h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              People, access, branches, and organization settings.
            </p>
          </div>
          <AdminTabs />
        </header>
        {children}
      </div>
    </AdminPermissionsProvider>
  );
}
