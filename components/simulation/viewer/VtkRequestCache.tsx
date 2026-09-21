'use client';

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { getPhysicalTimeCatalogStore } from './physicalTimeCatalogStore';
import { vtkBackgroundLoadPolicy, runAutomaticContent, reserveAutomaticContent, backgroundSuppressedError } from './vtkBackgroundLoadPolicy';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { withVisualizationLoadDeadline } from '@/lib/api/visualizationContentRetry';

import {
  type GetResultFieldTimestepContentParams,
  type ResultFieldTimestepCatalog,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';

import {
  isElectricPotentialField,
  loadElectricPotentialContent,
} from './electricPotentialSource';
import {
  apiVtkResultDataSource,
  type VtkResultDataSource,
} from './vtkResultDataSource';
import {
  DEFAULT_VTK_CACHE_COMPRESSION_MODE,
  DEFAULT_VTK_CACHE_RETENTION_POLICY,
  VTK_CACHE_BROWSER_BYTE_BUDGET,
  VTK_CACHE_BROWSER_CLEANUP_TARGET_BYTES,
  type VtkCacheRetentionPolicy,
  type VtkCacheCompressionMode,
} from './vtkCachePreferences';
import {
  VtkIndexedDbCache,
  VTK_INDEXED_DB_DEFAULT_BUDGET_BYTES,
} from './VtkIndexedDbCache';

export const VTK_SHARED_CONTENT_CACHE_MAX_BYTES = VTK_CACHE_BROWSER_BYTE_BUDGET;
export const VTK_SHARED_CONTENT_CACHE_CLEANUP_TARGET_BYTES = VTK_CACHE_BROWSER_CLEANUP_TARGET_BYTES;
export const VTK_SHARED_CONTENT_MAX_CONCURRENT_LOADS = 2;

type ContentRequest = {
  controller: AbortController;
  promise: Promise<ResultFieldTimestepContentResponse>;
  consumers: Set<symbol>;
  cancelled: boolean;
  settled: boolean;
  queueSequence: number | null;
};

type CachedContent = {
  data: ResultFieldTimestepContentResponse;
  sizeBytes: number;
};

type QueuedContentLoad = {
  priority: number;
  sequence: number;
  request: ContentRequest;
  run: () => Promise<ResultFieldTimestepContentResponse>;
  resolve: (data: ResultFieldTimestepContentResponse) => void;
  reject: (error: unknown) => void;
};

type VtkContentCachePriority = 'current' | 'demand' | 'window' | 'background';

type VtkContentRequestParams = GetResultFieldTimestepContentParams & {
  cachePriority?: VtkContentCachePriority;
};

export interface VtkRequestCacheStats {
  byteSize: number;
  maxByteSize: number;
  cleanupTargetByteSize: number;
  entryCount: number;
  persistentByteSize: number;
  persistentMaxByteSize: number;
  persistentEntryCount: number;
  persistentAvailable: boolean;
  persistentReady: boolean;
  persistentCapacityReached: boolean;
  hits: number;
  misses: number;
  prefetchHits: number;
  prefetchMisses: number;
  inFlightHits: number;
  evictions: number;
}

interface MetadataRequestOptions {
  refresh?: boolean;
  forceLabelRefresh?: boolean;
  refreshAfterInFlight?: boolean;
  shouldRefreshAfterInFlight?: () => boolean;
  onProgress?: (catalog: ResultFieldTimestepCatalog) => void;
}

function metadataKey(resultId: string, fieldName: string) {
  return JSON.stringify([resultId, fieldName]);
}

function contentKey(
  resultId: string,
  fieldName: string,
  timestep: number,
  includePieces: boolean,
) {
  return isElectricPotentialField(fieldName)
    ? JSON.stringify([resultId, 'dohyen', fieldName, timestep])
    : JSON.stringify([resultId, 'field', fieldName, timestep, includePieces]);
}

function createAbortError() {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The request was aborted.', 'AbortError');
  }

  const error = new Error('The request was aborted.');
  error.name = 'AbortError';
  return error;
}

function normalizeContentByteSize(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.trunc(value));
}

function getContentLoadPriority(params: VtkContentRequestParams): number {
  const cachePriority = params.cachePriority ?? (
    params.priority === 'high'
      ? 'current'
      : params.priority === 'low'
        ? 'window'
        : 'demand'
  );

  if (cachePriority === 'current') return 0;
  if (cachePriority === 'demand') return 1;
  if (cachePriority === 'window') return 2;
  return 3;
}

export function getVtkContentByteSize(data: ResultFieldTimestepContentResponse): number {
  return normalizeContentByteSize(data.size_bytes)
    + data.piece_files.reduce((total, piece) => (
      total + normalizeContentByteSize(piece.size_bytes)
    ), 0);
}

export class VtkRequestCache {
  private sessionEpoch = getAuthSessionEpoch();
  private requestEpoch = 0;

  private maxContentBytes: number;

  private cleanupTargetBytes: number;

  private readonly dataSource: VtkResultDataSource;

  private readonly metadataRequests = new Map<string, Promise<ResultFieldTimestepCatalog>>();
  private readonly forcedMetadataRequests = new Set<string>();

  private readonly metadataCache = new Map<string, ResultFieldTimestepCatalog>();

  private readonly partialMetadataCache = new Map<string, ResultFieldTimestepCatalog>();

  private readonly metadataProgressListeners = new Map<
    string,
    Set<(catalog: ResultFieldTimestepCatalog) => void>
  >();

  private readonly contentRequests = new Map<string, ContentRequest>();

  private readonly contentCache = new Map<string, CachedContent>();

  private readonly persistentContentCache: VtkIndexedDbCache | null;

  private readonly contentPersistWrites = new Map<string, Promise<boolean>>();
  private persistentWriteFailed = false;

  private readonly contentLoadQueue: QueuedContentLoad[] = [];

  private nextContentLoadSequence = 0;

  private readonly activeContentLoads = new Set<QueuedContentLoad>();

  private contentCacheBytes = 0;

  private cacheHits = 0;

  private cacheMisses = 0;

  private prefetchCacheHits = 0;

  private prefetchCacheMisses = 0;

  private inFlightCacheHits = 0;

  private cacheEvictions = 0;

  private readonly statsListeners = new Set<() => void>();

  private statsSnapshot: VtkRequestCacheStats;

  constructor(
    maxContentBytes = VTK_SHARED_CONTENT_CACHE_MAX_BYTES,
    cleanupTargetBytes = VTK_SHARED_CONTENT_CACHE_CLEANUP_TARGET_BYTES,
    dataSource: VtkResultDataSource = apiVtkResultDataSource,
    persistentMaxContentBytes = VTK_INDEXED_DB_DEFAULT_BUDGET_BYTES,
    persistentCompressionMode: VtkCacheCompressionMode = DEFAULT_VTK_CACHE_COMPRESSION_MODE,
  ) {
    this.maxContentBytes = Math.max(1, Math.trunc(maxContentBytes));
    this.cleanupTargetBytes = Math.min(
      this.maxContentBytes,
      Math.max(1, Math.trunc(cleanupTargetBytes)),
    );
    this.dataSource = dataSource;
    this.persistentContentCache = dataSource === apiVtkResultDataSource
      ? new VtkIndexedDbCache(persistentMaxContentBytes, persistentCompressionMode)
      : null;
    this.statsSnapshot = this.createStatsSnapshot();
    this.persistentContentCache?.subscribe(() => this.emitStats());
  }

  setMaxContentBytes(maxContentBytes: number) {
    const nextMaxContentBytes = Math.max(1, Math.trunc(maxContentBytes));
    if (nextMaxContentBytes === this.maxContentBytes) return;

    this.maxContentBytes = nextMaxContentBytes;
    this.cleanupTargetBytes = Math.min(this.cleanupTargetBytes, this.maxContentBytes);
    this.trimContentCache();
    this.emitStats();
  }

  setCleanupTargetBytes(cleanupTargetBytes: number) {
    const nextCleanupTargetBytes = Math.min(
      this.maxContentBytes,
      Math.max(1, Math.trunc(cleanupTargetBytes)),
    );
    if (nextCleanupTargetBytes === this.cleanupTargetBytes) return;

    this.cleanupTargetBytes = nextCleanupTargetBytes;
    this.trimContentCache();
    this.emitStats();
  }

  getStats = () => this.statsSnapshot;

  subscribeToStats = (listener: () => void) => {
    this.statsListeners.add(listener);
    return () => this.statsListeners.delete(listener);
  };

  getTimesteps(
    resultId: string,
    fieldName: string,
    options: MetadataRequestOptions = {},
  ) {
    const key = metadataKey(resultId, fieldName);
    const requestEpoch = this.requestEpoch;
    const cachedMetadata = this.metadataCache.get(key);
    if (options.refresh !== true && cachedMetadata) {
      return Promise.resolve(cachedMetadata);
    }

    if (options.onProgress) {
      const listeners = this.metadataProgressListeners.get(key) ?? new Set();
      listeners.add(options.onProgress);
      this.metadataProgressListeners.set(key, listeners);
    }

    const existingRequest = this.metadataRequests.get(key);
    if (existingRequest) {
      const discovered = this.partialMetadataCache.get(key);
      if (discovered) options.onProgress?.(discovered);
      if (options.refreshAfterInFlight === true || (options.forceLabelRefresh === true && !this.forcedMetadataRequests.has(key))) {
        return existingRequest
          .then(
            () => undefined,
            () => undefined,
          )
          .then(() => {
            if (
              requestEpoch !== this.requestEpoch
              || options.shouldRefreshAfterInFlight?.() === false
            ) {
              throw createAbortError();
            }
            return this.getTimesteps(resultId, fieldName, {
              ...options,
              refresh: true,
              refreshAfterInFlight: false,
            });
          });
      }
      return existingRequest;
    }

    const request = this.dataSource.listTimesteps(resultId, fieldName)
      .then(async metadata => {
        if (requestEpoch !== this.requestEpoch) throw createAbortError();

        // timesteps 응답은 total_timesteps 개수만 계약이고 실제 label 은 files 목록에서 읽어야
        // 한다. files 순회는 lab 전체 파일 집계라 비용이 크므로(명세: 화면 진입 시 1회 권장),
        // refresh 폴링에서 total 이 캐시와 같으면 기존 label 을 재사용해 순회를 생략한다.
        const previousCatalog = this.metadataCache.get(key);
        const partialCatalog = this.partialMetadataCache.get(key);
        if (
          previousCatalog
          && options.forceLabelRefresh !== true
          && previousCatalog.total_timesteps === metadata.total_timesteps
          && previousCatalog.timesteps.length >= metadata.total_timesteps
        ) {
          const catalog: ResultFieldTimestepCatalog = {
            ...metadata,
            timesteps: previousCatalog.timesteps,
            fileFingerprints: previousCatalog.fileFingerprints,
          };
          if (requestEpoch !== this.requestEpoch) throw createAbortError();
          this.metadataCache.set(key, catalog);
          return catalog;
        }

        const reusableLabels = options.forceLabelRefresh === true
          ? undefined
          : previousCatalog
          && metadata.total_timesteps >= previousCatalog.total_timesteps
          ? previousCatalog.timesteps
          : partialCatalog?.total_timesteps === metadata.total_timesteps
            ? partialCatalog.timesteps
            : undefined;
        let fileFingerprints: Record<number, string> | undefined;
        const timesteps = await this.dataSource.listTimestepLabels(
          resultId,
          fieldName,
          metadata.total_timesteps,
          {
            existingLabels: reusableLabels,
            onCompleteFiles: options.forceLabelRefresh === true || !previousCatalog ? files => {
              const grouped = new Map<number, string[]>();
              for (const file of files) {
                if (file.timestep === null) continue;
                const items = grouped.get(file.timestep) ?? [];
                items.push(JSON.stringify([file.fileId, file.name, file.type, file.fieldName, file.timestep, file.sizeBytes]));
                grouped.set(file.timestep, items);
              }
              fileFingerprints = Object.fromEntries([...grouped].map(([key, items]) => [key, JSON.stringify(items.sort())]));
            } : undefined,
            onPage: partialTimesteps => {
              if (requestEpoch !== this.requestEpoch) return;
              const partial: ResultFieldTimestepCatalog = {
                ...metadata,
                timesteps: partialTimesteps,
              };
              this.partialMetadataCache.set(key, partial);
              this.metadataProgressListeners.get(key)?.forEach(listener => listener(partial));
            },
          },
        );
        const catalog: ResultFieldTimestepCatalog = {
          ...metadata,
          timesteps,
          fileFingerprints: fileFingerprints ?? previousCatalog?.fileFingerprints,
        };
        if (requestEpoch !== this.requestEpoch) throw createAbortError();
        this.metadataCache.set(key, catalog);
        this.partialMetadataCache.delete(key);
        return catalog;
      })
      .finally(() => {
        if (this.metadataRequests.get(key) === request) {
          this.metadataRequests.delete(key);
          this.forcedMetadataRequests.delete(key);
        }
        this.metadataProgressListeners.delete(key);
      });
    this.metadataRequests.set(key, request);
    if (options.forceLabelRefresh) this.forcedMetadataRequests.add(key);
    return request;
  }

  getContent(
    resultId: string,
    fieldName: string,
    timestep: number,
    params: VtkContentRequestParams = {},
  ) {
    if (params.signal?.aborted) return Promise.reject(params.signal.reason ?? createAbortError());
    if (this.sessionEpoch !== getAuthSessionEpoch()) {
      this.clear({ clearPersistentContent: true });
      this.sessionEpoch = getAuthSessionEpoch();
    }
    const isPrefetch = params.priority === 'low';
    const includePieces = true;
    const requestedKey = contentKey(resultId, fieldName, timestep, includePieces);
    const fullPieceKey = includePieces
      ? null
      : contentKey(resultId, fieldName, timestep, true);
    const cachedKey = this.contentCache.has(requestedKey)
      ? requestedKey
      : fullPieceKey && this.contentCache.has(fullPieceKey)
        ? fullPieceKey
        : requestedKey;
    const cachedContent = this.contentCache.get(cachedKey);
    if (cachedContent) {
      if (params.signal?.aborted) return Promise.reject(createAbortError());
      vtkBackgroundLoadPolicy.cached(resultId, fieldName, timestep);
      this.contentCache.delete(cachedKey);
      this.contentCache.set(cachedKey, cachedContent);
      void this.persistentContentCache?.touch(cachedKey).catch(() => undefined);
      if (isPrefetch) {
        this.prefetchCacheHits += 1;
      } else {
        this.cacheHits += 1;
      }
      this.emitStats();
      return Promise.resolve(cachedContent.data);
    }

    let requestKey = requestedKey;
    let request = this.contentRequests.get(requestedKey);
    if (!request && fullPieceKey) {
      const fullPieceRequest = this.contentRequests.get(fullPieceKey);
      if (fullPieceRequest) {
        requestKey = fullPieceKey;
        request = fullPieceRequest;
      }
    }
    if (!request) {
      let releaseAutomatic: (() => void) | undefined;
      try { if (isPrefetch) releaseAutomatic = reserveAutomaticContent(); }
      catch (error) {
        vtkBackgroundLoadPolicy.finish(resultId, fieldName, timestep, error);
        return Promise.reject(error);
      }
      const controller = new AbortController();
      const requestEpoch = this.requestEpoch;
      const nextRequest: ContentRequest = {
        controller,
        promise: Promise.resolve(null as unknown as ResultFieldTimestepContentResponse),
        consumers: new Set(),
        cancelled: false,
        settled: false,
        queueSequence: null,
      };
      nextRequest.promise = this.enqueueContentLoad(
        () => this.loadContent(
          requestedKey,
          fullPieceKey,
          resultId,
          fieldName,
          timestep,
          includePieces,
          isPrefetch,
          params,
          requestEpoch,
          controller.signal,
          nextRequest,
        ),
        getContentLoadPriority(params),
        nextRequest,
      )
        .finally(() => {
          releaseAutomatic?.();
          nextRequest.settled = true;
          if (this.contentRequests.get(requestedKey) === nextRequest) {
            this.contentRequests.delete(requestedKey);
          }
        });
      request = nextRequest;
      requestKey = requestedKey;
      this.contentRequests.set(requestedKey, request);
    } else {
      this.promoteQueuedContentLoad(request, getContentLoadPriority(params));
      this.inFlightCacheHits += 1;
      this.emitStats();
    }

    const sharedRequest = request;
    return withVisualizationLoadDeadline(
      signal => this.subscribe(requestKey, sharedRequest, signal), params.signal, { used: 0 },
    );
  }

  hasContent(
    resultId: string,
    fieldName: string,
    timestep: number,
    includePieces = true,
  ) {
    const requestedKey = contentKey(resultId, fieldName, timestep, includePieces);
    if (this.contentCache.has(requestedKey)) return true;
    if (includePieces) return false;

    return this.contentCache.has(contentKey(resultId, fieldName, timestep, true));
  }

  async hasContentAsync(
    resultId: string,
    fieldName: string,
    timestep: number,
    includePieces = true,
  ): Promise<boolean> {
    if (this.hasContent(resultId, fieldName, timestep, includePieces)) return true;
    if (!this.persistentContentCache) return false;

    const requestedKey = contentKey(resultId, fieldName, timestep, includePieces);
    const fullPieceKey = includePieces
      ? null
      : contentKey(resultId, fieldName, timestep, true);
    await this.waitForPersistentWrite(requestedKey);
    if (await this.persistentContentCache.has(requestedKey)) return true;
    if (!fullPieceKey) return false;

    await this.waitForPersistentWrite(fullPieceKey);
    return this.persistentContentCache.has(fullPieceKey);
  }

  canPersistMoreContent() {
    const stats = this.persistentContentCache?.getStats();
    return !this.persistentWriteFailed && !!stats?.available && stats.ready && !stats.capacityReached && stats.maxByteSize > 0;
  }

  recordDemandHit() {
    this.cacheHits += 1;
    this.emitStats();
  }

  invalidateContent(
    resultId: string,
    fieldName: string,
    timestep: number,
    includePieces = true,
  ) {
    const key = contentKey(resultId, fieldName, timestep, includePieces);
    const pending = this.contentRequests.get(key);
    if (pending) { pending.cancelled = true; pending.controller.abort(); this.contentRequests.delete(key); }
    const cachedContent = this.contentCache.get(key);
    if (cachedContent) {
      this.contentCache.delete(key);
      this.contentCacheBytes = Math.max(0, this.contentCacheBytes - cachedContent.sizeBytes);
    }
    const pendingWrite = this.contentPersistWrites.get(key);
    void (pendingWrite ?? Promise.resolve()).finally(() => {
      void this.persistentContentCache?.delete(key);
    });
    this.emitStats();
  }

  clear({ clearPersistentContent = false }: { clearPersistentContent?: boolean } = {}) {
    this.persistentWriteFailed = false;
    this.requestEpoch += 1;
    this.metadataRequests.clear();
    this.forcedMetadataRequests.clear();
    this.metadataCache.clear();
    this.partialMetadataCache.clear();
    this.metadataProgressListeners.clear();
    this.contentRequests.forEach(request => {
      request.cancelled = true;
      request.controller.abort();
    });
    this.contentRequests.clear();
    this.contentCache.clear();
    this.contentCacheBytes = 0;
    this.cacheHits = 0;
    this.cacheMisses = 0;
    this.prefetchCacheHits = 0;
    this.prefetchCacheMisses = 0;
    this.inFlightCacheHits = 0;
    this.cacheEvictions = 0;
    this.emitStats();
    if (clearPersistentContent) void this.persistentContentCache?.clear();
  }

  setPersistentMaxContentBytes(maxContentBytes: number) {
    this.persistentContentCache?.setMaxByteSize(maxContentBytes);
  }

  setPersistentCompressionMode(compressionMode: VtkCacheCompressionMode) {
    this.persistentContentCache?.setCompressionMode(compressionMode);
  }

  promoteContent(
    resultId: string,
    fieldName: string,
    timestep: number,
    includePieces = true,
    priority: VtkContentCachePriority = 'current',
  ) {
    const requestedKey = contentKey(resultId, fieldName, timestep, includePieces);
    const request = this.contentRequests.get(requestedKey);
    if (!request) return;

    this.promoteQueuedContentLoad(request, getContentLoadPriority({ cachePriority: priority }));
  }

  /**
   * Runs a bounded set of content loads while preserving the shared priority queue.
   * The limit lets neighboring frames warm in parallel without allowing playback or
   * background caching to saturate the browser connection pool.
   */
  private enqueueContentLoad(
    run: QueuedContentLoad['run'],
    priority: number,
    request: ContentRequest,
  ): Promise<ResultFieldTimestepContentResponse> {
    const sequence = this.nextContentLoadSequence;
    this.nextContentLoadSequence += 1;
    request.queueSequence = sequence;

    const promise = new Promise<ResultFieldTimestepContentResponse>((resolve, reject) => {
      if (this.contentLoadQueue.length >= 4) {
        const obsolete = this.contentLoadQueue.findIndex(item => item.priority >= 2);
        if (obsolete < 0) {
          reject(new Error('시각화 요청이 혼잡합니다. 잠시 후 다시 시도해 주세요.'));
          return;
        }
        this.contentLoadQueue.splice(obsolete, 1)[0].reject(new Error('시각화 선행 요청을 중단했습니다. 필요하면 다시 시도해 주세요.'));
      }
      this.contentLoadQueue.push({
        priority,
        sequence,
        request,
        run: () => {
          if (request.queueSequence === sequence) request.queueSequence = null;
          return run();
        },
        resolve,
        reject,
      });
      this.contentLoadQueue.sort((left, right) => (
        left.priority - right.priority || left.sequence - right.sequence
      ));

    });

    void this.processContentLoadQueue();
    return promise;
  }

  private promoteQueuedContentLoad(request: ContentRequest, priority: number) {
    if (request.queueSequence === null) return;

    const queuedLoad = this.contentLoadQueue.find(
      candidate => candidate.sequence === request.queueSequence,
    );
    if (!queuedLoad || queuedLoad.priority <= priority) return;

    queuedLoad.priority = priority;
    this.contentLoadQueue.sort((left, right) => (
      left.priority - right.priority || left.sequence - right.sequence
    ));

  }

  private processContentLoadQueue(): void {
    while (
      this.activeContentLoads.size < VTK_SHARED_CONTENT_MAX_CONCURRENT_LOADS
      && this.contentLoadQueue.length > 0
    ) {
      const index = this.contentLoadQueue.findIndex(candidate => candidate.priority < 2
        || ![...this.activeContentLoads].some(active => active.priority >= 2));
      if (index < 0) return;
      const queuedLoad = this.contentLoadQueue.splice(index, 1)[0];
      if (!queuedLoad) continue;

      this.activeContentLoads.add(queuedLoad);
      void queuedLoad.run()
        .then(queuedLoad.resolve, queuedLoad.reject)
        .finally(() => {
          this.activeContentLoads.delete(queuedLoad);
          this.processContentLoadQueue();
        });
    }
  }

  private async loadContent(
    requestedKey: string,
    fullPieceKey: string | null,
    resultId: string,
    fieldName: string,
    timestep: number,
    includePieces: boolean,
    isPrefetch: boolean,
    params: VtkContentRequestParams,
    requestEpoch: number,
    signal: AbortSignal,
    request: ContentRequest,
  ): Promise<ResultFieldTimestepContentResponse> {
    const authEpoch = getAuthSessionEpoch();
    if (
      signal.aborted
      || request.cancelled
      || requestEpoch !== this.requestEpoch
    ) throw createAbortError();

    const persistent = await this.getPersistentContent(requestedKey, fullPieceKey);
    if (authEpoch !== getAuthSessionEpoch()) throw createAbortError();
    if (persistent) {
      if (
        signal.aborted
        || request.cancelled
        || requestEpoch !== this.requestEpoch
      ) throw createAbortError();
      if (isPrefetch) {
        this.prefetchCacheHits += 1;
      } else {
        this.cacheHits += 1;
      }
      this.storeContentInMemory(persistent.key, persistent.data);
      vtkBackgroundLoadPolicy.cached(resultId, fieldName, timestep);
      this.emitStats();
      return persistent.data;
    }

    if (
      signal.aborted
      || request.cancelled
      || requestEpoch !== this.requestEpoch
    ) throw createAbortError();

    if (isPrefetch) {
      this.prefetchCacheMisses += 1;
    } else {
      this.cacheMisses += 1;
    }
    this.emitStats();

    const timeStore = getPhysicalTimeCatalogStore(resultId, fieldName);
    const timeGeneration = timeStore.getGeneration();
    if (isPrefetch && !vtkBackgroundLoadPolicy.start(resultId, fieldName, timestep)) throw backgroundSuppressedError();
    const fetchContent = () => {
      if (isPrefetch && (this.persistentWriteFailed || !vtkBackgroundLoadPolicy.canContinue(resultId, fieldName))) throw backgroundSuppressedError();
      return this.dataSource === apiVtkResultDataSource && isElectricPotentialField(fieldName)
        ? loadElectricPotentialContent(resultId, timestep, {
          includePieces: true,
          priority: params.priority,
          signal,
        })
        : this.dataSource.getContent(resultId, fieldName, timestep, {
          includePieces,
          priority: params.priority,
          signal,
        })
    };
    let data: ResultFieldTimestepContentResponse;
    try {
      data = await (isPrefetch ? runAutomaticContent(signal, fetchContent) : fetchContent());
      signal.throwIfAborted();
      if (authEpoch !== getAuthSessionEpoch() || requestEpoch !== this.requestEpoch) throw createAbortError();
      if (isPrefetch) vtkBackgroundLoadPolicy.finish(resultId, fieldName, timestep);
      else vtkBackgroundLoadPolicy.demandSucceeded(resultId, fieldName, timestep);
    } catch (error) {
      if (isPrefetch && authEpoch === getAuthSessionEpoch() && requestEpoch === this.requestEpoch) {
        vtkBackgroundLoadPolicy.finish(resultId, fieldName, timestep, error);
      }
      throw error;
    }
    timeStore.accept(timestep, { physicalTime: data.physical_time, physicalTimeUnit: data.physical_time_unit }, timeGeneration);
    if (!request.cancelled && requestEpoch === this.requestEpoch) {
      this.storeContent(requestedKey, data);
    }
    return data;
  }

  private async getPersistentContent(
    requestedKey: string,
    fullPieceKey: string | null,
  ): Promise<{ key: string; data: ResultFieldTimestepContentResponse } | null> {
    if (!this.persistentContentCache) return null;

    await this.waitForPersistentWrite(requestedKey);
    const requested = await this.persistentContentCache.get(requestedKey);
    if (requested) return { key: requestedKey, data: requested };
    if (!fullPieceKey) return null;

    await this.waitForPersistentWrite(fullPieceKey);
    const fullPiece = await this.persistentContentCache.get(fullPieceKey);
    return fullPiece ? { key: fullPieceKey, data: fullPiece } : null;
  }

  private async waitForPersistentWrite(key: string): Promise<void> {
    try {
      await this.contentPersistWrites.get(key);
    } catch {
      // A failed persistent write falls through to the normal IndexedDB/network lookup.
    }
  }

  private storeContent(key: string, data: ResultFieldTimestepContentResponse) {
    const sizeBytes = getVtkContentByteSize(data);
    this.storeContentInMemory(key, data, sizeBytes);

    if (this.persistentContentCache) {
      const writeEpoch = this.requestEpoch;
      const write = this.persistentContentCache.put(key, data, sizeBytes).catch(() => false).then(saved => {
        if (!saved && writeEpoch === this.requestEpoch) { this.persistentWriteFailed = true; this.emitStats(); }
        return saved;
      });
      this.contentPersistWrites.set(key, write);
      void write.finally(() => {
        if (this.contentPersistWrites.get(key) === write) {
          this.contentPersistWrites.delete(key);
        }
      });
    }
  }

  private storeContentInMemory(
    key: string,
    data: ResultFieldTimestepContentResponse,
    sizeBytes = getVtkContentByteSize(data),
  ) {
    const previous = this.contentCache.get(key);
    if (previous) {
      this.contentCacheBytes -= previous.sizeBytes;
    }
    this.contentCache.delete(key);
    this.contentCache.set(key, { data, sizeBytes });
    this.contentCacheBytes += sizeBytes;

    this.trimContentCache();
    this.emitStats();
  }

  private trimContentCache() {
    if (this.contentCacheBytes <= this.maxContentBytes) return;

    while (this.contentCacheBytes > this.cleanupTargetBytes) {
      const oldestKey = this.contentCache.keys().next().value as string | undefined;
      if (oldestKey === undefined) break;
      const oldestContent = this.contentCache.get(oldestKey);
      this.contentCache.delete(oldestKey);
      this.contentCacheBytes = Math.max(
        0,
        this.contentCacheBytes - (oldestContent?.sizeBytes ?? 0),
      );
      this.cacheEvictions += 1;
    }
  }

  private createStatsSnapshot(): VtkRequestCacheStats {
    const persistentStats = this.persistentContentCache?.getStats();
    return {
      byteSize: this.contentCacheBytes,
      maxByteSize: this.maxContentBytes,
      cleanupTargetByteSize: this.cleanupTargetBytes,
      entryCount: this.contentCache.size,
      persistentByteSize: persistentStats?.byteSize ?? 0,
      persistentMaxByteSize: persistentStats?.maxByteSize
        ?? VTK_INDEXED_DB_DEFAULT_BUDGET_BYTES,
      persistentEntryCount: persistentStats?.entryCount ?? 0,
      persistentAvailable: persistentStats?.available ?? false,
      persistentReady: persistentStats?.ready ?? false,
      persistentCapacityReached: persistentStats?.capacityReached ?? false,
      hits: this.cacheHits,
      misses: this.cacheMisses,
      prefetchHits: this.prefetchCacheHits,
      prefetchMisses: this.prefetchCacheMisses,
      inFlightHits: this.inFlightCacheHits,
      evictions: this.cacheEvictions,
    };
  }

  private emitStats() {
    this.statsSnapshot = this.createStatsSnapshot();
    this.statsListeners.forEach(listener => listener());
  }

  private subscribe(key: string, request: ContentRequest, signal?: AbortSignal) {
    if (signal?.aborted) {
      this.cancelRequestIfUnused(key, request);
      return Promise.reject(createAbortError());
    }

    const consumer = Symbol(key);
    request.consumers.add(consumer);

    return new Promise<ResultFieldTimestepContentResponse>((resolve, reject) => {
      let finished = false;

      const release = () => {
        signal?.removeEventListener('abort', handleAbort);
        request.consumers.delete(consumer);
        this.cancelRequestIfUnused(key, request);
      };
      const handleAbort = () => {
        if (finished) return;
        finished = true;
        release();
        reject(createAbortError());
      };

      signal?.addEventListener('abort', handleAbort, { once: true });
      request.promise.then(
        data => {
          if (finished) return;
          finished = true;
          release();
          resolve(data);
        },
        error => {
          if (finished) return;
          finished = true;
          release();
          reject(error);
        },
      );
    });
  }

  private cancelRequestIfUnused(key: string, request: ContentRequest) {
    if (request.settled || request.consumers.size > 0) return;
    request.cancelled = true;
    request.controller.abort();
    if (this.contentRequests.get(key) === request) {
      this.contentRequests.delete(key);
    }
  }
}

const VtkRequestCacheContext = createContext<VtkRequestCache | null>(null);

export function VtkRequestCacheProvider({
  children,
  maxContentBytes = VTK_SHARED_CONTENT_CACHE_MAX_BYTES,
  cleanupTargetBytes = VTK_SHARED_CONTENT_CACHE_CLEANUP_TARGET_BYTES,
  persistentMaxContentBytes = VTK_INDEXED_DB_DEFAULT_BUDGET_BYTES,
  persistentCompressionMode = DEFAULT_VTK_CACHE_COMPRESSION_MODE,
  cacheScopeKey = null,
  cacheRetentionPolicy = DEFAULT_VTK_CACHE_RETENTION_POLICY,
  dataSource = apiVtkResultDataSource,
}: {
  children: ReactNode;
  maxContentBytes?: number;
  cleanupTargetBytes?: number;
  persistentMaxContentBytes?: number;
  persistentCompressionMode?: VtkCacheCompressionMode;
  cacheScopeKey?: string | null;
  cacheRetentionPolicy?: VtkCacheRetentionPolicy;
  dataSource?: VtkResultDataSource;
}) {
  const cacheRef = useRef<{
    cache: VtkRequestCache;
    dataSource: VtkResultDataSource;
  } | null>(null);
  const cleanupTimersRef = useRef(new Map<VtkRequestCache, number>());
  const lastNonNullCacheScopeKeyRef = useRef<string | null>(null);
  if (cacheRef.current === null || cacheRef.current.dataSource !== dataSource) {
    cacheRef.current = {
      cache: new VtkRequestCache(
        maxContentBytes,
        cleanupTargetBytes,
        dataSource,
        persistentMaxContentBytes,
        persistentCompressionMode,
      ),
      dataSource,
    };
  }

  useEffect(() => {
    cacheRef.current?.cache.setMaxContentBytes(maxContentBytes);
  }, [maxContentBytes]);

  useEffect(() => {
    cacheRef.current?.cache.setCleanupTargetBytes(cleanupTargetBytes);
  }, [cleanupTargetBytes]);

  useEffect(() => {
    cacheRef.current?.cache.setPersistentMaxContentBytes(persistentMaxContentBytes);
  }, [persistentMaxContentBytes]);

  useEffect(() => {
    cacheRef.current?.cache.setPersistentCompressionMode(persistentCompressionMode);
  }, [persistentCompressionMode]);

  useLayoutEffect(() => {
    if (cacheScopeKey === null) return;

    const previousCacheScopeKey = lastNonNullCacheScopeKeyRef.current;
    lastNonNullCacheScopeKeyRef.current = cacheScopeKey;
    if (
      cacheRetentionPolicy === 'clear-on-result-change'
      && previousCacheScopeKey !== null
      && previousCacheScopeKey !== cacheScopeKey
    ) {
      cacheRef.current?.cache.clear({ clearPersistentContent: true });
    }
  }, [cacheRetentionPolicy, cacheScopeKey]);

  useEffect(() => {
    const cache = cacheRef.current?.cache;
    if (!cache) return undefined;

    const unsubscribe = subscribeAuthSessionChanged(() => cache.clear({ clearPersistentContent: true }));
    const cleanupTimers = cleanupTimersRef.current;
    const pendingCleanup = cleanupTimers.get(cache);
    if (pendingCleanup !== undefined) {
      window.clearTimeout(pendingCleanup);
      cleanupTimers.delete(cache);
    }

    return () => {
      unsubscribe();
      const cleanupTimer = window.setTimeout(() => {
        cache.clear();
        cleanupTimers.delete(cache);
      }, 0);
      cleanupTimers.set(cache, cleanupTimer);
    };
  }, [dataSource]);

  return (
    <VtkRequestCacheContext.Provider value={cacheRef.current.cache}>
      {children}
    </VtkRequestCacheContext.Provider>
  );
}

export function useVtkRequestCache() {
  const sharedCache = useContext(VtkRequestCacheContext);
  const localCacheRef = useRef<VtkRequestCache | null>(null);
  const localCleanupTimerRef = useRef<number | null>(null);
  if (localCacheRef.current === null) localCacheRef.current = new VtkRequestCache();

  useEffect(() => {
    if (sharedCache) return undefined;
    const localCache = localCacheRef.current;
    if (localCleanupTimerRef.current !== null) {
      window.clearTimeout(localCleanupTimerRef.current);
      localCleanupTimerRef.current = null;
    }

    return () => {
      localCleanupTimerRef.current = window.setTimeout(() => {
        localCache?.clear();
        localCleanupTimerRef.current = null;
      }, 0);
    };
  }, [sharedCache]);

  return sharedCache ?? localCacheRef.current;
}

export function useVtkRequestCacheStats(cache: VtkRequestCache): VtkRequestCacheStats {
  return useSyncExternalStore(
    cache.subscribeToStats,
    cache.getStats,
    cache.getStats,
  );
}
