import type { LandingContent, PublicStatus } from '@/types';

/**
 * Server-side reads for the marketing page. The API is the source of truth for
 * both the maintenance switch and the editable copy, but the page must still
 * render when the API is unreachable, so every failure degrades to null and the
 * caller falls back to the shipped defaults.
 */
const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';

async function getData<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) return null;

    const body = (await response.json()) as { data?: T };
    return body.data ?? null;
  } catch {
    return null;
  }
}

export function fetchPublicStatus(): Promise<PublicStatus | null> {
  return getData<PublicStatus>('/status');
}

export function fetchLandingContent(): Promise<LandingContent | null> {
  return getData<LandingContent>('/landing');
}
