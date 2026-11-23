/**
 * Returns the redirect target from a `?next=` query value, or null.
 *
 * Only same-application absolute paths are allowed: the value must start
 * with a single slash so a crafted value cannot send the user to an
 * external origin after signing in.
 */
export function sanitizeNextPath(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  if (value.startsWith('/\\')) return null;
  return value;
}
