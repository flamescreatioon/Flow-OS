import { createMemoryAdapter } from '@/lib/outbox/adapter';
import { createOutboxStore, LAST_SYNCED_AT } from '@/lib/outbox/store';
import type { NewOutboxEntry, OutboxEntry } from '@/lib/outbox/types';

function draft(overrides: Partial<NewOutboxEntry> = {}): NewOutboxEntry {
  return {
    operation_id: 'op-1',
    organization_id: 'org-1',
    user_id: 'user-1',
    kind: 'stock_movement',
    path: '/organizations/org-1/stock-movements',
    payload: { product_id: 'product-1' },
    created_at: '2026-12-07T10:00:00.000Z',
    ...overrides,
  };
}

function store() {
  const adapter = createMemoryAdapter();
  return { adapter, store: createOutboxStore({ adapter }) };
}

describe('outbox store', () => {
  it('enqueues an operation as pending and due immediately', async () => {
    const { store: outbox } = store();

    const entry = await outbox.enqueue(draft());

    expect(entry.status).toBe('pending');
    expect(entry.attempts).toBe(0);
    expect(entry.next_attempt_at).toBe(0);
    expect(entry.last_error).toBeNull();
    expect(await outbox.due('org-1', Date.now(), 10)).toHaveLength(1);
  });

  it('orders writes captured in the same millisecond by capture order', async () => {
    const { store: outbox } = store();

    // Same `created_at` for both: only the sequence can order them, and a
    // dependent pair (issue then void) must replay in the order it was made.
    await outbox.enqueue(draft({ operation_id: 'op-b', kind: 'invoice_issue' }));
    await outbox.enqueue(draft({ operation_id: 'op-a', kind: 'invoice_void' }));

    const entries = await outbox.list('org-1');

    expect(entries.map((entry) => entry.kind)).toEqual(['invoice_issue', 'invoice_void']);
    expect(entries.map((entry) => entry.sequence)).toEqual([1, 2]);
  });

  it('keeps organizations isolated', async () => {    const { store: outbox } = store();
    await outbox.enqueue(draft({ operation_id: 'op-1' }));
    await outbox.enqueue(draft({ operation_id: 'op-2', organization_id: 'org-2' }));

    const entries = await outbox.list('org-1');

    expect(entries.map((entry) => entry.operation_id)).toEqual(['op-1']);
    expect(await outbox.due('org-2', Date.now(), 10)).toHaveLength(1);
  });

  it('returns due operations oldest first and respects the batch limit', async () => {
    const { store: outbox } = store();
    await outbox.enqueue(draft({ operation_id: 'later', created_at: '2026-12-07T10:00:02.000Z' }));
    await outbox.enqueue(draft({ operation_id: 'earlier', created_at: '2026-12-07T10:00:01.000Z' }));
    await outbox.enqueue(draft({ operation_id: 'middle', created_at: '2026-12-07T10:00:01.500Z' }));

    const due = await outbox.due('org-1', Date.now(), 2);

    expect(due.map((entry) => entry.operation_id)).toEqual(['earlier', 'middle']);
  });

  it('hides operations whose retry moment has not arrived', async () => {
    const { store: outbox } = store();
    await outbox.enqueue(draft());
    await outbox.markRetryable(
      'op-1',
      {
        error: 'The server is busy.',
        errorCode: 'SERVICE_UNAVAILABLE',
        nextAttemptAt: 5_000,
      },
      '2026-12-07T10:00:00.000Z',
    );

    expect(await outbox.due('org-1', 4_999, 10)).toHaveLength(0);
    expect(await outbox.due('org-1', 5_000, 10)).toHaveLength(1);
  });

  it('counts attempts and records the applied result', async () => {
    const { store: outbox } = store();
    await outbox.enqueue(draft());

    const claimed = await outbox.markInFlight('op-1');
    expect(claimed?.status).toBe('inflight');
    expect(claimed?.attempts).toBe(1);

    const applied = await outbox.markApplied('op-1', { id: 'movement-1' }, '2026-12-07T10:00:05.000Z');

    expect(applied?.status).toBe('applied');
    expect(applied?.result).toEqual({ id: 'movement-1' });
    expect(applied?.applied_at).toBe('2026-12-07T10:00:05.000Z');
    expect(await outbox.due('org-1', Date.now(), 10)).toHaveLength(0);
    expect(await outbox.lastSyncedAt()).toBe('2026-12-07T10:00:05.000Z');
  });

  it('preserves field errors on a terminal rejection', async () => {
    const { store: outbox } = store();
    await outbox.enqueue(draft());

    await outbox.markTerminal(
      'op-1',
      {
        error: 'The quantity is invalid.',
        errorCode: 'VALIDATION_ERROR',
        fieldErrors: { quantity: ['Enter a decimal with at most 3 places.'] },
        nextAttemptAt: 0,
      },
      '2026-12-07T10:00:00.000Z',
    );

    const entry = await outbox.get('op-1');
    expect(entry?.status).toBe('terminal_rejection');
    expect(entry?.field_errors).toEqual({
      quantity: ['Enter a decimal with at most 3 places.'],
    });
    // A rejection is never retried automatically.
    expect(await outbox.due('org-1', Date.now(), 10)).toHaveLength(0);
  });

  it('resumes blocked operations only for the given organization', async () => {
    const { store: outbox } = store();
    await outbox.enqueue(draft({ operation_id: 'op-1' }));
    await outbox.enqueue(draft({ operation_id: 'op-2', organization_id: 'org-2' }));
    const blocked = {
      error: 'Your session ended.',
      errorCode: 'UNAUTHENTICATED',
      nextAttemptAt: 0,
    };
    await outbox.markBlocked('op-1', blocked, '2026-12-07T10:00:00.000Z');
    await outbox.markBlocked('op-2', blocked, '2026-12-07T10:00:00.000Z');

    expect(await outbox.resumeBlocked('org-1')).toBe(1);
    expect((await outbox.get('op-1'))?.status).toBe('pending');
    expect((await outbox.get('op-2'))?.status).toBe('blocked');
  });

  it('re-arms operations left inflight by a previous session', async () => {
    const { store: outbox } = store();
    await outbox.enqueue(draft());
    await outbox.markInFlight('op-1');

    expect(await outbox.recoverInflight()).toBe(1);

    const entry = await outbox.get('op-1');
    expect(entry?.status).toBe('pending');
    expect(await outbox.due('org-1', Date.now(), 10)).toHaveLength(1);
  });

  it('prunes only applied operations older than the retention window', async () => {
    const { store: outbox } = store();
    const appliedAt = '2026-12-07T10:00:00.000Z';
    await outbox.enqueue(draft({ operation_id: 'old' }));
    await outbox.enqueue(draft({ operation_id: 'new' }));
    await outbox.markApplied('old', {}, appliedAt);
    await outbox.markApplied('new', {}, '2026-12-07T12:00:00.000Z');

    const removed = await outbox.pruneApplied(Date.parse(appliedAt) + 2 * 60 * 60 * 1000);

    expect(removed).toBe(1);
    expect(await outbox.get('old')).toBeNull();
    expect(await outbox.get('new')).not.toBeNull();
  });

  it('clears the queue and its metadata', async () => {
    const { adapter, store: outbox } = store();
    await outbox.enqueue(draft());
    await outbox.markApplied('op-1', {}, '2026-12-07T10:00:00.000Z');

    await outbox.clear();

    expect(await outbox.list('org-1')).toHaveLength(0);
    expect(await adapter.readMeta(LAST_SYNCED_AT)).toBeNull();
  });

  it('notifies subscribers on every state change', async () => {
    const { store: outbox } = store();
    const listener = jest.fn();
    const unsubscribe = outbox.subscribe(listener);

    await outbox.enqueue(draft());
    await outbox.markApplied('op-1', {}, '2026-12-07T10:00:00.000Z');
    unsubscribe();
    await outbox.enqueue(draft({ operation_id: 'op-2' }));

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('returns a copy so callers cannot mutate stored state', async () => {
    const { store: outbox } = store();
    await outbox.enqueue(draft());

    const [entry] = await outbox.list('org-1');
    entry.status = 'applied';

    expect((await outbox.get('op-1'))?.status).toBe('pending');
  });
});

describe('outbox store adapter boundary', () => {
  it('reports which storage backs the queue', () => {
    const { store: outbox } = store();

    expect(outbox.adapterKind).toBe('memory');
  });

  it('keeps entries as plain data so they can round-trip through storage', async () => {
    const { store: outbox } = store();
    await outbox.enqueue(draft());

    const [entry] = (await outbox.list('org-1')) as OutboxEntry[];

    expect(JSON.parse(JSON.stringify(entry))).toEqual(entry);
  });
});
