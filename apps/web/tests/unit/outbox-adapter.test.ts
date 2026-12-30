import { createIndexedDbAdapter } from '@/lib/outbox/adapter';
import { createOutboxStore } from '@/lib/outbox/store';
import type { NewOutboxEntry, OutboxEntry } from '@/lib/outbox/types';
import { createFakeIndexedDb } from '../support/fake-indexeddb';

function draft(overrides: Partial<NewOutboxEntry> = {}): NewOutboxEntry {
  return {
    operation_id: 'op-1',
    organization_id: 'org-1',
    user_id: 'user-1',
    kind: 'stock_movement',
    path: '/organizations/org-1/stock-movements',
    payload: { product_id: 'product-1', quantity: '2' },
    created_at: '2026-12-07T10:00:00.000Z',
    ...overrides,
  };
}

function adapter() {
  const fake = createFakeIndexedDb();
  return {
    fake,
    adapter: createIndexedDbAdapter({ indexedDB: fake.factory }),
  };
}

describe('IndexedDB outbox adapter', () => {
  it('reports its storage kind', () => {
    expect(adapter().adapter.kind).toBe('indexeddb');
  });

  it('persists an entry and reads it back', async () => {
    const { adapter: idb } = adapter();
    const entry = await createOutboxStore({ adapter: idb }).enqueue(draft());

    const stored = await idb.all();

    expect(stored).toHaveLength(1);
    expect(stored[0]).toEqual(entry);
  });

  it('overwrites an existing entry with the same operation ID', async () => {
    const { adapter: idb } = adapter();
    const store = createOutboxStore({ adapter: idb });
    await store.enqueue(draft());
    await store.markApplied('op-1', { id: 'movement-1' }, '2026-12-07T10:00:05.000Z');

    const stored = await idb.all();

    expect(stored).toHaveLength(1);
    expect(stored[0].status).toBe('applied');
  });

  it('removes a single entry', async () => {
    const { adapter: idb } = adapter();
    const store = createOutboxStore({ adapter: idb });
    await store.enqueue(draft({ operation_id: 'op-1' }));
    await store.enqueue(draft({ operation_id: 'op-2' }));

    await idb.remove('op-1');

    expect((await idb.all()).map((entry) => entry.operation_id)).toEqual(['op-2']);
  });

  it('clears entries and metadata together', async () => {
    const { adapter: idb } = adapter();
    const store = createOutboxStore({ adapter: idb });
    await store.enqueue(draft());
    await idb.writeMeta('last_synced_at', '2026-12-07T10:00:00.000Z');

    await idb.clear();

    expect(await idb.all()).toHaveLength(0);
    expect(await idb.readMeta('last_synced_at')).toBeNull();
  });

  it('round-trips metadata', async () => {
    const { adapter: idb } = adapter();

    await idb.writeMeta('last_synced_at', '2026-12-07T10:00:00.000Z');

    expect(await idb.readMeta('last_synced_at')).toBe('2026-12-07T10:00:00.000Z');
    expect(await idb.readMeta('missing')).toBeNull();
  });

  it('keeps a queued operation across a new adapter instance', async () => {
    // Two adapters over the same fake factory stand in for two page loads.
    const fake = createFakeIndexedDb();
    const first = createIndexedDbAdapter({ indexedDB: fake.factory });
    await createOutboxStore({ adapter: first }).enqueue(draft({ operation_id: 'op-1' }));

    const second = createIndexedDbAdapter({ indexedDB: fake.factory });
    const entries: OutboxEntry[] = await second.all();

    expect(entries.map((entry) => entry.operation_id)).toEqual(['op-1']);
    expect(entries[0].payload).toEqual({ product_id: 'product-1', quantity: '2' });
  });

  it('rejects when the browser refuses to open the database', async () => {
    const { fake, adapter: idb } = adapter();
    fake.failOpens();

    await expect(idb.all()).rejects.toThrow('IndexedDB refused to open.');
  });

  it('throws when no IndexedDB factory is available', () => {
    expect(() => createIndexedDbAdapter({ indexedDB: undefined as unknown as IDBFactory })).toThrow(
      'IndexedDB is not available',
    );
  });
});
