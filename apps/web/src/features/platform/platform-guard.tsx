'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from '@/features/auth/session-context';
import { config } from '@/config';
import { Button } from '@/components/ui/button';

/**
 * Client-side gate for the platform portal (ADR 0038). The API's
 * platform-admin middleware is the authority; this only routes the user to
 * the right surface and never grants anything.
 */
export function PlatformGuard({ children }: { children: React.ReactNode }) {
  const { status, user, signOut } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace(`${config.auth.loginPath}?next=${encodeURIComponent('/platform')}`);
    }
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading…
        </p>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  if (user?.platform_role !== 'platform_admin') {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md space-y-4 rounded-2xl bg-surface p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-on-surface">Not authorized</h1>
          <p className="text-sm text-on-surface-variant">
            This area is reserved for flowOS platform administrators.
          </p>
          <div className="flex justify-center gap-3">
            <Link
              href={config.auth.dashboardPath}
              className="inline-flex h-10 items-center rounded-full bg-secondary-container px-4 text-sm font-medium text-on-secondary-container transition-colors hover:bg-secondary-container/70"
            >
              Back to workspace
            </Link>
            <Button variant="ghost" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
