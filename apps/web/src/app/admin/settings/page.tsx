'use client';

import { useEffect, useState } from 'react';
import { useSession } from '@/features/auth/session-context';
import { getSettings, updateSettings } from '@/features/platform/service';
import { ErrorNotice, PageHeader } from '@/features/platform/components';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { PlatformSettings } from '@/types';

interface ToggleProps {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}

function Toggle({ label, description, checked, disabled, onChange }: ToggleProps) {
  return (
    <label className="flex items-start gap-3 border-b border-outline-variant/60 py-3 last:border-0">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
      />
      <span>
        <span className="block text-sm font-medium text-on-surface">{label}</span>
        <span className="block text-xs text-on-surface-variant">{description}</span>
      </span>
    </label>
  );
}

export default function AdminSettingsPage() {
  const { user } = useSession();
  const canManage = user?.platform_role === 'super_admin';

  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getSettings()
      .then((data) => {
        if (!cancelled) setSettings(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load settings.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function patch(partial: Partial<PlatformSettings>) {
    setSettings((current) => (current ? { ...current, ...partial } : current));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!settings) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await updateSettings(settings);
      setSettings(updated);
      setNotice('Settings saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform settings"
        description="Switches that affect the whole platform. Changes are audited."
      />

      <ErrorNotice message={error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl bg-success-container px-4 py-3 text-sm text-on-success-container"
        >
          {notice}
        </p>
      )}

      {settings === null ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading settings…
        </p>
      ) : (
        <form onSubmit={save} className="space-y-4">
          <Card>
            <CardTitle>Access</CardTitle>
            <div className="mt-2">
              <Toggle
                label="Public signup"
                description="Allow new accounts to register from the web and mobile clients."
                checked={settings.signup_enabled}
                disabled={!canManage}
                onChange={(checked) => patch({ signup_enabled: checked })}
              />
              <Toggle
                label="Waitlist"
                description="Accept landing-page waitlist signups."
                checked={settings.waitlist_enabled}
                disabled={!canManage}
                onChange={(checked) => patch({ waitlist_enabled: checked })}
              />
              <Toggle
                label="Maintenance mode"
                description="Return 503 for public and tenant API traffic. Health, auth, and platform routes stay reachable."
                checked={settings.maintenance_mode}
                disabled={!canManage}
                onChange={(checked) => patch({ maintenance_mode: checked })}
              />
            </div>
          </Card>

          <Card>
            <CardTitle>Contact and messaging</CardTitle>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
                Support email
                <Input
                  type="email"
                  value={settings.support_email ?? ''}
                  disabled={!canManage}
                  onChange={(event) => patch({ support_email: event.target.value })}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
                Announcement
                <Input
                  value={settings.announcement ?? ''}
                  disabled={!canManage}
                  placeholder="Optional banner text"
                  onChange={(event) => patch({ announcement: event.target.value })}
                />
              </label>
            </div>
          </Card>

          {canManage ? (
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save settings'}
            </Button>
          ) : (
            <p className="text-sm text-on-surface-variant">
              Support accounts have read-only access to platform settings.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
