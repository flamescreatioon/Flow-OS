'use client';

import { useEffect, useState } from 'react';
import { getPublicStatus } from './service';
import type { PublicStatus } from '@/types';

interface MaintenanceScreenProps {
  supportEmail?: string | null;
  announcement?: string | null;
}

/**
 * Shown instead of the site while the platform is in maintenance mode. It is
 * deliberately self-contained: no session, no tenant context, no API calls.
 */
export function MaintenanceScreen({ supportEmail, announcement }: MaintenanceScreenProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FFFBF4] px-4">
      <div className="w-full max-w-md text-center">
        <p className="text-sm font-bold uppercase tracking-widest text-orange-600">
          flowOS
        </p>
        <h1 className="mt-4 text-3xl font-extrabold leading-tight text-neutral-900">
          We&apos;ll be back shortly.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-600">
          flowOS is down for scheduled maintenance. Your data is safe and nothing
          has been lost.
        </p>
        {announcement ? (
          <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm text-neutral-700 shadow-sm">
            {announcement}
          </p>
        ) : null}
        {supportEmail ? (
          <p className="mt-6 text-sm text-neutral-500">
            Need help now?{' '}
            <a
              href={`mailto:${supportEmail}`}
              className="font-semibold text-neutral-900 underline"
            >
              {supportEmail}
            </a>
          </p>
        ) : null}
      </div>
    </main>
  );
}

interface MaintenanceGateProps {
  children: React.ReactNode;
  /**
   * Status resolved on the server. When provided the gate renders the right
   * thing on first paint; otherwise it asks the API on mount.
   */
  initialStatus?: PublicStatus | null;
}

export function MaintenanceGate({ children, initialStatus }: MaintenanceGateProps) {
  const [status, setStatus] = useState<PublicStatus | null>(initialStatus ?? null);
  const [resolved, setResolved] = useState(initialStatus !== undefined);

  useEffect(() => {
    if (initialStatus !== undefined) return;

    let cancelled = false;
    getPublicStatus()
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch(() => {
        // An unreachable API must not hide the app behind a spinner.
        if (!cancelled) setStatus(null);
      })
      .finally(() => {
        if (!cancelled) setResolved(true);
      });

    return () => {
      cancelled = true;
    };
  }, [initialStatus]);

  if (!resolved) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading…
        </p>
      </div>
    );
  }

  if (status?.maintenance_mode) {
    return (
      <MaintenanceScreen
        supportEmail={status.support_email}
        announcement={status.announcement}
      />
    );
  }

  return <>{children}</>;
}
