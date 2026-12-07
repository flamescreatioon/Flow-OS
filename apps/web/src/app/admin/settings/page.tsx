'use client';

import { useEffect, useState } from 'react';
import type { TextareaHTMLAttributes } from 'react';
import { useSession } from '@/features/auth/session-context';
import {
  getLandingContent,
  getSettings,
  updateSettings,
} from '@/features/platform/service';
import { ErrorNotice, PageHeader } from '@/features/platform/components';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils/cn';
import type { LandingContent, PlatformSettings } from '@/types';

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

function TextArea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900',
        'placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500',
        'disabled:cursor-not-allowed disabled:bg-gray-50',
        className,
      )}
      {...props}
    />
  );
}

interface FieldProps {
  label: string;
  value: string;
  disabled: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
}

function Field({ label, value, disabled, placeholder, onChange }: FieldProps) {
  return (
    <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
      {label}
      <Input
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

/** Prices are stored in kobo; operators think in naira. */
function toNaira(minor: number | null): string {
  return minor == null ? '' : String(minor / 100);
}

function toMinor(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const naira = Number(trimmed);
  return Number.isFinite(naira) && naira >= 0 ? Math.round(naira * 100) : null;
}

export default function AdminSettingsPage() {
  const { user } = useSession();
  const canManage = user?.platform_role === 'super_admin';

  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [landing, setLanding] = useState<LandingContent | null>(null);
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

    // The editor works from the merged copy, so it shows what visitors see.
    getLandingContent()
      .then((data) => {
        if (!cancelled) setLanding(data);
      })
      .catch(() => {
        // The rest of the page still works without the landing editor.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function patch(partial: Partial<PlatformSettings>) {
    setSettings((current) => (current ? { ...current, ...partial } : current));
  }

  function patchLanding(updater: (current: LandingContent) => LandingContent) {
    setLanding((current) => (current ? updater(current) : current));
  }

  function setHero(key: keyof LandingContent['hero'], value: string) {
    patchLanding((current) => ({ ...current, hero: { ...current.hero, [key]: value } }));
  }

  function setFeature(index: number, key: 'title' | 'body', value: string) {
    patchLanding((current) => ({
      ...current,
      features: {
        ...current.features,
        items: current.features.items.map((item, i) =>
          i === index ? { ...item, [key]: value } : item,
        ),
      },
    }));
  }

  function addFeature() {
    patchLanding((current) => ({
      ...current,
      features: {
        ...current.features,
        items: [...current.features.items, { title: '', body: '' }],
      },
    }));
  }

  function removeFeature(index: number) {
    patchLanding((current) => ({
      ...current,
      features: {
        ...current.features,
        items: current.features.items.filter((_, i) => i !== index),
      },
    }));
  }

  function setPlan(index: number, partial: Partial<LandingContent['pricing']['plans'][number]>) {
    patchLanding((current) => ({
      ...current,
      pricing: {
        ...current.pricing,
        plans: current.pricing.plans.map((plan, i) =>
          i === index ? { ...plan, ...partial } : plan,
        ),
      },
    }));
  }

  function addPlan() {
    patchLanding((current) => ({
      ...current,
      pricing: {
        ...current.pricing,
        plans: [
          ...current.pricing.plans,
          {
            name: '',
            monthly: null,
            yearly: null,
            blurb: '',
            features: [],
            featured: false,
            cta_label: null,
            cta_href: null,
          },
        ],
      },
    }));
  }

  function removePlan(index: number) {
    patchLanding((current) => ({
      ...current,
      pricing: {
        ...current.pricing,
        plans: current.pricing.plans.filter((_, i) => i !== index),
      },
    }));
  }

  function setFaq(index: number, key: 'q' | 'a', value: string) {
    patchLanding((current) => ({
      ...current,
      faq: {
        ...current.faq,
        items: current.faq.items.map((item, i) =>
          i === index ? { ...item, [key]: value } : item,
        ),
      },
    }));
  }

  function addFaq() {
    patchLanding((current) => ({
      ...current,
      faq: { ...current.faq, items: [...current.faq.items, { q: '', a: '' }] },
    }));
  }

  function removeFaq(index: number) {
    patchLanding((current) => ({
      ...current,
      faq: {
        ...current.faq,
        items: current.faq.items.filter((_, i) => i !== index),
      },
    }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!settings) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await updateSettings({
        ...settings,
        ...(landing ? { landing_content: landing } : {}),
      });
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
        description="Switches that affect the whole platform, and the copy on the landing page. Changes are audited."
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
                description="Take the whole platform offline, including the landing page. Health, sign-in, and this back office stay reachable."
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

          {landing && (
            <>
              <Card>
                <CardTitle>Landing page — hero</CardTitle>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Eyebrow"
                    value={landing.hero.eyebrow}
                    disabled={!canManage}
                    onChange={(value) => setHero('eyebrow', value)}
                  />
                  <Field
                    label="Headline"
                    value={landing.hero.title}
                    disabled={!canManage}
                    onChange={(value) => setHero('title', value)}
                  />
                  <label className="flex flex-col gap-1 text-sm text-on-surface-variant sm:col-span-2">
                    Sub-headline
                    <TextArea
                      rows={3}
                      value={landing.hero.subtitle}
                      disabled={!canManage}
                      onChange={(event) => setHero('subtitle', event.target.value)}
                    />
                  </label>
                  <Field
                    label="Primary button label"
                    value={landing.hero.primary_cta_label}
                    disabled={!canManage}
                    onChange={(value) => setHero('primary_cta_label', value)}
                  />
                  <Field
                    label="Primary button link"
                    value={landing.hero.primary_cta_href}
                    disabled={!canManage}
                    onChange={(value) => setHero('primary_cta_href', value)}
                  />
                  <Field
                    label="Secondary button label"
                    value={landing.hero.secondary_cta_label}
                    disabled={!canManage}
                    onChange={(value) => setHero('secondary_cta_label', value)}
                  />
                  <Field
                    label="Secondary button link"
                    value={landing.hero.secondary_cta_href}
                    disabled={!canManage}
                    onChange={(value) => setHero('secondary_cta_href', value)}
                  />
                  <label className="flex flex-col gap-1 text-sm text-on-surface-variant sm:col-span-2">
                    Social proof line
                    <Input
                      value={landing.hero.social_proof}
                      disabled={!canManage}
                      onChange={(event) => setHero('social_proof', event.target.value)}
                    />
                  </label>
                </div>
              </Card>

              <Card>
                <CardTitle>Landing page — feature cards</CardTitle>
                <div className="mt-4 space-y-4">
                  <Field
                    label="Section heading"
                    value={landing.features.title}
                    disabled={!canManage}
                    onChange={(value) =>
                      patchLanding((current) => ({
                        ...current,
                        features: { ...current.features, title: value },
                      }))
                    }
                  />
                  {landing.features.items.map((item, index) => (
                    <div
                      key={index}
                      className="grid gap-3 rounded-xl border border-outline-variant/60 p-4 sm:grid-cols-2"
                    >
                      <Field
                        label={`Card ${index + 1} title`}
                        value={item.title}
                        disabled={!canManage}
                        onChange={(value) => setFeature(index, 'title', value)}
                      />
                      <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
                        Card {index + 1} body
                        <TextArea
                          rows={2}
                          value={item.body}
                          disabled={!canManage}
                          onChange={(event) => setFeature(index, 'body', event.target.value)}
                        />
                      </label>
                      {canManage && (
                        <div className="sm:col-span-2">
                          <Button variant="ghost" onClick={() => removeFeature(index)}>
                            Remove card
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                  {canManage && (
                    <Button variant="secondary" onClick={addFeature}>
                      Add card
                    </Button>
                  )}
                </div>
              </Card>

              <Card>
                <CardTitle>Landing page — pricing</CardTitle>
                <div className="mt-4 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Section heading"
                      value={landing.pricing.title}
                      disabled={!canManage}
                      onChange={(value) =>
                        patchLanding((current) => ({
                          ...current,
                          pricing: { ...current.pricing, title: value },
                        }))
                      }
                    />
                    <Field
                      label="Section sub-heading"
                      value={landing.pricing.subtitle}
                      disabled={!canManage}
                      onChange={(value) =>
                        patchLanding((current) => ({
                          ...current,
                          pricing: { ...current.pricing, subtitle: value },
                        }))
                      }
                    />
                  </div>
                  {landing.pricing.plans.map((plan, index) => (
                    <div
                      key={index}
                      className="grid gap-3 rounded-xl border border-outline-variant/60 p-4 sm:grid-cols-2"
                    >
                      <Field
                        label="Plan name"
                        value={plan.name}
                        disabled={!canManage}
                        onChange={(value) => setPlan(index, { name: value })}
                      />
                      <Field
                        label="Blurb"
                        value={plan.blurb ?? ''}
                        disabled={!canManage}
                        onChange={(value) => setPlan(index, { blurb: value })}
                      />
                      <Field
                        label="Monthly price (₦)"
                        value={toNaira(plan.monthly)}
                        disabled={!canManage}
                        placeholder="Leave blank for Custom"
                        onChange={(value) => setPlan(index, { monthly: toMinor(value) })}
                      />
                      <Field
                        label="Yearly price (₦)"
                        value={toNaira(plan.yearly)}
                        disabled={!canManage}
                        placeholder="Leave blank for Custom"
                        onChange={(value) => setPlan(index, { yearly: toMinor(value) })}
                      />
                      <label className="flex flex-col gap-1 text-sm text-on-surface-variant sm:col-span-2">
                        Features (one per line)
                        <TextArea
                          rows={4}
                          value={plan.features.join('\n')}
                          disabled={!canManage}
                          onChange={(event) =>
                            setPlan(index, {
                              features: event.target.value
                                .split('\n')
                                .map((line) => line.trim())
                                .filter((line) => line !== ''),
                            })
                          }
                        />
                      </label>
                      <Field
                        label="Button label"
                        value={plan.cta_label ?? ''}
                        disabled={!canManage}
                        placeholder="Get Started Now"
                        onChange={(value) => setPlan(index, { cta_label: value || null })}
                      />
                      <Field
                        label="Button link"
                        value={plan.cta_href ?? ''}
                        disabled={!canManage}
                        placeholder="/register"
                        onChange={(value) => setPlan(index, { cta_href: value || null })}
                      />
                      <label className="flex items-center gap-2 text-sm text-on-surface-variant sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={plan.featured}
                          disabled={!canManage}
                          onChange={(event) =>
                            setPlan(index, { featured: event.target.checked })
                          }
                          className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        Highlight this plan
                      </label>
                      {canManage && (
                        <div className="sm:col-span-2">
                          <Button variant="ghost" onClick={() => removePlan(index)}>
                            Remove plan
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                  {canManage && (
                    <Button variant="secondary" onClick={addPlan}>
                      Add plan
                    </Button>
                  )}
                </div>
              </Card>

              <Card>
                <CardTitle>Landing page — FAQ</CardTitle>
                <div className="mt-4 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Section heading"
                      value={landing.faq.title}
                      disabled={!canManage}
                      onChange={(value) =>
                        patchLanding((current) => ({
                          ...current,
                          faq: { ...current.faq, title: value },
                        }))
                      }
                    />
                    <Field
                      label="Section sub-heading"
                      value={landing.faq.subtitle}
                      disabled={!canManage}
                      onChange={(value) =>
                        patchLanding((current) => ({
                          ...current,
                          faq: { ...current.faq, subtitle: value },
                        }))
                      }
                    />
                  </div>
                  {landing.faq.items.map((item, index) => (
                    <div
                      key={index}
                      className="grid gap-3 rounded-xl border border-outline-variant/60 p-4"
                    >
                      <Field
                        label={`Question ${index + 1}`}
                        value={item.q}
                        disabled={!canManage}
                        onChange={(value) => setFaq(index, 'q', value)}
                      />
                      <label className="flex flex-col gap-1 text-sm text-on-surface-variant">
                        Answer {index + 1}
                        <TextArea
                          rows={3}
                          value={item.a}
                          disabled={!canManage}
                          onChange={(event) => setFaq(index, 'a', event.target.value)}
                        />
                      </label>
                      {canManage && (
                        <div>
                          <Button variant="ghost" onClick={() => removeFaq(index)}>
                            Remove question
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                  {canManage && (
                    <Button variant="secondary" onClick={addFaq}>
                      Add question
                    </Button>
                  )}
                </div>
              </Card>

              <Card>
                <CardTitle>Landing page — footer</CardTitle>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Tagline"
                    value={landing.footer.tagline}
                    disabled={!canManage}
                    onChange={(value) =>
                      patchLanding((current) => ({
                        ...current,
                        footer: { ...current.footer, tagline: value },
                      }))
                    }
                  />
                  <Field
                    label="Footer support email"
                    value={landing.footer.support_email}
                    disabled={!canManage}
                    onChange={(value) =>
                      patchLanding((current) => ({
                        ...current,
                        footer: { ...current.footer, support_email: value },
                      }))
                    }
                  />
                </div>
              </Card>
            </>
          )}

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
