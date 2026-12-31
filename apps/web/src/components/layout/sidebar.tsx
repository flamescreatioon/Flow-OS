'use client';

import { useCallback, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Banknote,
  BarChart3,
  Boxes,
  Building2,
  LayoutDashboard,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Wallet,
  Waves,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useSession } from '@/features/auth/session-context';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { useOptionalOutbox } from '@/features/offline/outbox-context';
import { useSidebarCollapsed } from '@/hooks/use-sidebar-collapsed';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/utils/cn';

interface NavLink {
  label: string;
  href: string;
  icon: LucideIcon;
  /** When set, the link is active for any path under this prefix. */
  activePrefix?: string;
}

interface UpcomingLink {
  label: string;
  icon: LucideIcon;
}

const workspaceLinks: NavLink[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'POS', href: '/pos', icon: ShoppingCart, activePrefix: '/pos' },
  { label: 'Catalogue', href: '/catalogue', icon: Package },
  { label: 'Inventory', href: '/inventory', icon: Boxes },
  { label: 'Purchasing', href: '/purchasing', icon: Truck },
  { label: 'Invoicing', href: '/invoicing', icon: ReceiptText },
  { label: 'Expenses', href: '/expenses', icon: Wallet },
  { label: 'Payments', href: '/payments', icon: Banknote, activePrefix: '/payments' },
  { label: 'Organizations', href: '/organizations', icon: Building2 },
  {
    label: 'Administration',
    href: '/administration',
    icon: ShieldCheck,
    activePrefix: '/administration',
  },
];

const platformLink: NavLink = {
  label: 'Platform admin',
  href: '/admin',
  icon: ShieldCheck,
};

const upcomingLinks: UpcomingLink[] = [
  { label: 'Sales', icon: ShoppingCart },
  { label: 'Expenses', icon: Wallet },
  { label: 'Reporting', icon: BarChart3 },
];

const settingsLink: UpcomingLink = { label: 'Settings', icon: Settings };

/** A section is active for its own route and any nested route beneath it. */
function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Signing out clears the local write queue (ADR 0034), so unsent work is
 * confirmed rather than silently discarded.
 */
function useSignOut(): () => void {
  const { signOut } = useSession();
  const outbox = useOptionalOutbox();

  return useCallback(() => {
    const remaining = outbox?.pendingCount ?? 0;
    if (
      remaining > 0 &&
      !window.confirm(
        `${remaining} change${remaining === 1 ? '' : 's'} have not reached the server yet. Sign out and discard them?`,
      )
    ) {
      return;
    }
    void signOut();
  }, [outbox, signOut]);
}

export interface SidebarProps {
  /** Whether the mobile navigation drawer is open. */
  mobileOpen: boolean;
  /** Closes the mobile navigation drawer. */
  onMobileClose: () => void;
}

function BrandMark() {
  return (
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
      <Waves className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}

function RailTooltip({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-on-surface px-2.5 py-1.5 text-sm font-medium text-surface opacity-0 transition-opacity group-hover:opacity-100"
    >
      {label}
    </span>
  );
}

interface NavItemProps {
  item: NavLink;
  active: boolean;
  onNavigate?: () => void;
}

function RailLink({ item, active, onNavigate }: NavItemProps) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={item.label}
      className={cn(
        'group relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors',
        active
          ? 'border border-on-surface/10 bg-surface text-on-surface shadow-sm'
          : 'text-on-surface-variant hover:bg-secondary-container hover:text-on-surface',
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      <RailTooltip label={item.label} />
    </Link>
  );
}

function RailUpcoming({ item }: { item: UpcomingLink }) {
  const Icon = item.icon;
  return (
    <span
      aria-disabled="true"
      aria-label={`${item.label} (coming soon)`}
      className="group relative flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-variant/50"
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      <RailTooltip label={`${item.label} (coming soon)`} />
    </span>
  );
}

function PanelLink({ item, active, onNavigate }: NavItemProps) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-11 items-center gap-3 rounded-xl border px-3 text-sm font-medium transition-colors',
        active
          ? 'border-on-surface/10 bg-surface text-on-surface shadow-sm'
          : 'border-transparent text-on-surface-variant hover:bg-secondary-container hover:text-on-surface',
      )}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

function PanelUpcoming({ item }: { item: UpcomingLink }) {
  const Icon = item.icon;
  return (
    <span
      aria-disabled="true"
      className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-on-surface-variant/60"
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="truncate">{item.label}</span>
      <Badge className="ml-auto">Soon</Badge>
    </span>
  );
}

interface SidebarRailProps {
  onExpand: () => void;
  onNavigate?: () => void;
}

function SidebarRail({ onExpand, onNavigate }: SidebarRailProps) {
  const pathname = usePathname();
  const { user } = useSession();
  const handleSignOut = useSignOut();

  return (
    <nav
      aria-label="Module rail"
      className="flex h-full w-[72px] shrink-0 flex-col items-center rounded-2xl border border-on-surface/10 bg-surface py-3"
    >
      <Link
        href="/dashboard"
        onClick={onNavigate}
        aria-label="flowOS home"
        className="flex h-11 w-11 items-center justify-center rounded-xl"
      >
        <BrandMark />
      </Link>
      <button
        type="button"
        onClick={onExpand}
        aria-label="Expand sidebar"
        className="mt-1 inline-flex h-10 w-10 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-secondary-container hover:text-on-surface"
      >
        <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="mt-3 flex w-full min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto overflow-x-hidden border-t border-on-surface/10 pt-3">
        {workspaceLinks.map((item) => (
          <RailLink
            key={item.href}
            item={item}
            active={isActive(pathname, item.href)}
            onNavigate={onNavigate}
          />
        ))}
        {user?.platform_role && (
          <RailLink
            item={platformLink}
            active={isActive(pathname, platformLink.href)}
            onNavigate={onNavigate}
          />
        )}
      </div>
      <div className="flex w-full shrink-0 flex-col items-center gap-1 border-t border-on-surface/10 pt-3">
        <RailUpcoming item={settingsLink} />
        <span title={user?.name ?? ''} className="mt-1">
          <Avatar name={user?.name ?? ''} className="h-9 w-9" />
        </span>
        <button
          type="button"
          onClick={handleSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-secondary-container hover:text-on-surface"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

interface SidebarPanelProps {
  variant: 'panel' | 'drawer';
  onClose: () => void;
  onNavigate?: () => void;
}

function SidebarPanel({ variant, onClose, onNavigate }: SidebarPanelProps) {
  const pathname = usePathname();
  const { user } = useSession();
  const { activeOrganization } = useActiveOrganization();
  const handleSignOut = useSignOut();

  const isDrawer = variant === 'drawer';
  const CloseIcon = isDrawer ? X : PanelLeftClose;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-on-surface/10 bg-surface">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-on-surface/10 px-4">
        <BrandMark />
        <span className="text-lg font-semibold text-on-surface">flowOS</span>
        <button
          type="button"
          onClick={onClose}
          aria-label={isDrawer ? 'Close navigation' : 'Collapse sidebar'}
          className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-secondary-container hover:text-on-surface"
        >
          <CloseIcon className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-sm font-medium text-on-surface-variant">Menu</p>
        <div className="space-y-1">
          {workspaceLinks.map((item) => (
            <PanelLink
              key={item.href}
              item={item}
              active={isActive(pathname, item.href)}
              onNavigate={onNavigate}
            />
          ))}
          {user?.platform_role && (
            <PanelLink
              item={platformLink}
              active={isActive(pathname, platformLink.href)}
              onNavigate={onNavigate}
            />
          )}
        </div>

        <p className="px-3 pb-2 pt-6 text-sm font-medium text-on-surface-variant">
          Coming soon
        </p>
        <div className="space-y-1">
          {upcomingLinks.map((item) => (
            <PanelUpcoming key={item.label} item={item} />
          ))}
          <PanelUpcoming item={settingsLink} />
        </div>
      </nav>

      <div className="shrink-0 border-t border-on-surface/10 p-3">
        <div className="flex items-center gap-3 rounded-xl px-1 py-1">
          <Avatar name={user?.name ?? ''} className="h-9 w-9" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-on-surface">
              {user?.name ?? '—'}
            </p>
            <p className="truncate text-xs text-on-surface-variant">
              {activeOrganization?.name ?? 'No organization'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-secondary-container hover:text-on-surface"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function Sidebar({ mobileOpen, onMobileClose }: SidebarProps) {
  const { collapsed, toggleCollapsed } = useSidebarCollapsed();

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onMobileClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen, onMobileClose]);

  return (
    <>
      <aside
        data-collapsed={collapsed || undefined}
        className="sticky top-0 hidden h-dvh shrink-0 gap-2 p-2 md:flex"
      >
        {collapsed ? (
          <SidebarRail onExpand={toggleCollapsed} />
        ) : (
          <div className="w-[280px] shrink-0">
            <SidebarPanel variant="panel" onClose={toggleCollapsed} />
          </div>
        )}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            aria-hidden="true"
            onClick={onMobileClose}
            className="scrim-in absolute inset-0 bg-scrim/50"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="drawer-in absolute inset-y-0 left-0 flex w-[296px] flex-col p-2"
          >
            <SidebarPanel
              variant="drawer"
              onClose={onMobileClose}
              onNavigate={onMobileClose}
            />
          </div>
        </div>
      )}
    </>
  );
}
