'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  acceptInvitation,
  declineInvitation,
  inspectInvitation,
} from '@/features/admin/service';
import { SessionProvider, useSession } from '@/features/auth/session-context';
import { config } from '@/config';
import { Waves } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { InvitationInspect } from '@/types';

const stateMessages: Record<string, string> = {
  accepted: 'This invitation has already been accepted.',
  declined: 'This invitation was declined.',
  cancelled: 'This invitation was cancelled.',
  expired: 'This invitation has expired.',
};

function BrandHeader() {
  return (
    <div className="flex items-center gap-3">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-on-primary">
        <Waves className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="text-lg font-semibold text-on-surface">flowOS</span>
    </div>
  );
}

function InvitationCard() {
  const { status } = useSession();
  const params = useParams<{ token: string }>();
  const token = typeof params.token === 'string' ? params.token : '';

  const [invite, setInvite] = useState<InvitationInspect | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<'accepted' | 'declined' | null>(null);

  useEffect(() => {
    if (status !== 'authenticated' || !token) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await inspectInvitation(token);
        if (!cancelled) setInvite(result);
      } catch {
        if (!cancelled) setInvalid(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [status, token]);

  async function respond(action: 'accept' | 'decline'): Promise<void> {
    setPending(true);
    setError(null);
    try {
      await (action === 'accept'
        ? acceptInvitation(token)
        : declineInvitation(token));
      setOutcome(action === 'accept' ? 'accepted' : 'declined');
    } catch {
      setError('This invitation could not be used. It may no longer be valid.');
    } finally {
      setPending(false);
    }
  }

  if (status === 'loading') {
    return (
      <p className="text-sm text-on-surface-variant" aria-live="polite">
        Loading…
      </p>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <div className="space-y-4 text-center">
        <h1 className="text-xl font-semibold text-on-surface">
          You have been invited to join an organization
        </h1>
        <p className="text-sm text-on-surface-variant">
          Sign in to view this invitation. If you do not have an account yet,
          create one with the email the invitation was sent to.
        </p>
        <div className="flex justify-center gap-3">
          <Link
            href={`/login?next=${encodeURIComponent(`/invitations/${token}`)}`}
            className="inline-flex h-10 items-center rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="inline-flex h-10 items-center rounded-full bg-secondary-container px-4 text-sm font-medium text-on-secondary-container transition-colors hover:bg-secondary-container/70"
          >
            Create account
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <p className="text-sm text-on-surface-variant" aria-live="polite">
        Loading invitation…
      </p>
    );
  }

  if (invalid || !invite) {
    return (
      <div className="space-y-4 text-center">
        <h1 className="text-xl font-semibold text-on-surface">Invitation unavailable</h1>
        <p className="text-sm text-on-surface-variant">
          This invitation does not exist or is no longer valid. Ask the
          organization to send a new one.
        </p>
        <Link
          href={config.auth.dashboardPath}
          className="inline-flex h-10 items-center rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90"
        >
          Go to dashboard
        </Link>
      </div>
    );
  }

  if (outcome) {
    return (
      <div className="space-y-4 text-center">
        <h1 className="text-xl font-semibold text-on-surface">
          {outcome === 'accepted' ? 'Welcome aboard' : 'Invitation declined'}
        </h1>
        <p className="text-sm text-on-surface-variant">
          {outcome === 'accepted'
            ? `You are now a member of ${invite.organization_name}.`
            : 'The invitation has been declined.'}
        </p>
        <Link
          href={config.auth.dashboardPath}
          className="inline-flex h-10 items-center rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90"
        >
          Go to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-on-surface">
        Invitation to {invite.organization_name}
      </h1>
      <p className="text-sm text-on-surface-variant">
        {invite.email === ''
          ? 'You have been invited to join this organization.'
          : `This invitation was sent to ${invite.email}.`}
      </p>
      {invite.state !== 'pending' ? (
        <Alert variant="info">{stateMessages[invite.state] ?? 'This invitation is no longer pending.'}</Alert>
      ) : (
        <>
          {error && <Alert variant="error">{error}</Alert>}
          <div className="flex justify-center gap-3">
            <Button onClick={() => void respond('accept')} disabled={pending}>
              {pending ? 'Working…' : 'Accept invitation'}
            </Button>
            <Button variant="ghost" onClick={() => void respond('decline')} disabled={pending}>
              Decline
            </Button>
          </div>
          <p className="text-xs text-on-surface-variant">
            Expires {new Date(invite.expires_at).toLocaleString()}
          </p>
        </>
      )}
    </div>
  );
}

export default function InvitationAcceptancePage() {
  return (
    <SessionProvider>
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md space-y-6 rounded-2xl bg-surface p-8 shadow-sm">
          <BrandHeader />
          <InvitationCard />
        </div>
      </main>
    </SessionProvider>
  );
}
