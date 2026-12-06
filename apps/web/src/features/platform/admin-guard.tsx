'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/features/auth/session-context';
import { config } from '@/config';

/**
 * Client-side gate for the platform area. The API is authoritative: every
 * platform route re-checks the active grant server-side. This guard only
 * keeps the UI from rendering for accounts without platform authority.
 */
export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { status, user } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace(config.auth.loginPath);
      return;
    }
    if (status === 'authenticated' && !user?.platform_role) {
      router.replace(config.auth.dashboardPath);
    }
  }, [status, user, router]);

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500" aria-live="polite">
          Loading…
        </p>
      </div>
    );
  }

  if (status === 'unauthenticated' || !user?.platform_role) {
    return null;
  }

  return <>{children}</>;
}
