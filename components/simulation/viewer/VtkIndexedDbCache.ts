'use client';

import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';

const DATABASE_NAME = 'pfm-vtk-content-cache';
const DATABASE_VERSION = 1;
const CONTENT_STORE_NAME = 'contents';
const METADATA_STORE_NAME = 'metadata';
const STATS_METADATA_KEY = 'stats';
const GIBIBYTE = 1024 * 1024 * 1024;

export const VTK_INDEXED_DB_BASE_BUDGET_BYTES = 4 * GIBIBYTE;
export const VTK_INDEXED_DB_QUOTA_RATIO = 0.9;

interface StoredVtkContent {
  key: string;
  data: ResultFieldTimestepContentResponse;
  sizeBytes: number;
  storedAt: number;
}

interface StoredCacheStats {
  key: typeof STATS_METADATA_KEY;
  byteSize: number;
  entryCount: number;
}

export interface VtkIndexedDbCacheStats {
  available: boolean;
  ready: boolean;
  byteSize: number;
  maxByteSize: number;
  entryCount: number;
  capacityReached: boolean;
}

function isQuotaExceededError(error: unknown): boolean {
  return error instanceof DOMException && (
    error.name === 'QuotaExceededError'
    || error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
  );
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionToPromise(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(
      transaction.error ?? new Error('IndexedDB transaction was aborted.'),
    );
    transaction.onerror = () => reject(
      transaction.error ?? new Error('IndexedDB transaction failed.'),
    );
  });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(CONTENT_STORE_NAME)) {
        database.createObjectStore(CONTENT_STORE_NAME, { keyPath: 'key' });
      }
      if (!database.objectStoreNames.contains(METADATA_STORE_NAME)) {
        database.createObjectStore(METADATA_STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(
      request.error ?? new Error('VTK IndexedDB cache could not be opened.'),
    );
    request.onblocked = () => reject(new Error('VTK IndexedDB cache upgrade is blocked.'));
  });
}

async function requestPersistentOriginStorage(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Persistence is a best-effort browser capability. IndexedDB remains usable
    // even when the browser does not grant protection from origin eviction.
  }
}

async function estimateCacheBudget(currentCacheBytes: number): Promise<number> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    const quota = estimate?.quota;
    if (typeof quota !== 'number' || !Number.isFinite(quota) || quota <= 0) {
      return VTK_INDEXED_DB_BASE_BUDGET_BYTES;
    }

    // Keep the complete origin below 90% of the browser-estimated quota. Existing
    // non-VTK origin data is deducted so the cache does not crowd out app storage.
    const usage = typeof estimate.usage === 'number' && Number.isFinite(estimate.usage)
      ? Math.max(0, estimate.usage)
      : 0;
    const nonVtkUsage = Math.max(0, usage - currentCacheBytes);
    const availableForVtk = Math.max(
      0,
      Math.floor(quota * VTK_INDEXED_DB_QUOTA_RATIO) - nonVtkUsage,
    );

    // Four GiB is the normal floor. A browser that grants less than that must be
    // respected; a browser that grants more automatically expands the cache to its
    // 90% origin-usage target.
    return availableForVtk >= VTK_INDEXED_DB_BASE_BUDGET_BYTES
      ? Math.max(VTK_INDEXED_DB_BASE_BUDGET_BYTES, availableForVtk)
      : availableForVtk;
  } catch {
    return VTK_INDEXED_DB_BASE_BUDGET_BYTES;
  }
}

async function readStoreStats(database: IDBDatabase): Promise<{
  byteSize: number;
  entryCount: number;
}> {
  const transaction = database.transaction(METADATA_STORE_NAME, 'readonly');
  const record = await requestToPromise(
    transaction.objectStore(METADATA_STORE_NAME).get(STATS_METADATA_KEY),
  ) as StoredCacheStats | undefined;
  return {
    byteSize: Math.max(0, Math.trunc(record?.byteSize ?? 0)),
    entryCount: Math.max(0, Math.trunc(record?.entryCount ?? 0)),
  };
}

/**
 * Persistent, non-evicting VTK content cache.
 *
 * Entries are intentionally pinned once written. Capacity pressure prevents new
 * writes instead of deleting timesteps the user has already downloaded.
 */
export class VtkIndexedDbCache {
  private database: IDBDatabase | null = null;

  private initializePromise: Promise<void> | null = null;

  private writeChain: Promise<void> = Promise.resolve();

  private readonly listeners = new Set<() => void>();

  private stats: VtkIndexedDbCacheStats = {
    available: typeof indexedDB !== 'undefined',
    ready: false,
    byteSize: 0,
    maxByteSize: VTK_INDEXED_DB_BASE_BUDGET_BYTES,
    entryCount: 0,
    capacityReached: false,
  };

  constructor() {
    if (this.stats.available) void this.initialize();
  }

  getStats = (): VtkIndexedDbCacheStats => this.stats;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  async get(key: string): Promise<ResultFieldTimestepContentResponse | null> {
    const database = await this.getDatabase();
    if (!database) return null;

    try {
      const transaction = database.transaction(CONTENT_STORE_NAME, 'readonly');
      const record = await requestToPromise(
        transaction.objectStore(CONTENT_STORE_NAME).get(key),
      ) as StoredVtkContent | undefined;
      return record?.data ?? null;
    } catch {
      return null;
    }
  }

  async has(key: string): Promise<boolean> {
    const database = await this.getDatabase();
    if (!database) return false;

    try {
      const transaction = database.transaction(CONTENT_STORE_NAME, 'readonly');
      const result = await requestToPromise(
        transaction.objectStore(CONTENT_STORE_NAME).getKey(key),
      );
      return result !== undefined;
    } catch {
      return false;
    }
  }

  put(
    key: string,
    data: ResultFieldTimestepContentResponse,
    sizeBytes: number,
  ): Promise<boolean> {
    let didStore = false;
    const write = async () => {
      didStore = await this.putSerialized(key, data, sizeBytes);
    };
    const operation = this.writeChain.then(write, write);
    this.writeChain = operation.then(() => undefined, () => undefined);
    return operation.then(() => didStore);
  }

  delete(key: string): Promise<void> {
    const operation = this.writeChain.then(async () => {
      const database = await this.getDatabase();
      if (!database) return;

      const transaction = database.transaction(
        [CONTENT_STORE_NAME, METADATA_STORE_NAME],
        'readwrite',
      );
      const store = transaction.objectStore(CONTENT_STORE_NAME);
      const metadataStore = transaction.objectStore(METADATA_STORE_NAME);
      const [existing, storedStats] = await Promise.all([
        requestToPromise(store.get(key)) as Promise<StoredVtkContent | undefined>,
        requestToPromise(metadataStore.get(STATS_METADATA_KEY)) as Promise<StoredCacheStats | undefined>,
      ]);
      if (!existing) return;

      const currentByteSize = Math.max(0, Math.trunc(
        storedStats?.byteSize ?? this.stats.byteSize,
      ));
      const currentEntryCount = Math.max(0, Math.trunc(
        storedStats?.entryCount ?? this.stats.entryCount,
      ));
      store.delete(key);
      const nextByteSize = Math.max(0, currentByteSize - existing.sizeBytes);
      const nextEntryCount = Math.max(0, currentEntryCount - 1);
      metadataStore.put({
        key: STATS_METADATA_KEY,
        byteSize: nextByteSize,
        entryCount: nextEntryCount,
      } satisfies StoredCacheStats);
      await transactionToPromise(transaction);
      this.updateStats({
        byteSize: nextByteSize,
        entryCount: nextEntryCount,
        capacityReached: false,
      });
    });
    this.writeChain = operation.then(() => undefined, () => undefined);
    return operation.catch(() => undefined);
  }

  private async initialize(): Promise<void> {
    if (this.initializePromise) return this.initializePromise;

    this.initializePromise = (async () => {
      try {
        await requestPersistentOriginStorage();
        this.database = await openDatabase();
        const stored = await readStoreStats(this.database);
        const maxByteSize = await estimateCacheBudget(stored.byteSize);
        this.updateStats({
          available: true,
          ready: true,
          byteSize: stored.byteSize,
          maxByteSize,
          entryCount: stored.entryCount,
          capacityReached: stored.byteSize >= maxByteSize,
        });
      } catch {
        this.database?.close();
        this.database = null;
        this.updateStats({
          available: false,
          ready: true,
          maxByteSize: 0,
          capacityReached: true,
        });
      }
    })();

    return this.initializePromise;
  }

  private async getDatabase(): Promise<IDBDatabase | null> {
    if (!this.stats.available) return null;
    await this.initialize();
    return this.database;
  }

  private async putSerialized(
    key: string,
    data: ResultFieldTimestepContentResponse,
    sizeBytes: number,
  ): Promise<boolean> {
    const database = await this.getDatabase();
    if (!database) return false;

    const normalizedSize = Math.max(0, Math.trunc(sizeBytes));
    try {
      const transaction = database.transaction(
        [CONTENT_STORE_NAME, METADATA_STORE_NAME],
        'readwrite',
      );
      const store = transaction.objectStore(CONTENT_STORE_NAME);
      const metadataStore = transaction.objectStore(METADATA_STORE_NAME);
      const [existing, storedStats] = await Promise.all([
        requestToPromise(store.get(key)) as Promise<StoredVtkContent | undefined>,
        requestToPromise(metadataStore.get(STATS_METADATA_KEY)) as Promise<StoredCacheStats | undefined>,
      ]);
      if (existing) return true;

      const currentByteSize = Math.max(0, Math.trunc(
        storedStats?.byteSize ?? this.stats.byteSize,
      ));
      const currentEntryCount = Math.max(0, Math.trunc(
        storedStats?.entryCount ?? this.stats.entryCount,
      ));
      if (currentByteSize + normalizedSize > this.stats.maxByteSize) {
        transaction.abort();
        this.updateStats({ capacityReached: true });
        return false;
      }

      store.put({
        key,
        data,
        sizeBytes: normalizedSize,
        storedAt: Date.now(),
      } satisfies StoredVtkContent);
      const nextByteSize = currentByteSize + normalizedSize;
      const nextEntryCount = currentEntryCount + 1;
      metadataStore.put({
        key: STATS_METADATA_KEY,
        byteSize: nextByteSize,
        entryCount: nextEntryCount,
      } satisfies StoredCacheStats);
      await transactionToPromise(transaction);
      this.updateStats({
        byteSize: nextByteSize,
        entryCount: nextEntryCount,
        capacityReached: false,
      });
      return true;
    } catch (error) {
      if (isQuotaExceededError(error)) {
        const maxByteSize = await estimateCacheBudget(this.stats.byteSize);
        this.updateStats({ maxByteSize, capacityReached: true });
      }
      return false;
    }
  }

  private updateStats(update: Partial<VtkIndexedDbCacheStats>) {
    this.stats = { ...this.stats, ...update };
    this.listeners.forEach(listener => listener());
  }
}
