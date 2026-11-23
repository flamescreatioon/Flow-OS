'use client';

import { useSession } from '@/features/auth/session-context';
import { Avatar } from '@/components/ui/avatar';
import { Waves } from 'lucide-react';

/**
 * Minimal chrome for the platform portal (ADR 0038): no organization picker
 * and no workspace navigation — the portal is intentionally separate from
 * the tenant workspace.
 */
export function PlatformShell({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useSession();

  return (
    <div className="min-h-screen bg-surface-container">
      <header className="sticky top-0 z-10 border-b border-surface-container-high bg-surface">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-on-surface text-surface">
            <Waves className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-on-surface">flowOS Platform</p>
            <p className="text-xs text-on-surface-variant">Internal back office</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Avatar name={user?.name ?? ''} className="h-9 w-9" />
            <span className="hidden text-sm font-medium text-on-surface sm:inline">
              {user?.name ?? ''}
            </span>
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
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
