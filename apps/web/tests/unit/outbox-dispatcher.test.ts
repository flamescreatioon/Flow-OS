import { ApiError } from '@/lib/api';
import { createMemoryAdapter } from '@/lib/outbox/adapter';
import { classifyFailure, createDispatcher } from '@/lib/outbox/dispatcher';
import { createOutboxStore } from '@/lib/outbox/store';
import type { NewOutboxEntry, OutboxEntry } from '@/lib/outbox/types';

const CREATED_AT = '2026-12-07T10:00:00.000Z';

function draft(overrides: Partial<NewOutboxEntry> = {}): NewOutboxEntry {
  return {
    operation_id: 'op-1',
    organization_id: 'org-1',
    user_id: 'user-1',
    kind: 'stock_movement',
    path: '/organizations/org-1/stock-movements',
    payload: { product_id: 'product-1' },
    created_at: CREATED_AT,
    ...overrides,
  };
}

function harness(options: {
  now?: () => number;
  isOnline?: () => boolean;
  random?: () => number;
} = {}) {
  const store = createOutboxStore({ adapter: createMemoryAdapter() });
  const send = jest.fn<Promise<unknown>, [OutboxEntry]>();
  const now = options.now ?? (() => Date.parse(CREATED_AT));
  const dispatcher = createDispatcher({
    store,
    send,
    now,
    isOnline: options.isOnline ?? (() => true),
    random: options.random ?? (() => 0),
  });
  return { store, send, dispatcher };
}

describe('classifyFailure', () => {
  it.each([
    [401, 'UNAUTHENTICATED', 'authentication'],
    [403, 'FORBIDDEN', 'authorization'],
    [409, 'IDEMPOTENCY_CONFLICT', 'conflict'],
    [422, 'VALIDATION_ERROR', 'validation'],
    [429, 'RATE_LIMITED', 'retryable'],
    [500, 'UNKNOWN', 'retryable'],
    [503, 'UNKNOWN', 'retryable'],
    [400, 'BAD_REQUEST', 'terminal'],
  ])('maps HTTP %i to %s behaviour', (status, code, expected) => {
    const failure = classifyFailure(new ApiError(status, code, 'message'));

    expect(failure.kind).toBe(expected);
  });

  it('treats a transport failure as retryable', () => {
    const failure = classifyFailure(new TypeError('Failed to fetch'));

    expect(failure.kind).toBe('retryable');
    expect(failure.code).toBe('NETWORK_ERROR');
  });

  it('carries field errors from a validation failure', () => {
    const failure = classifyFailure(
      new ApiError(422, 'VALIDATION_ERROR', 'Invalid.', {
        quantity: ['Enter a decimal with at most 3 places.'],
      }),
    );

    expect(failure.fieldErrors).toEqual({
      quantity: ['Enter a decimal with at most 3 places.'],
    });
  });
});

describe('outbox dispatcher', () => {
  it('sends a queued operation once and records the result', async () => {
    const { store, send, dispatcher } = harness();
    send.mockResolvedValue({ id: 'movement-1' });
    await store.enqueue(draft());

    const summary = await dispatcher.flush('org-1');

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].operation_id).toBe('op-1');
    expect(summary).toMatchObject({ attempted: 1, applied: 1, outstanding: 0, terminal: 0 });
    expect((await store.get('op-1'))?.result).toEqual({ id: 'movement-1' });
  });

  it('sends only the active organization', async () => {
    const { store, send, dispatcher } = harness();
    send.mockResolvedValue({});
    await store.enqueue(draft({ operation_id: 'op-1' }));
    await store.enqueue(draft({ operation_id: 'op-2', organization_id: 'org-2' }));

    await dispatcher.flush('org-1');

    expect(send).toHaveBeenCalledTimes(1);
    expect((await store.get('op-2'))?.status).toBe('pending');
  });

  it('sends nothing while offline and reports the outstanding count', async () => {
    const { store, send, dispatcher } = harness({ isOnline: () => false });
    await store.enqueue(draft());

    const summary = await dispatcher.flush('org-1');

    expect(send).not.toHaveBeenCalled();
    expect(summary.offline).toBe(true);
    expect(summary.outstanding).toBe(1);
  });

  it('keeps a transport failure queued with a backoff for the next attempt', async () => {
    let clock = Date.parse(CREATED_AT);
    const { store, send, dispatcher } = harness({ now: () => clock });
    send.mockRejectedValue(new TypeError('Failed to fetch'));
    await store.enqueue(draft());

    await dispatcher.flush('org-1');

    const entry = await store.get('op-1');
    expect(entry?.status).toBe('retryable_failure');
    expect(entry?.attempts).toBe(1);
    expect(entry?.last_error).toContain('Could not reach the server');
    // First retry waits at least one second (base 2s, full-jitter floor 50%).
    expect(entry?.next_attempt_at).toBeGreaterThanOrEqual(clock + 1_000);

    // And it is not due again until then.
    expect(await store.due('org-1', clock, 10)).toHaveLength(0);
  });

  it('backs off further on repeated failures', async () => {
    let clock = Date.parse(CREATED_AT);
    const { store, send, dispatcher } = harness({ now: () => clock });
    send.mockRejectedValue(new TypeError('Failed to fetch'));
    await store.enqueue(draft());

    await dispatcher.flush('org-1');
    const firstDelay = ((await store.get('op-1'))?.next_attempt_at ?? 0) - clock;

    clock = (await store.get('op-1'))?.next_attempt_at ?? clock;
    await dispatcher.flush('org-1');
    const secondDelay = ((await store.get('op-1'))?.next_attempt_at ?? 0) - clock;

    expect(secondDelay).toBeGreaterThan(firstDelay);
  });

  it('stops the queue and preserves work when the session expired', async () => {
    const { store, send, dispatcher } = harness();
    send.mockRejectedValue(new ApiError(401, 'UNAUTHENTICATED', 'Unauthenticated.'));
    await store.enqueue(draft({ operation_id: 'op-1' }));
    await store.enqueue(draft({ operation_id: 'op-2' }));

    const summary = await dispatcher.flush('org-1');

    expect(summary.blocked).toBe(true);
    // The second operation is untouched: the session problem is not its fault.
    expect(send).toHaveBeenCalledTimes(1);
    expect((await store.get('op-1'))?.status).toBe('blocked');
    expect((await store.get('op-2'))?.status).toBe('pending');
  });

  it('never sends anything while an operation is blocked', async () => {
    const { store, send, dispatcher } = harness();
    send.mockResolvedValue({});
    await store.enqueue(draft({ operation_id: 'op-1' }));
    await store.markBlocked(
      'op-1',
      { error: 'Your session ended.', errorCode: 'UNAUTHENTICATED', nextAttemptAt: 0 },
      CREATED_AT,
    );
    await store.enqueue(draft({ operation_id: 'op-2' }));

    const summary = await dispatcher.flush('org-1');

    expect(send).not.toHaveBeenCalled();
    expect(summary.blocked).toBe(true);
  });

  it('resumes blocked work after the cause is fixed', async () => {
    const { store, send, dispatcher } = harness();
    send.mockResolvedValue({ id: 'movement-1' });
    await store.enqueue(draft());
    await store.markBlocked(
      'op-1',
      { error: 'Your session ended.', errorCode: 'UNAUTHENTICATED', nextAttemptAt: 0 },
      CREATED_AT,
    );

    expect(await dispatcher.resume('org-1')).toBe(1);
    await dispatcher.flush('org-1');

    expect((await store.get('op-1'))?.status).toBe('applied');
  });

  it('rejects a validation failure without retrying it', async () => {
    const { store, send, dispatcher } = harness();
    send.mockRejectedValue(
      new ApiError(422, 'VALIDATION_ERROR', 'Invalid quantity.', {
        quantity: ['A movement quantity must not be zero.'],
      }),
    );
    await store.enqueue(draft());

    const summary = await dispatcher.flush('org-1');

    const entry = await store.get('op-1');
    expect(summary.terminal).toBe(1);
    expect(entry?.status).toBe('terminal_rejection');
    expect(entry?.field_errors).toEqual({ quantity: ['A movement quantity must not be zero.'] });
    expect(await store.due('org-1', Date.now() + 3_600_000, 10)).toHaveLength(0);
  });

  it('keeps draining later operations when one is rejected', async () => {
    const { store, send, dispatcher } = harness();
    send
      .mockRejectedValueOnce(new ApiError(422, 'VALIDATION_ERROR', 'Invalid.'))
      .mockResolvedValueOnce({ id: 'movement-2' });
    await store.enqueue(draft({ operation_id: 'op-1' }));
    await store.enqueue(draft({ operation_id: 'op-2' }));

    const summary = await dispatcher.flush('org-1');

    expect(summary).toMatchObject({ attempted: 2, applied: 1, terminal: 1 });
    expect((await store.get('op-2'))?.status).toBe('applied');
  });

  it('preserves submission order', async () => {
    const { store, send, dispatcher } = harness();
    send.mockResolvedValue({});
    await store.enqueue(draft({ operation_id: 'third', created_at: '2026-12-07T10:00:03.000Z' }));
    await store.enqueue(draft({ operation_id: 'first', created_at: '2026-12-07T10:00:01.000Z' }));
    await store.enqueue(draft({ operation_id: 'second', created_at: '2026-12-07T10:00:02.000Z' }));

    await dispatcher.flush('org-1');

    expect(send.mock.calls.map(([entry]) => entry.operation_id)).toEqual([
      'first',
      'second',
      'third',
    ]);
  });

  it('bounds each drain to one batch', async () => {
    const { store, send, dispatcher } = harness();
    send.mockResolvedValue({});
    for (let index = 0; index < 12; index += 1) {
      await store.enqueue(
        draft({ operation_id: `op-${index}`, created_at: `2026-12-07T10:00:${index}.000Z` }),
      );
    }

    const summary = await dispatcher.flush('org-1');

    expect(summary.attempted).toBe(10);
    expect(summary.outstanding).toBe(2);
  });

  it('shares one drain between concurrent callers', async () => {
    const { store, send, dispatcher } = harness();
    let release: (value: unknown) => void = () => undefined;
    const gate = new Promise<unknown>((resolve) => {
      release = resolve;
    });
    send.mockReturnValue(gate);
    await store.enqueue(draft());

    const first = dispatcher.flush('org-1');
    const second = dispatcher.flush('org-1');
    release({ id: 'movement-1' });
    await Promise.all([first, second]);

    expect(send).toHaveBeenCalledTimes(1);
  });
});
