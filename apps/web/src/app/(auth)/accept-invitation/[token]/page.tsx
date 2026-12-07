'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { acceptInvitation, getInvitation } from '@/features/platform/service';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PlatformInvitation } from '@/types';

/**
 * Public landing spot for the emailed platform-admin invitation. The recipient
 * has no session yet, so this page lives outside the admin shell.
 */
export default function AcceptInvitationPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === 'string' ? params.token : '';

  const [invitation, setInvitation] = useState<PlatformInvitation | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getInvitation(token)
      .then((data) => {
        if (!cancelled) setInvitation(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setLoadError(
            cause instanceof Error ? cause.message : 'This invitation link is not valid.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    try {
      await acceptInvitation(
        token,
        invitation?.account_exists
          ? {}
          : { name: name.trim(), password, password_confirmation: confirmation },
      );
      setAccepted(true);
    } catch (cause) {
      setSubmitError(
        cause instanceof Error ? cause.message : 'Unable to accept the invitation.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-gray-900">Invitation unavailable</h2>
        <Alert variant="error">{loadError}</Alert>
        <p className="text-sm text-gray-500">
          Ask a platform super admin to send a new invitation.
        </p>
      </div>
    );
  }

  if (accepted) {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-gray-900">You are all set</h2>
        <Alert variant="success">
          Your platform access is active. Sign in to open the back office.
        </Alert>
        <Link
          href="/login"
          className="inline-flex w-full items-center justify-center rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  if (invitation === null) {
    return (
      <p className="text-sm text-gray-500" aria-live="polite">
        Checking your invitation…
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Accept your invitation</h2>
        <p className="mt-1 text-sm text-gray-500">
          {invitation.email} has been offered {invitation.role_label} access to the
          flowOS back office.
        </p>
      </div>

      {submitError && <Alert variant="error">{submitError}</Alert>}

      {invitation.account_exists ? (
        <p className="text-sm text-gray-600">
          You already have an account with this address. Accepting adds platform
          access to it; your password stays the same.
        </p>
      ) : (
        <>
          <label className="flex flex-col gap-1 text-sm text-gray-600">
            Your name
            <Input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-gray-600">
            Password
            <Input
              required
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-gray-600">
            Confirm password
            <Input
              required
              type="password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="new-password"
            />
          </label>
          <p className="text-xs text-gray-500">
            At least 12 characters, with upper and lower case, a number, and a symbol.
          </p>
        </>
      )}

      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? 'Accepting…' : 'Accept invitation'}
      </Button>
    </form>
  );
}
