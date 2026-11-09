import type { PaginatedResponse } from '@/types';

/**
 * Laravel wraps paginator metadata in a `meta` object next to `data`
 * ({ data, links, meta: { current_page, last_page, per_page, total } }).
 * The UI consumes a flat shape, so every paginated service call maps the
 * wire format through this helper.
 */
export function toPaginated<T>(
  response: {
    data: T[];
    meta?: Partial<{
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    }>;
  },
): PaginatedResponse<T> {
  const meta = response.meta ?? {};
  return {
    data: response.data,
    current_page: meta.current_page ?? 1,
    last_page: meta.last_page ?? 1,
    per_page: meta.per_page ?? 25,
    total: meta.total ?? response.data.length,
  };
}
