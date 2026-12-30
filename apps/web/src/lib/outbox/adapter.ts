import type { OutboxEntry } from './types';

/**
 * Storage behind the outbox. Two implementations exist: IndexedDB for browsers
 * with a secure context, and an in-memory adapter used as a fallback (and by
 * tests). Keeping the boundary here means the queue logic is testable without
 * a browser database.
 */
export interface OutboxAdapter {
  readonly kind: 'indexeddb' | 'memory';
  all(): Promise<OutboxEntry[]>;
  put(entry: OutboxEntry): Promise<void>;
  remove(operationId: string): Promise<void>;
  clear(): Promise<void>;
  readMeta(key: string): Promise<string | null>;
  writeMeta(key: string, value: string): Promise<void>;
}

const DB_NAME = 'flowos-outbox';
const DB_VERSION = 1;
const OPERATIONS = 'operations';
const META = 'meta';

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

export function createMemoryAdapter(): OutboxAdapter {
  const entries = new Map<string, OutboxEntry>();
  const meta = new Map<string, string>();

  return {
    kind: 'memory',
    async all() {
      return Array.from(entries.values(), (entry) => ({ ...entry }));
    },
    async put(entry) {
      entries.set(entry.operation_id, { ...entry });
    },
    async remove(operationId) {
      entries.delete(operationId);
    },
    async clear() {
      entries.clear();
      meta.clear();
    },
    async readMeta(key) {
      return meta.get(key) ?? null;
    },
    async writeMeta(key, value) {
      meta.set(key, value);
    },
  };
}

interface OpenDatabaseOptions {
  indexedDB?: IDBFactory;
}

/**
 * IndexedDB holds the queue so a captured write survives a reload, a closed
 * tab, or a crash. Only the outbox is stored: reads stay server-authoritative,
 * so this is a write queue, not a local database of record.
 */
export function createIndexedDbAdapter(
  options: OpenDatabaseOptions = {},
): OutboxAdapter {
  const factory =
    options.indexedDB ??
    (typeof globalThis !== 'undefined' ? globalThis.indexedDB : undefined);

  if (!factory) {
    throw new Error('IndexedDB is not available in this environment.');
  }

  const indexedDbFactory = factory;
  let opening: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    if (!opening) {
      opening = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDbFactory.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(OPERATIONS)) {
            const store = database.createObjectStore(OPERATIONS, {
              keyPath: 'operation_id',
            });
            store.createIndex('organization_id', 'organization_id');
            store.createIndex('status', 'status');
          }
          if (!database.objectStoreNames.contains(META)) {
            database.createObjectStore(META, { keyPath: 'key' });
          }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () =>
          reject(request.error ?? new Error('Unable to open the offline queue.'));
      });
    }
    return opening;
  }

  return {
    kind: 'indexeddb',
    async all() {
      const database = await open();
      const transaction = database.transaction(OPERATIONS, 'readonly');
      const store = transaction.objectStore(OPERATIONS);
      const entries = await requestResult(store.getAll() as IDBRequest<OutboxEntry[]>);
      return entries;
    },
    async put(entry) {
      const database = await open();
      const transaction = database.transaction(OPERATIONS, 'readwrite');
      transaction.objectStore(OPERATIONS).put(entry);
      await transactionDone(transaction);
    },
    async remove(operationId) {
      const database = await open();
      const transaction = database.transaction(OPERATIONS, 'readwrite');
      transaction.objectStore(OPERATIONS).delete(operationId);
      await transactionDone(transaction);
    },
    async clear() {
      const database = await open();
      const transaction = database.transaction([OPERATIONS, META], 'readwrite');
      transaction.objectStore(OPERATIONS).clear();
      transaction.objectStore(META).clear();
      await transactionDone(transaction);
    },
    async readMeta(key) {
      const database = await open();
      const transaction = database.transaction(META, 'readonly');
      const record = await requestResult(
        transaction.objectStore(META).get(key) as IDBRequest<
          { key: string; value: string } | undefined
        >,
      );
      return record?.value ?? null;
    },
    async writeMeta(key, value) {
      const database = await open();
      const transaction = database.transaction(META, 'readwrite');
      transaction.objectStore(META).put({ key, value });
      await transactionDone(transaction);
    },
  };
}

/**
 * Prefers IndexedDB and degrades to an in-memory queue where it is
 * unavailable (insecure context, private-mode restrictions, test environments).
 * A memory queue still protects against a lost response within the session; it
 * cannot survive a reload, which the sync indicator reports.
 */
export function createDefaultAdapter(): OutboxAdapter {
  try {
    if (typeof indexedDB !== 'undefined') {
      return createIndexedDbAdapter();
    }
  } catch {
    // Fall through to the in-memory queue.
  }
  return createMemoryAdapter();
}
