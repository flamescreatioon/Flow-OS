export const SLUG_PATTERN = /^[a-z0-9-]+$/;

export const BUSINESS_TYPES = [
  'retail',
  'restaurant',
  'pharmacy',
  'supermarket',
  'wholesale',
  'services',
  'other',
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const CURRENCIES = ['NGN', 'USD', 'EUR', 'GBP', 'GHS', 'KES', 'ZAR'] as const;

export const TIMEZONES = [
  'Africa/Lagos',
  'Africa/Accra',
  'Africa/Nairobi',
  'Africa/Johannesburg',
  'Europe/London',
  'America/New_York',
  'UTC',
] as const;

export interface OnboardingValues {
  name: string;
  slug: string;
  businessType: string;
  currency: string;
  timezone: string;
  country: string;
  phone: string;
  email: string;
  address: string;
}

export const EMPTY_VALUES: OnboardingValues = {
  name: '',
  slug: '',
  businessType: '',
  currency: 'NGN',
  timezone: 'Africa/Lagos',
  country: '',
  phone: '',
  email: '',
  address: '',
};

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function validateBasics(values: OnboardingValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!values.name.trim()) errors.name = 'Business name is required.';
  if (!values.slug.trim()) {
    errors.slug = 'Slug is required.';
  } else if (
    values.slug.length < 2 ||
    values.slug.length > 50 ||
    !SLUG_PATTERN.test(values.slug)
  ) {
    errors.slug =
      'Slug must be 2-50 characters: lowercase letters, numbers, and dashes.';
  }
  return errors;
}

export function validateContact(values: OnboardingValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (values.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  return errors;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
