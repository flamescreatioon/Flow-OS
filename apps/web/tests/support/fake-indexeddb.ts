/**
 * A deliberately small IndexedDB stand-in for tests.
 *
 * jsdom does not implement IndexedDB and the repository does not take a
 * polyfill dependency for it, so this fake covers exactly the surface
 * `apps/web/src/lib/outbox/adapter.ts` uses: open/upgrade, one object store
 * with a key path, get/getAll/put/delete/clear, and transaction completion
 * events. It is not a general IndexedDB implementation.
 */

interface StoredRecord {
  [key: string]: unknown;
}

export class FakeIDBRequest<T> {
  result: T | undefined;

  error: Error | null = null;

  onsuccess: (() => void) | null = null;

  onerror: (() => void) | null = null;

  settle(result: T): void {
    this.result = result;
    this.onsuccess?.();
  }
}

export class FakeIDBTransaction {
  error: Error | null = null;

  oncomplete: (() => void) | null = null;

  onerror: (() => void) | null = null;

  onabort: (() => void) | null = null;

  constructor(private readonly database: FakeDatabase) {}

  objectStore(name: string): FakeObjectStore {
    return this.database.objectStore(name);
  }
}

interface StoreDefinition {
  keyPath: string;
}

class FakeObjectStore {
  constructor(
    private readonly store: StoreDefinition & { records: Map<string, StoredRecord> },
  ) {}

  private request<T>(result: T): FakeIDBRequest<T> {
    const request = new FakeIDBRequest<T>();
    // The adapter subscribes to `onsuccess` before this microtask runs.
    queueMicrotask(() => request.settle(result));
    return request;
  }

  get(key: string): FakeIDBRequest<StoredRecord | undefined> {
    const record = this.store.records.get(key);
    return this.request(record ? { ...record } : undefined);
  }

  getAll(): FakeIDBRequest<StoredRecord[]> {
    return this.request(Array.from(this.store.records.values(), (record) => ({ ...record })));
  }

  put(value: StoredRecord): FakeIDBRequest<string> {
    this.store.records.set(String(value[this.store.keyPath]), { ...value });
    return this.request(String(value[this.store.keyPath]));
  }

  delete(key: string): FakeIDBRequest<undefined> {
    this.store.records.delete(key);
    return this.request(undefined);
  }

  clear(): FakeIDBRequest<undefined> {
    this.store.records.clear();
    return this.request(undefined);
  }

  createIndex(): void {
    // Indexes are declared by the adapter but never queried in these tests.
  }
}

class FakeDatabase {
  readonly stores = new Map<string, StoreDefinition & { records: Map<string, StoredRecord> }>();

  readonly objectStoreNames = {
    contains: (name: string): boolean => this.stores.has(name),
  };

  transaction(names: string | string[]): FakeIDBTransaction {
    const transaction = new FakeIDBTransaction(this);
    const requested = Array.isArray(names) ? names : [names];

    for (const name of requested) {
      if (!this.stores.has(name)) {
        throw new Error(`No object store named ${name}.`);
      }
    }

    queueMicrotask(() => transaction.oncomplete?.());
    return transaction;
  }

  objectStore(name: string): FakeObjectStore {
    const store = this.stores.get(name);
    if (!store) throw new Error(`No object store named ${name}.`);
    return new FakeObjectStore(store);
  }

  createObjectStore(name: string, options: { keyPath: string }): FakeObjectStore {
    const store = { keyPath: options.keyPath, records: new Map<string, StoredRecord>() };
    this.stores.set(name, store);
    return new FakeObjectStore(store);
  }
}

export interface FakeIndexedDb {
  factory: IDBFactory;
  /** Simulates the browser denying storage (quota, private mode, corruption). */
  failOpens(): void;
  reset(): void;
}

export function createFakeIndexedDb(): FakeIndexedDb {
  const databases = new Map<string, FakeDatabase>();
  let failOpen = false;

  const factory = {
    open(name: string, version?: number): IDBOpenDBRequest {
      const request = {
        result: undefined as unknown as FakeDatabase,
        error: null as Error | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onupgradeneeded: null as (() => void) | null,
      };

      queueMicrotask(() => {
        if (failOpen) {
          request.error = new Error('IndexedDB refused to open.');
          request.onerror?.();
          return;
        }

        const existing = databases.get(name);
        const database = existing ?? new FakeDatabase();
        const isNew = !existing;
        databases.set(name, database);
        request.result = database as unknown as FakeDatabase;

        if (isNew || version !== undefined) {
          request.onupgradeneeded?.();
        }
        request.onsuccess?.();
      });

      return request as unknown as IDBOpenDBRequest;
    },
    deleteDatabase(name: string): IDBOpenDBRequest {
      databases.delete(name);
      return {
        onsuccess: null,
        onerror: null,
      } as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return {
    factory,
    failOpens() {
      failOpen = true;
    },
    reset() {
      databases.clear();
      failOpen = false;
    },
  };
}
