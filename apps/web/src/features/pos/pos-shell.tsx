'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, ShoppingCart } from 'lucide-react';
import { useSession } from '@/features/auth/session-context';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { cn } from '@/utils/cn';

/**
 * Minimal full-height chrome for the point-of-sale terminal (ADR 0040).
 * The terminal is deliberately outside the workspace app shell: it has no
 * sidebar and no page padding, because it is meant to fill a counter screen.
 */
export function PosShell({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useSession();
  const { activeOrganization } = useActiveOrganization();
  const pathname = usePathname();
  const [clock, setClock] = useState<string | null>(null);

  useEffect(() => {
    const tick = () =>
      setClock(
        new Intl.DateTimeFormat('en-NG', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date()),
      );
    tick();
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, []);

  const onSellScreen = pathname === '/pos';

  return (
    <div className="flex h-dvh flex-col bg-surface-container">
      <header className="border-b border-surface-container-high bg-surface">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-on-surface">Point of sale</p>
            <p className="text-xs text-on-surface-variant">
              {activeOrganization?.name ?? 'No organization selected'}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <span
              className="hidden rounded-full bg-secondary-container px-3 py-1 text-sm font-medium text-on-secondary-container sm:inline"
              aria-label="Current time"
            >
              {clock ?? '–:–'}
            </span>
            <Link
              href="/pos/sales"
              className={cn(
                'inline-flex h-9 items-center rounded-full px-3 text-sm font-medium transition-colors',
                onSellScreen
                  ? 'text-on-surface-variant hover:bg-secondary-container'
                  : 'bg-primary-container text-on-primary-container',
              )}
            >
              Sales history
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-on-surface-variant transition-colors hover:bg-secondary-container"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Workspace
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-full px-3 py-1.5 text-sm font-medium text-on-surface-variant transition-colors hover:bg-secondary-container"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="min-h-0 flex-1">{children}</main>
    </div>
  );
}
