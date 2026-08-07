'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';

import {
  getResultFieldTimestepContent,
  listResultFieldTimestepLabels,
  listResultFieldTimesteps,
  type GetResultFieldTimestepContentParams,
  type ResultFieldTimestepCatalog,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';

import {
  isElectricPotentialField,
  loadElectricPotentialContent,
} from './electricPotentialSource';
import { VTK_CACHE_BROWSER_ENTRY_BUDGET } from './vtkCachePreferences';

export const VTK_SHARED_CONTENT_CACHE_MAX_ENTRIES = VTK_CACHE_BROWSER_ENTRY_BUDGET;

type ContentRequest = {
  controller: AbortController;
  promise: Promise<ResultFieldTimestepContentResponse>;
  consumers: Set<symbol>;
  cancelled: boolean;
  settled: boolean;
};

interface MetadataRequestOptions {
  refresh?: boolean;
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

export class VtkRequestCache {
  private maxContentEntries: number;

  private readonly metadataRequests = new Map<string, Promise<ResultFieldTimestepCatalog>>();

  private readonly metadataCache = new Map<string, ResultFieldTimestepCatalog>();

  private readonly contentRequests = new Map<string, ContentRequest>();

  private readonly contentCache = new Map<string, ResultFieldTimestepContentResponse>();

  constructor(maxContentEntries = VTK_SHARED_CONTENT_CACHE_MAX_ENTRIES) {
    this.maxContentEntries = Math.max(1, Math.trunc(maxContentEntries));
  }

  setMaxContentEntries(maxContentEntries: number) {
    this.maxContentEntries = Math.max(1, Math.trunc(maxContentEntries));
    this.trimContentCache();
  }

  getTimesteps(
    resultId: string,
    fieldName: string,
    options: MetadataRequestOptions = {},
  ) {
    const key = metadataKey(resultId, fieldName);
    const cachedMetadata = this.metadataCache.get(key);
    if (options.refresh !== true && cachedMetadata) {
      return Promise.resolve(cachedMetadata);
    }

    const existingRequest = this.metadataRequests.get(key);
    if (existingRequest) return existingRequest;

      const request = listResultFieldTimesteps(resultId, fieldName)
        .then(async metadata => {
        // timesteps 응답은 total_timesteps 개수만 계약이고 실제 label 은 files 목록에서 읽어야
        // 한다. files 순회는 lab 전체 파일 집계라 비용이 크므로(명세: 화면 진입 시 1회 권장),
        // refresh 폴링에서 total 이 캐시와 같으면 기존 label 을 재사용해 순회를 생략한다.
        const previousCatalog = this.metadataCache.get(key);
        if (
          previousCatalog
          && previousCatalog.total_timesteps === metadata.total_timesteps
          && previousCatalog.timesteps.length > 0
        ) {
          const catalog: ResultFieldTimestepCatalog = {
            ...metadata,
            timesteps: previousCatalog.timesteps,
          };
          this.metadataCache.set(key, catalog);
          return catalog;
        }

        const timesteps = await listResultFieldTimestepLabels(
          resultId,
          fieldName,
          metadata.total_timesteps,
        );
        const catalog: ResultFieldTimestepCatalog = {
          ...metadata,
          timesteps,
        };
        this.metadataCache.set(key, catalog);
        return catalog;
      })
      .finally(() => {
        if (this.metadataRequests.get(key) === request) {
          this.metadataRequests.delete(key);
        }
      });
    this.metadataRequests.set(key, request);
    return request;
  }

  getContent(
    resultId: string,
    fieldName: string,
    timestep: number,
    params: GetResultFieldTimestepContentParams = {},
  ) {
    const includePieces = isElectricPotentialField(fieldName) || params.includePieces === true;
    const key = contentKey(resultId, fieldName, timestep, includePieces);
    const cachedContent = this.contentCache.get(key);
    if (cachedContent) {
      if (params.signal?.aborted) return Promise.reject(createAbortError());
      this.contentCache.delete(key);
      this.contentCache.set(key, cachedContent);
      return Promise.resolve(cachedContent);
    }

    let request = this.contentRequests.get(key);
    if (!request) {
      const controller = new AbortController();
      const nextRequest: ContentRequest = {
        controller,
        promise: Promise.resolve(null as unknown as ResultFieldTimestepContentResponse),
        consumers: new Set(),
        cancelled: false,
        settled: false,
      };
      const loadContent = isElectricPotentialField(fieldName)
        ? loadElectricPotentialContent(resultId, timestep, {
          includePieces: true,
          priority: params.priority,
          signal: controller.signal,
        })
        : getResultFieldTimestepContent(resultId, fieldName, timestep, {
          includePieces,
          priority: params.priority,
          signal: controller.signal,
        });
      nextRequest.promise = loadContent
        .then(data => {
          if (!nextRequest.cancelled) this.storeContent(key, data);
          return data;
        })
        .finally(() => {
          nextRequest.settled = true;
          if (this.contentRequests.get(key) === nextRequest) {
            this.contentRequests.delete(key);
          }
        });
      request = nextRequest;
      this.contentRequests.set(key, request);
    }

    return this.subscribe(key, request, params.signal);
  }

  clear() {
    this.metadataRequests.clear();
    this.metadataCache.clear();
    this.contentRequests.forEach(request => {
      request.cancelled = true;
      request.controller.abort();
    });
    this.contentRequests.clear();
    this.contentCache.clear();
  }

  private storeContent(key: string, data: ResultFieldTimestepContentResponse) {
    this.contentCache.delete(key);
    this.contentCache.set(key, data);

    this.trimContentCache();
  }

  private trimContentCache() {
    while (this.contentCache.size > this.maxContentEntries) {
      const oldestKey = this.contentCache.keys().next().value as string | undefined;
      if (oldestKey === undefined) break;
      this.contentCache.delete(oldestKey);
    }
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
  maxContentEntries = VTK_SHARED_CONTENT_CACHE_MAX_ENTRIES,
}: {
  children: ReactNode;
  maxContentEntries?: number;
}) {
  const cacheRef = useRef<VtkRequestCache | null>(null);
  if (cacheRef.current === null) {
    cacheRef.current = new VtkRequestCache(maxContentEntries);
  } else {
    cacheRef.current.setMaxContentEntries(maxContentEntries);
  }

  useEffect(() => {
    const cache = cacheRef.current;
    return () => cache?.clear();
  }, []);

  return (
    <VtkRequestCacheContext.Provider value={cacheRef.current}>
      {children}
    </VtkRequestCacheContext.Provider>
  );
}

export function useVtkRequestCache() {
  const sharedCache = useContext(VtkRequestCacheContext);
  const localCacheRef = useRef<VtkRequestCache | null>(null);
  if (localCacheRef.current === null) localCacheRef.current = new VtkRequestCache();

  useEffect(() => {
    if (sharedCache) return undefined;
    const localCache = localCacheRef.current;
    return () => localCache?.clear();
  }, [sharedCache]);

  return sharedCache ?? localCacheRef.current;
}
