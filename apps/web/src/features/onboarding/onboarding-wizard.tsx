'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError } from '@/lib/api';
import {
  createOrganization,
  updateOrganization,
} from '@/features/organizations/service';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  BUSINESS_TYPES,
  CURRENCIES,
  EMPTY_VALUES,
  TIMEZONES,
  generateIdempotencyKey,
  slugify,
  validateBasics,
  validateContact,
  type OnboardingValues,
} from '@/features/onboarding/validation';

const STEPS = ['Business basics', 'Locale', 'Contact', 'Review'] as const;

function fieldMessage(
  fieldErrors: Record<string, string[]> | undefined,
  field: string,
): string | null {
  const messages = fieldErrors?.[field];
  return messages && messages.length > 0 ? messages[0] : null;
}

export function OnboardingWizard() {
  const router = useRouter();
  const { selectOrganization } = useActiveOrganization();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<OnboardingValues>(EMPTY_VALUES);
  const [slugEdited, setSlugEdited] = useState(false);
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [serverFields, setServerFields] = useState<Record<string, string[]>>({});
  const idempotencyKey = useRef<string>(generateIdempotencyKey());

  function set<K extends keyof OnboardingValues>(key: K, value: string): void {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  const stepErrors = useMemo(() => {
    if (step === 0) return validateBasics(values);
    if (step === 2) return validateContact(values);
    return {};
  }, [step, values]);

  const canContinue = Object.keys(stepErrors).length === 0;

  function goNext(): void {
    setTouched(true);
    if (!canContinue) return;
    setTouched(false);
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function goBack(): void {
    setTouched(false);
    setFormError(null);
    setStep((s) => Math.max(s - 1, 0));
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const basics = validateBasics(values);
    const contact = validateContact(values);
    if (Object.keys(basics).length > 0 || Object.keys(contact).length > 0) {
      setFormError('Please fix the highlighted fields before creating your business.');
      setStep(Object.keys(basics).length > 0 ? 0 : 2);
      setTouched(true);
      return;
    }
    setPending(true);
    setFormError(null);
    setServerFields({});
    try {
      const organization = await createOrganization(
        {
          name: values.name.trim(),
          slug: values.slug.trim(),
          timezone: values.timezone,
          currency: values.currency,
        },
        { idempotencyKey: idempotencyKey.current },
      );
      const profile: Record<string, string> = {};
      if (values.phone.trim()) profile.phone = values.phone.trim();
      if (values.email.trim()) profile.email = values.email.trim();
      if (values.country.trim()) profile.country_code = values.country.trim();
      if (values.businessType.trim()) profile.legal_name = values.businessType.trim();
      if (values.address.trim()) profile.registration_number = values.address.trim();
      if (Object.keys(profile).length > 0) {
        try {
          await updateOrganization(organization.id, profile);
        } catch {
          // Profile enrichment is best-effort; the business already exists.
        }
      }
      selectOrganization(organization);
      router.push('/dashboard?onboarding=tour');
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fields = caught.fieldErrors ?? {};
        setServerFields(fields);
        setFormError(caught.message || 'Unable to create your business.');
        // Surface server field errors where the field lives.
        if (fields.name || fields.slug) setStep(0);
        else if (fields.currency || fields.timezone) setStep(1);
        else if (fields.email || fields.phone) setStep(2);
        setTouched(true);
      } else {
        setFormError(
          caught instanceof Error ? caught.message : 'Unable to create your business.',
        );
      }
    } finally {
      setPending(false);
    }
  }

  const basicsError = (field: 'name' | 'slug'): string | null =>
    touched ? (stepErrors[field] ?? null) : null;

  return (
    <div className="min-h-screen bg-[#FFFBF4] px-4 py-10">
      <div className="mx-auto w-full max-w-2xl rounded-3xl bg-white p-6 shadow-sm sm:p-10">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
          Set up your business
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Four quick steps to open your workspace.
        </p>

        <ol aria-label="Onboarding progress" className="mt-6 flex items-center gap-2">
          {STEPS.map((label, index) => {
            const done = index < step;
            const current = index === step;
            return (
              <li key={label} className="flex flex-1 items-center gap-2">
                <span
                  aria-current={current ? 'step' : undefined}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                    done || current
                      ? 'bg-orange-500 text-white'
                      : 'bg-orange-100 text-orange-700'
                  }`}
                >
                  {index + 1}
                </span>
                <span className="hidden text-xs font-medium text-gray-700 sm:inline">
                  {label}
                </span>
                {index < STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`h-1 flex-1 rounded-full ${done ? 'bg-orange-500' : 'bg-orange-100'}`}
                  />
                )}
              </li>
            );
          })}
        </ol>
        <p aria-live="polite" className="mt-2 text-sm font-medium text-gray-700">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>

        <form onSubmit={onSubmit} aria-label="Business onboarding" className="mt-6 space-y-5">
          {formError ? (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {formError}
            </p>
          ) : null}

          {step === 0 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="onboarding-name">Business name</Label>
                <Input
                  id="onboarding-name"
                  name="name"
                  required
                  maxLength={255}
                  autoComplete="organization"
                  value={values.name}
                  onChange={(event) => {
                    const next = event.target.value;
                    set('name', next);
                    if (!slugEdited) set('slug', slugify(next));
                  }}
                />
                {(basicsError('name') ?? fieldMessage(serverFields, 'name')) && (
                  <p role="alert" className="text-sm text-red-600">
                    {basicsError('name') ?? fieldMessage(serverFields, 'name')}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="onboarding-slug">Slug</Label>
                <Input
                  id="onboarding-slug"
                  name="slug"
                  required
                  minLength={2}
                  maxLength={50}
                  pattern="[a-z0-9-]+"
                  value={values.slug}
                  onChange={(event) => {
                    setSlugEdited(true);
                    set('slug', event.target.value);
                  }}
                />
                <p className="text-xs text-gray-500">
                  Lowercase letters, numbers, and dashes.
                </p>
                {(basicsError('slug') ?? fieldMessage(serverFields, 'slug')) && (
                  <p role="alert" className="text-sm text-red-600">
                    {basicsError('slug') ?? fieldMessage(serverFields, 'slug')}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="onboarding-business-type">Business type</Label>
                <select
                  id="onboarding-business-type"
                  name="businessType"
                  value={values.businessType}
                  onChange={(event) => set('businessType', event.target.value)}
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900"
                >
                  <option value="">Select a type (optional)</option>
                  {BUSINESS_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="onboarding-currency">Currency</Label>
                <select
                  id="onboarding-currency"
                  name="currency"
                  value={values.currency}
                  onChange={(event) => set('currency', event.target.value)}
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900"
                >
                  {CURRENCIES.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </select>
                {fieldMessage(serverFields, 'currency') && (
                  <p role="alert" className="text-sm text-red-600">
                    {fieldMessage(serverFields, 'currency')}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="onboarding-timezone">Timezone</Label>
                <select
                  id="onboarding-timezone"
                  name="timezone"
                  value={values.timezone}
                  onChange={(event) => set('timezone', event.target.value)}
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900"
                >
                  {TIMEZONES.map((timezone) => (
                    <option key={timezone} value={timezone}>
                      {timezone}
                    </option>
                  ))}
                </select>
                {fieldMessage(serverFields, 'timezone') && (
                  <p role="alert" className="text-sm text-red-600">
                    {fieldMessage(serverFields, 'timezone')}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="onboarding-country">Country</Label>
                <Input
                  id="onboarding-country"
                  name="country"
                  placeholder="Nigeria"
                  autoComplete="country-name"
                  value={values.country}
                  onChange={(event) => set('country', event.target.value)}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="onboarding-phone">Phone</Label>
                <Input
                  id="onboarding-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  value={values.phone}
                  onChange={(event) => set('phone', event.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="onboarding-email">Email</Label>
                <Input
                  id="onboarding-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={values.email}
                  onChange={(event) => set('email', event.target.value)}
                />
                {(touched && stepErrors.email
                  ? stepErrors.email
                  : fieldMessage(serverFields, 'email')) && (
                  <p role="alert" className="text-sm text-red-600">
                    {touched && stepErrors.email
                      ? stepErrors.email
                      : fieldMessage(serverFields, 'email')}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="onboarding-address">Address</Label>
                <Input
                  id="onboarding-address"
                  name="address"
                  autoComplete="street-address"
                  value={values.address}
                  onChange={(event) => set('address', event.target.value)}
                />
              </div>
              <p className="text-xs text-gray-500">All contact fields are optional.</p>
            </div>
          )}

          {step === 3 && (
            <dl
              aria-label="Review your business details"
              className="space-y-3 rounded-2xl bg-[#FFFBF4] p-5 text-sm"
            >
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Business name</dt>
                <dd className="font-medium text-gray-900">{values.name || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Slug</dt>
                <dd className="font-medium text-gray-900">{values.slug || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Business type</dt>
                <dd className="font-medium text-gray-900">{values.businessType || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Currency</dt>
                <dd className="font-medium text-gray-900">{values.currency}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Timezone</dt>
                <dd className="font-medium text-gray-900">{values.timezone}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Country</dt>
                <dd className="font-medium text-gray-900">{values.country || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Phone</dt>
                <dd className="font-medium text-gray-900">{values.phone || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Email</dt>
                <dd className="font-medium text-gray-900">{values.email || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Address</dt>
                <dd className="font-medium text-gray-900">{values.address || '—'}</dd>
              </div>
            </dl>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={goBack}
              disabled={step === 0 || pending}
            >
              Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button type="button" onClick={goNext}>
                Continue
              </Button>
            ) : (
              <Button type="submit" disabled={pending}>
                {pending ? 'Creating...' : 'Create business'}
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
