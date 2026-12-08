'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  LayoutDashboard,
  LogOut,
  Mail,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import { useSession } from '@/features/auth/session-context';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/utils/cn';

interface AdminNavLink {
  label: string;
  href: string;
  icon: LucideIcon;
}

const navLinks: AdminNavLink[] = [
  { label: 'Overview', href: '/admin', icon: LayoutDashboard },
  { label: 'Organizations', href: '/admin/organizations', icon: Building2 },
  { label: 'Users', href: '/admin/users', icon: Users },
  { label: 'Platform admins', href: '/admin/admins', icon: ShieldCheck },
  { label: 'Audit log', href: '/admin/audit', icon: ScrollText },
  { label: 'Waitlist', href: '/admin/waitlist', icon: Mail },
  { label: 'Settings', href: '/admin/settings', icon: Settings },
];

function isActive(pathname: string, href: string): boolean {
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, signOut } = useSession();

  return (
    <div className="flex min-h-dvh bg-surface-container-low">
      <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col bg-surface md:flex">
        <div className="flex h-16 items-center gap-3 px-5">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
            <Waves className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-on-surface">flowOS</p>
            <p className="truncate text-xs text-on-surface-variant">Platform admin</p>
          </div>
        </div>

        <nav aria-label="Platform navigation" className="flex-1 space-y-1 px-4 pt-2">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-12 items-center gap-3 rounded-full px-4 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-variant hover:bg-secondary-container',
                )}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 px-4 pb-4 pt-2">
          <Link
            href="/dashboard"
            className="flex h-11 items-center gap-3 rounded-full px-4 text-sm font-medium text-on-surface-variant transition-colors hover:bg-secondary-container"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to workspace
          </Link>
          <div className="flex items-center gap-3 rounded-2xl bg-secondary-container p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-on-surface">
                {user?.name ?? '—'}
              </p>
              <p className="truncate text-xs text-on-surface-variant">
                {user?.platform_role === 'super_admin' ? 'Super admin' : 'Support'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 bg-surface px-4 sm:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-on-primary">
              <Waves className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-on-surface">Platform admin</span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Badge tone="primary">
              {user?.platform_role === 'super_admin' ? 'Super admin' : 'Support'}
            </Badge>
            <Link
              href="/dashboard"
              className="text-sm font-medium text-on-surface-variant hover:text-on-surface"
            >
              Workspace
            </Link>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
