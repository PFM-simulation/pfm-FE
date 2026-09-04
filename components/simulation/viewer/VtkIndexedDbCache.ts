'use client';

import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import {
  DEFAULT_VTK_CACHE_COMPRESSION_MODE,
  DEFAULT_VTK_INDEXED_DB_CACHE_SIZE_GIB,
  getVtkCacheCompressionMinimumBytes,
  getVtkIndexedDbCacheByteBudget,
  type VtkCacheCompressionMode,
} from './vtkCachePreferences';

const DATABASE_NAME = 'pfm-vtk-content-cache';
const DATABASE_VERSION = 2;
const CONTENT_STORE_NAME = 'contents';
const METADATA_STORE_NAME = 'metadata';
const STATS_METADATA_KEY = 'stats';
const LAST_ACCESSED_INDEX_NAME = 'lastAccessedAt';
export const VTK_INDEXED_DB_DEFAULT_BUDGET_BYTES = getVtkIndexedDbCacheByteBudget(
  DEFAULT_VTK_INDEXED_DB_CACHE_SIZE_GIB,
);
export const VTK_INDEXED_DB_QUOTA_RATIO = 0.9;

interface StoredVtkContent {
  key: string;
  data?: ResultFieldTimestepContentResponse;
  compressedData?: ArrayBuffer;
  storageEncoding?: 'identity' | 'gzip-json';
  sizeBytes: number;
  storedAt: number;
  lastAccessedAt: number;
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

function canUseGzipStreams(): boolean {
  return typeof CompressionStream !== 'undefined'
    && typeof DecompressionStream !== 'undefined';
}

async function compressContentForStorage(
  data: ResultFieldTimestepContentResponse,
  rawSizeBytes: number,
  compressionMode: VtkCacheCompressionMode,
): Promise<Pick<StoredVtkContent, 'data' | 'compressedData' | 'storageEncoding' | 'sizeBytes'>> {
  if (
    !canUseGzipStreams()
    || rawSizeBytes < getVtkCacheCompressionMinimumBytes(compressionMode)
  ) {
    return { data, storageEncoding: 'identity', sizeBytes: rawSizeBytes };
  }

  try {
    const serializedBytes = new TextEncoder().encode(JSON.stringify(data));
    const compressedStream = new Blob([serializedBytes])
      .stream()
      .pipeThrough(new CompressionStream('gzip'));
    const compressedData = await new Response(compressedStream).arrayBuffer();
    if (compressedData.byteLength >= rawSizeBytes) {
      return { data, storageEncoding: 'identity', sizeBytes: rawSizeBytes };
    }

    return {
      compressedData,
      storageEncoding: 'gzip-json',
      sizeBytes: compressedData.byteLength,
    };
  } catch {
    return { data, storageEncoding: 'identity', sizeBytes: rawSizeBytes };
  }
}

async function restoreStoredContent(
  record: StoredVtkContent,
): Promise<ResultFieldTimestepContentResponse | null> {
  if (record.storageEncoding !== 'gzip-json') return record.data ?? null;
  if (!record.compressedData || !canUseGzipStreams()) return null;

  try {
    const decompressedStream = new Blob([record.compressedData])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    const serialized = await new Response(decompressedStream).text();
    return JSON.parse(serialized) as ResultFieldTimestepContentResponse;
  } catch {
    return null;
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      const contentStore = database.objectStoreNames.contains(CONTENT_STORE_NAME)
        ? request.transaction!.objectStore(CONTENT_STORE_NAME)
        : database.createObjectStore(CONTENT_STORE_NAME, { keyPath: 'key' });
      if (!contentStore.indexNames.contains(LAST_ACCESSED_INDEX_NAME)) {
        contentStore.createIndex(LAST_ACCESSED_INDEX_NAME, LAST_ACCESSED_INDEX_NAME);
      }
      const migrationCursor = contentStore.openCursor();
      migrationCursor.onsuccess = () => {
        const cursor = migrationCursor.result;
        if (!cursor) return;

        const record = cursor.value as StoredVtkContent;
        if (!Number.isFinite(record.lastAccessedAt)) {
          cursor.update({
            ...record,
            lastAccessedAt: Number.isFinite(record.storedAt) ? record.storedAt : Date.now(),
          } satisfies StoredVtkContent);
        }
        cursor.continue();
      };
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

async function estimateCacheBudget(
  currentCacheBytes: number,
  requestedMaxByteSize: number,
): Promise<number> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    const quota = estimate?.quota;
    if (typeof quota !== 'number' || !Number.isFinite(quota) || quota <= 0) {
      return requestedMaxByteSize;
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

    return Math.min(requestedMaxByteSize, availableForVtk);
  } catch {
    return requestedMaxByteSize;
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

async function trimStoreToBudget(
  database: IDBDatabase,
  storedStats: { byteSize: number; entryCount: number },
  maxByteSize: number,
): Promise<{ byteSize: number; entryCount: number }> {
  if (storedStats.byteSize <= maxByteSize) return storedStats;

  const transaction = database.transaction(
    [CONTENT_STORE_NAME, METADATA_STORE_NAME],
    'readwrite',
  );
  const store = transaction.objectStore(CONTENT_STORE_NAME);
  let byteSize = storedStats.byteSize;
  let entryCount = storedStats.entryCount;
  while (byteSize > maxByteSize) {
    const oldestCursor = await requestToPromise(
      store.index(LAST_ACCESSED_INDEX_NAME).openCursor(),
    );
    if (!oldestCursor) break;

    const oldest = oldestCursor.value as StoredVtkContent;
    await requestToPromise(store.delete(oldest.key));
    byteSize = Math.max(0, byteSize - oldest.sizeBytes);
    entryCount = Math.max(0, entryCount - 1);
  }
  transaction.objectStore(METADATA_STORE_NAME).put({
    key: STATS_METADATA_KEY,
    byteSize,
    entryCount,
  } satisfies StoredCacheStats);
  await transactionToPromise(transaction);
  return { byteSize, entryCount };
}

/**
 * Persistent VTK content cache with access-ordered LRU eviction.
 *
 * A read refreshes the entry's access time. A write that would cross the current
 * browser-derived budget removes the least recently accessed entries first.
 */
export class VtkIndexedDbCache {
  private database: IDBDatabase | null = null;

  private initializePromise: Promise<void> | null = null;

  private writeChain: Promise<void> = Promise.resolve();

  private readonly listeners = new Set<() => void>();

  private requestedMaxByteSize = VTK_INDEXED_DB_DEFAULT_BUDGET_BYTES;

  private compressionMode: VtkCacheCompressionMode = DEFAULT_VTK_CACHE_COMPRESSION_MODE;

  private stats: VtkIndexedDbCacheStats = {
    available: typeof indexedDB !== 'undefined',
    ready: false,
    byteSize: 0,
    maxByteSize: VTK_INDEXED_DB_DEFAULT_BUDGET_BYTES,
    entryCount: 0,
    capacityReached: false,
  };

  constructor(
    maxByteSize = VTK_INDEXED_DB_DEFAULT_BUDGET_BYTES,
    compressionMode: VtkCacheCompressionMode = DEFAULT_VTK_CACHE_COMPRESSION_MODE,
  ) {
    this.requestedMaxByteSize = Math.max(1, Math.trunc(maxByteSize));
    this.compressionMode = compressionMode;
    this.stats = {
      ...this.stats,
      maxByteSize: this.requestedMaxByteSize,
    };
    if (this.stats.available) void this.initialize();
  }

  getStats = (): VtkIndexedDbCacheStats => this.stats;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  setMaxByteSize(maxByteSize: number): void {
    const normalizedMaxByteSize = Math.max(1, Math.trunc(maxByteSize));
    if (normalizedMaxByteSize === this.requestedMaxByteSize) return;
    this.requestedMaxByteSize = normalizedMaxByteSize;

    const applyBudget = async () => {
      const database = await this.getDatabase();
      if (!database) return;

      const storedStats = await readStoreStats(database);
      const availableMaxByteSize = await estimateCacheBudget(
        storedStats.byteSize,
        this.requestedMaxByteSize,
      );
      const trimmedStats = await trimStoreToBudget(
        database,
        storedStats,
        availableMaxByteSize,
      );
      this.updateStats({
        ...trimmedStats,
        maxByteSize: availableMaxByteSize,
        capacityReached: availableMaxByteSize <= 0,
      });
    };
    const operation = this.writeChain.then(applyBudget, applyBudget);
    this.writeChain = operation.then(() => undefined, () => undefined);
  }

  setCompressionMode(compressionMode: VtkCacheCompressionMode): void {
    this.compressionMode = compressionMode;
  }

  async get(key: string): Promise<ResultFieldTimestepContentResponse | null> {
    const database = await this.getDatabase();
    if (!database) return null;

    let record: StoredVtkContent | null = null;
    try {
      const transaction = database.transaction(CONTENT_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(CONTENT_STORE_NAME);
      record = await requestToPromise(
        store.get(key),
      ) as StoredVtkContent | undefined ?? null;
      if (!record) return null;
      store.put({
        ...record,
        lastAccessedAt: Date.now(),
      } satisfies StoredVtkContent);
      await transactionToPromise(transaction);
    } catch {
      return record ? restoreStoredContent(record) : null;
    }

    return restoreStoredContent(record);
  }

  touch(key: string): Promise<void> {
    const operation = this.writeChain.then(async () => {
      const database = await this.getDatabase();
      if (!database) return;

      const transaction = database.transaction(CONTENT_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(CONTENT_STORE_NAME);
      const record = await requestToPromise(store.get(key)) as StoredVtkContent | undefined;
      if (!record) return;

      store.put({
        ...record,
        lastAccessedAt: Date.now(),
      } satisfies StoredVtkContent);
      await transactionToPromise(transaction);
    });
    this.writeChain = operation.then(() => undefined, () => undefined);
    return operation;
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
      const storedContent = await compressContentForStorage(
        data,
        Math.max(0, Math.trunc(sizeBytes)),
        this.compressionMode,
      );
      didStore = await this.putSerialized(key, storedContent);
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

  clear(): Promise<void> {
    const operation = this.writeChain.then(async () => {
      const database = await this.getDatabase();
      if (!database) return;

      const transaction = database.transaction(
        [CONTENT_STORE_NAME, METADATA_STORE_NAME],
        'readwrite',
      );
      transaction.objectStore(CONTENT_STORE_NAME).clear();
      transaction.objectStore(METADATA_STORE_NAME).put({
        key: STATS_METADATA_KEY,
        byteSize: 0,
        entryCount: 0,
      } satisfies StoredCacheStats);
      await transactionToPromise(transaction);
      this.updateStats({
        byteSize: 0,
        entryCount: 0,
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
        const maxByteSize = await estimateCacheBudget(
          stored.byteSize,
          this.requestedMaxByteSize,
        );
        const trimmed = await trimStoreToBudget(this.database, stored, maxByteSize);
        this.updateStats({
          available: true,
          ready: true,
          byteSize: trimmed.byteSize,
          maxByteSize,
          entryCount: trimmed.entryCount,
          capacityReached: maxByteSize <= 0,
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
    storedContent: Pick<
      StoredVtkContent,
      'data' | 'compressedData' | 'storageEncoding' | 'sizeBytes'
    >,
  ): Promise<boolean> {
    const database = await this.getDatabase();
    if (!database) return false;

    const normalizedSize = Math.max(0, Math.trunc(storedContent.sizeBytes));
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
      const currentByteSize = Math.max(0, Math.trunc(
        storedStats?.byteSize ?? this.stats.byteSize,
      ));
      const currentEntryCount = Math.max(0, Math.trunc(
        storedStats?.entryCount ?? this.stats.entryCount,
      ));
      if (existing) {
        store.put({
          ...existing,
          lastAccessedAt: Date.now(),
        } satisfies StoredVtkContent);
        await transactionToPromise(transaction);
        this.updateStats({ capacityReached: false });
        return true;
      }

      if (normalizedSize > this.stats.maxByteSize || this.stats.maxByteSize <= 0) {
        transaction.abort();
        this.updateStats({ capacityReached: true });
        return false;
      }

      let nextByteSize = currentByteSize;
      let nextEntryCount = currentEntryCount;
      while (nextByteSize + normalizedSize > this.stats.maxByteSize) {
        const oldestCursor = await requestToPromise(
          store.index(LAST_ACCESSED_INDEX_NAME).openCursor(),
        );
        if (!oldestCursor) break;

        const oldest = oldestCursor.value as StoredVtkContent;
        await requestToPromise(store.delete(oldest.key));
        nextByteSize = Math.max(0, nextByteSize - oldest.sizeBytes);
        nextEntryCount = Math.max(0, nextEntryCount - 1);
      }

      if (nextByteSize + normalizedSize > this.stats.maxByteSize) {
        transaction.abort();
        this.updateStats({ capacityReached: true });
        return false;
      }

      const now = Date.now();
      store.put({
        key,
        ...storedContent,
        sizeBytes: normalizedSize,
        storedAt: now,
        lastAccessedAt: now,
      } satisfies StoredVtkContent);
      nextByteSize += normalizedSize;
      nextEntryCount += 1;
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
        const maxByteSize = await estimateCacheBudget(
          this.stats.byteSize,
          this.requestedMaxByteSize,
        );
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
