'use client';

import { subscribeVisualizationRefresh } from './visualizationRefresh';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

import {
  type ResultFieldTimestepCatalog,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';
import { subscribeCoordinatedResultOutputs } from './resultOutputUpdateCoordinator';
import { getPhysicalTimeCatalogStore } from './physicalTimeCatalogStore';
import { vtkBackgroundLoadPolicy, VTK_AUTOMATIC_NEIGHBOR_LIMIT } from './vtkBackgroundLoadPolicy';

import {
  useVtkRequestCache,
  useVtkRequestCacheStats,
  type VtkRequestCacheStats,
} from './VtkRequestCache';
import {
  DEFAULT_VTK_CACHE_STRATEGY,
  VTK_CACHE_DEFAULT_MULTIPLIER,
  normalizeVtkCacheMultiplier,
  type VtkCacheStrategy,
} from './vtkCachePreferences';

export const VTR_PIECE_RESPONSE_TIMEOUT_MESSAGE = '렌더링 가능한 VTR piece가 없습니다.';
export const VTK_TIMESTEP_MAX_IN_FLIGHT_REQUESTS = 6;
export const VTK_TIMESTEP_RETAINED_CACHE_EXTRA = 4;

interface VtkTimestepContentIdentity {
  resultId: string;
  fieldName: string;
  timestep: number;
}

export type VtkTimestepCacheEntry =
  | { status: 'loading'; identity: VtkTimestepContentIdentity }
  | {
    status: 'ready';
    identity: VtkTimestepContentIdentity;
    data: ResultFieldTimestepContentResponse;
  }
  | {
    status: 'error';
    identity: VtkTimestepContentIdentity;
    error: unknown;
    kind: 'content' | 'piece-response';
  };

type InFlightTimestepRequest = {
  controller: AbortController;
  requestResourceVersion: number;
  requestSelectionGeneration: number;
  kind: 'current' | 'buffer';
};

interface UseVtkTimestepCacheParams {
  resultId: string | null;
  fieldName: string | null;
  initialTimestep?: number | null;
  metadataFieldName?: string | null;
  enabled?: boolean;
  cacheMultiplier?: number;
  cacheStrategy?: VtkCacheStrategy;
  maxInFlightRequests?: number;
  metadataStreamingEnabled?: boolean;
  retainedCacheExtra?: number;
  currentOnly?: boolean;
}

interface RefreshMetadataOptions {
  revalidateTimes?: boolean;
  silent?: boolean;
  refresh?: boolean;
  forceLabelRefresh?: boolean;
  refreshAfterInFlight?: boolean;
  authoritativeForResource?: boolean;
}

export interface UseVtkTimestepCacheResult {
  catalogReady: boolean;
  currentTimestep: number | null;
  setCurrentTimestep: (timestep: number) => void;
  timesteps: number[];
  totalTimesteps: number;
  firstTimestep: number | null;
  lastTimestep: number | null;
  cacheWindow: number[];
  cachedTimesteps: number[];
  cachedContents: Array<{ timestep: number; data: ResultFieldTimestepContentResponse }>;
  loadingTimesteps: number[];
  currentContent: ResultFieldTimestepContentResponse | null;
  currentEntry: VtkTimestepCacheEntry | null;
  metadataPending: boolean;
  contentPending: boolean;
  metadataError: unknown | null;
  contentError: unknown | null;
  pieceResponseError: Error | null;
  requestCacheStats: VtkRequestCacheStats;
  catalogCacheProgress: {
    completedTimesteps: number;
    totalTimesteps: number;
  };
  refreshMetadata: (options?: RefreshMetadataOptions) => Promise<void>;
  retryCurrentTimestep: () => void;
  prefetchBufferedTimesteps: () => void;
  resetCache: () => void;
}

function uniqueSortedTimesteps(timesteps: number[]): number[] {
  return Array.from(new Set(timesteps))
    .filter(timestep => Number.isFinite(timestep))
    .sort((a, b) => a - b);
}

function areTimestepArraysEqual(left: number[], right: number[]): boolean {
  return left.length === right.length
    && left.every((timestep, index) => timestep === right[index]);
}

function normalizeTotalTimesteps(totalTimesteps: number | null | undefined): number {
  if (totalTimesteps === null || totalTimesteps === undefined) return 0;
  if (!Number.isFinite(totalTimesteps)) return 0;
  return Math.max(0, Math.trunc(totalTimesteps));
}

/**
 * Returns every catalog timestep except the current frame for persistent warming.
 * The selected browser-local strategy controls which neighboring side is warmed first.
 */
export function getBackgroundTimestepOrder(
  timesteps: number[],
  currentTimestep: number | null,
  strategy: VtkCacheStrategy = DEFAULT_VTK_CACHE_STRATEGY,
): number[] {
  const catalog = uniqueSortedTimesteps(timesteps);
  if (currentTimestep === null) return catalog;

  const currentIndex = catalog.indexOf(currentTimestep);
  if (currentIndex < 0) return catalog;

  const previousTimesteps = catalog.slice(0, currentIndex).reverse();
  const nextTimesteps = catalog.slice(currentIndex + 1);

  if (strategy === 'previous-first') {
    return [...previousTimesteps, ...nextTimesteps];
  }
  if (strategy === 'alternating') {
    const alternatingTimesteps: number[] = [];
    const maximumSideLength = Math.max(previousTimesteps.length, nextTimesteps.length);
    for (let index = 0; index < maximumSideLength; index += 1) {
      const previousTimestep = previousTimesteps[index];
      const nextTimestep = nextTimesteps[index];
      if (previousTimestep !== undefined) alternatingTimesteps.push(previousTimestep);
      if (nextTimestep !== undefined) alternatingTimesteps.push(nextTimestep);
    }
    return alternatingTimesteps;
  }

  return [...nextTimesteps, ...previousTimesteps];
}

export function getPriorityTimestepWindow(
  timesteps: number[],
  center: number | null,
  multiplier = VTK_CACHE_DEFAULT_MULTIPLIER,
  strategy: VtkCacheStrategy = DEFAULT_VTK_CACHE_STRATEGY,
): number[] {
  if (center === null || !Number.isFinite(center)) return [];
  const catalog = uniqueSortedTimesteps(timesteps);
  if (!catalog.includes(center)) return [];
  const normalizedMultiplier = normalizeVtkCacheMultiplier(
    multiplier,
    VTK_CACHE_DEFAULT_MULTIPLIER,
  );

  return [
    center,
    ...getBackgroundTimestepOrder(catalog, center, strategy).slice(0, normalizedMultiplier),
  ];
}

function pickAvailableTimestep(
  timesteps: number[],
  preferred: number | null,
): number | null {
  if (timesteps.length === 0) return null;
  if (preferred !== null && timesteps.includes(preferred)) return preferred;
  return timesteps[0];
}

function sortTimestepsByDistance(timesteps: number[], center: number | null): number[] {
  if (center === null) return [...timesteps].sort((a, b) => a - b);

  return [...timesteps].sort((a, b) => {
    const distanceDelta = Math.abs(a - center) - Math.abs(b - center);
    return distanceDelta === 0 ? a - b : distanceDelta;
  });
}

/**
 * root PVTR 본문이 선언한 `<Piece ... Source="...">` 참조 개수.
 *
 * 계약상 `total_piece_files`는 "응답에 실제로 담긴 `piece_files` 개수"이며 백엔드가
 * `total_piece_files == piece_files.length`를 검증한다. 따라서 두 값을 비교해 "받지 못한
 * piece가 있는지" 판단할 수 없다. 실제로 필요한 piece 수는 root 본문만 아는 정보다.
 */
function countDeclaredPieceSources(content: string | null | undefined): number {
  if (typeof content !== 'string' || content === '') return 0;
  return (content.match(/<Piece\b[^>]*\bSource\s*=\s*"/g) ?? []).length;
}

function shouldPrefetchPiecesForEntry(
  entry: VtkTimestepCacheEntry | null,
): boolean {
  if (entry?.status !== 'ready') return false;
  const declaredPieces = countDeclaredPieceSources(entry.data.content);
  const loadedPieces = Array.isArray(entry.data.piece_files) ? entry.data.piece_files.length : 0;
  return declaredPieces > loadedPieces;
}

function isMatchingIdentity(
  entry: VtkTimestepCacheEntry | null | undefined,
  resultId: string | null,
  fieldName: string | null,
  timestep: number,
): entry is VtkTimestepCacheEntry {
  return !!entry
    && resultId !== null
    && fieldName !== null
    && entry.identity.resultId === resultId
    && entry.identity.fieldName === fieldName
    && entry.identity.timestep === timestep;
}

function areCacheMapsEqual(
  left: Record<number, VtkTimestepCacheEntry>,
  right: Record<number, VtkTimestepCacheEntry>,
): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;

  return leftKeys.every(key => left[Number(key)] === right[Number(key)]);
}

function pruneTimestepCache(
  cache: Record<number, VtkTimestepCacheEntry>,
  cacheWindow: number[],
  center: number | null,
  retainedCacheExtra: number,
): Record<number, VtkTimestepCacheEntry> {
  const cacheWindowSet = new Set(cacheWindow);
  const maxEntries = Math.max(cacheWindow.length, cacheWindow.length + retainedCacheExtra);
  const next: Record<number, VtkTimestepCacheEntry> = {};
  let nextCount = 0;

  cacheWindow.forEach(timestep => {
    const entry = cache[timestep];
    if (entry) {
      next[timestep] = entry;
      nextCount += 1;
    }
  });

  const retainedReadyTimesteps = sortTimestepsByDistance(
    Object.entries(cache)
      .filter(([timestepKey, entry]) => (
        !cacheWindowSet.has(Number(timestepKey))
        && entry.status === 'ready'
      ))
      .map(([timestepKey]) => Number(timestepKey)),
    center,
  );

  for (const timestep of retainedReadyTimesteps) {
    if (nextCount >= maxEntries) break;
    next[timestep] = cache[timestep];
    nextCount += 1;
  }

  return next;
}

export function useVtkTimestepCache({
  resultId,
  fieldName,
  initialTimestep = null,
  metadataFieldName = fieldName,
  enabled = true,
  cacheMultiplier = VTK_CACHE_DEFAULT_MULTIPLIER,
  cacheStrategy = DEFAULT_VTK_CACHE_STRATEGY,
  maxInFlightRequests = VTK_TIMESTEP_MAX_IN_FLIGHT_REQUESTS,
  metadataStreamingEnabled = false,
  retainedCacheExtra = VTK_TIMESTEP_RETAINED_CACHE_EXTRA,
  currentOnly = false,
}: UseVtkTimestepCacheParams): UseVtkTimestepCacheResult {
  const requestCache = useVtkRequestCache();
  const authEpoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const requestCacheStats = useVtkRequestCacheStats(requestCache);
  const restoredTimestep = Number.isFinite(initialTimestep) ? initialTimestep : null;
  const [currentTimestep, setCurrentTimestepState] = useState<number | null>(restoredTimestep);
  const [timesteps, setTimesteps] = useState<number[]>(
    restoredTimestep === null ? [] : [restoredTimestep],
  );
  const [totalTimesteps, setTotalTimesteps] = useState(0);
  const [firstTimestep, setFirstTimestep] = useState<number | null>(restoredTimestep);
  const [lastTimestep, setLastTimestep] = useState<number | null>(restoredTimestep);
  const [cache, setCache] = useState<Record<number, VtkTimestepCacheEntry>>({});
  const [completedCatalogCacheTimesteps, setCompletedCatalogCacheTimesteps] = useState<Set<number>>(
    () => new Set(),
  );
  useEffect(() => {
    if (resultId && fieldName) return vtkBackgroundLoadPolicy.retain(resultId, fieldName);
  }, [resultId, fieldName, authEpoch]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [metadataPending, setMetadataPending] = useState(false);
  const [metadataError, setMetadataError] = useState<unknown | null>(null);
  const [metadataStreamError, setMetadataStreamError] = useState<unknown | null>(null);
  const [bufferPrefetchTimestep, setBufferPrefetchTimestep] = useState<number | null>(null);
  const [isDocumentVisible, setIsDocumentVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  );
  const latestWindowRef = useRef<Set<number>>(new Set());
  const lastRetriedEntryRef = useRef<VtkTimestepCacheEntry | null>(null);
  const latestCacheWindowRef = useRef<number[]>([]);
  const inFlightTimestepsRef = useRef<Map<number, InFlightTimestepRequest>>(new Map());
  const currentTimestepRef = useRef<number | null>(restoredTimestep);
  const initialTimestepRef = useRef<number | null>(restoredTimestep);
  const isFirstResourceSyncRef = useRef(true);
  const resourceVersionRef = useRef(0);
  const metadataRequestSeqRef = useRef(0);
  const committedCatalogRef = useRef<{ scope: string; catalog: ResultFieldTimestepCatalog } | null>(null);
  const preferredTimestepAfterFieldChangeRef = useRef<number | null>(null);
  const previousResourceRef = useRef<{ resultId: string | null; fieldName: string | null; authEpoch: number }>({
    resultId: null,
    fieldName: null,
    authEpoch,
  });
  const currentSelectionGenerationRef = useRef(0);

  const canLoad = enabled && !!resultId && !!fieldName;

  const markCatalogTimestepCached = useCallback((timestep: number) => {
    setCompletedCatalogCacheTimesteps(previous => {
      if (previous.has(timestep)) return previous;

      const next = new Set(previous);
      next.add(timestep);
      return next;
    });
  }, []);

  const clearAbortedLoadingEntries = useCallback((abortedTimesteps: Set<number>) => {
    if (abortedTimesteps.size === 0) return;

    setCache(prev => {
      let didChange = false;
      const next = { ...prev };

      abortedTimesteps.forEach(timestep => {
        if (next[timestep]?.status === 'loading') {
          delete next[timestep];
          didChange = true;
        }
      });

      return didChange ? next : prev;
    });
  }, []);

  const prepareRequestsForCurrentFetch = useCallback((nextCurrentTimestep: number) => {
    const abortedTimesteps = new Set<number>();

    // A newly selected frame owns the network slot. Discard speculative work so
    // the requested timestep can start before the forward buffer is rebuilt.
    inFlightTimestepsRef.current.forEach((request, timestep) => {
      if (timestep === nextCurrentTimestep) {
        request.kind = 'current';
        return;
      }

      if (request.kind === 'current') {
        request.kind = 'buffer';
      }
    });

    const existingRequest = inFlightTimestepsRef.current.get(nextCurrentTimestep);
    if (existingRequest) {
      existingRequest.kind = 'current';
    }

    if (cache[nextCurrentTimestep]?.status === 'ready') {
      return;
    }

    inFlightTimestepsRef.current.forEach((request, timestep) => {
      if (timestep === nextCurrentTimestep || request.kind !== 'buffer') return;
      request.controller.abort();
      inFlightTimestepsRef.current.delete(timestep);
      abortedTimesteps.add(timestep);
    });

    clearAbortedLoadingEntries(abortedTimesteps);
  }, [
    cache,
    clearAbortedLoadingEntries,
  ]);

  const abortInFlightRequests = useCallback(() => {
    inFlightTimestepsRef.current.forEach(request => {
      request.controller.abort();
    });
    inFlightTimestepsRef.current.clear();
    latestWindowRef.current = new Set();
    latestCacheWindowRef.current = [];
  }, []);

  const resetCache = useCallback(() => {
    abortInFlightRequests();
    setCache({});
  }, [abortInFlightRequests]);

  useEffect(() => () => {
    resourceVersionRef.current += 1;
    metadataRequestSeqRef.current += 1;
    abortInFlightRequests();
  }, [abortInFlightRequests]);

  useEffect(() => {
    const previousResource = previousResourceRef.current;
    const isFirstResourceSync = isFirstResourceSyncRef.current;
    // Replaying the mount effect for the same result must keep its saved frame,
    // just like switching fields. Never carry it to another account or result.
    const shouldPreserveTimestep = (
      resultId !== null
      && fieldName !== null
      && previousResource.authEpoch === authEpoch
      && previousResource.resultId === resultId
      && previousResource.fieldName !== null
    );

    preferredTimestepAfterFieldChangeRef.current = isFirstResourceSync
      ? initialTimestepRef.current
      : shouldPreserveTimestep
        ? currentTimestepRef.current
        : null;
    const provisionalTimestep = preferredTimestepAfterFieldChangeRef.current;
    isFirstResourceSyncRef.current = false;
    currentTimestepRef.current = provisionalTimestep;
    resourceVersionRef.current += 1;
    metadataRequestSeqRef.current += 1;
    currentSelectionGenerationRef.current += 1;
    previousResourceRef.current = { resultId, fieldName, authEpoch };
    setCurrentTimestepState(provisionalTimestep);
    setTimesteps(provisionalTimestep === null ? [] : [provisionalTimestep]);
    setTotalTimesteps(0);
    setCatalogReady(false);
    setFirstTimestep(provisionalTimestep);
    setLastTimestep(provisionalTimestep);
    setMetadataError(null);
    setMetadataStreamError(null);
    setBufferPrefetchTimestep(null);
    setCompletedCatalogCacheTimesteps(new Set());
    resetCache();
  }, [fieldName, resetCache, resultId, authEpoch]);

  useEffect(() => {
    if (canLoad) return;

    resourceVersionRef.current += 1;
    metadataRequestSeqRef.current += 1;
    currentSelectionGenerationRef.current += 1;
    setMetadataPending(false);
    resetCache();
  }, [canLoad, resetCache]);

  const refreshMetadata = useCallback(async (options: RefreshMetadataOptions = {}) => {
    if (!canLoad || !resultId || !fieldName || !metadataFieldName) return;
    if (
      options.authoritativeForResource !== true
      && typeof document !== 'undefined'
      && document.visibilityState === 'hidden'
    ) return;

    if (options.revalidateTimes) getPhysicalTimeCatalogStore(resultId, metadataFieldName).invalidate();
    const requestResourceVersion = resourceVersionRef.current;
    const requestSeq = metadataRequestSeqRef.current + 1;
    metadataRequestSeqRef.current = requestSeq;
    const isCurrentResource = () => requestResourceVersion === resourceVersionRef.current && authEpoch === getAuthSessionEpoch();
    const isLatestRequest = () => (
      isCurrentResource()
      && requestSeq === metadataRequestSeqRef.current
    );
    const canApplyRequest = isLatestRequest;
    const showPending = options.silent !== true;
    if (showPending) {
      setMetadataPending(true);
      setMetadataError(null);
    }
    const applyMetadataCatalog = (
      response: ResultFieldTimestepCatalog,
    ) => {
      if (!canApplyRequest()) return;

      const scope = JSON.stringify([authEpoch, resultId, fieldName]);
      const previous = committedCatalogRef.current?.scope === scope ? committedCatalogRef.current.catalog : null;
      if (previous) {
        const keys = new Set(response.timesteps);
        const changed = previous.timesteps.filter(key => !keys.has(key) || (
          previous.fileFingerprints?.[key] !== undefined && response.fileFingerprints?.[key] !== undefined
          && previous.fileFingerprints[key] !== response.fileFingerprints[key]
        ));
        if (changed.length) {
          getPhysicalTimeCatalogStore(resultId, metadataFieldName).invalidate(changed);
          vtkBackgroundLoadPolicy.changed(resultId, fieldName, changed);
          for (const key of changed) {
            inFlightTimestepsRef.current.get(key)?.controller.abort();
            inFlightTimestepsRef.current.delete(key);
            requestCache.invalidateContent(resultId, fieldName, key, true);
          }
          const invalid = new Set(changed);
          setCache(old => Object.fromEntries(Object.entries(old).filter(([key]) => !invalid.has(Number(key)))));
        }
      }
      committedCatalogRef.current = { scope, catalog: response };

      const nextTotalTimesteps = normalizeTotalTimesteps(response.total_timesteps);
      const receivedTimesteps = uniqueSortedTimesteps(response.timesteps);
      const preferredTimestep = currentTimestepRef.current
        ?? preferredTimestepAfterFieldChangeRef.current;
      const nextCurrentTimestep = pickAvailableTimestep(receivedTimesteps, preferredTimestep);
      const nextTimesteps = (
        nextCurrentTimestep !== null && !receivedTimesteps.includes(nextCurrentTimestep)
      )
        ? uniqueSortedTimesteps([...receivedTimesteps, nextCurrentTimestep])
        : receivedTimesteps;

      setCatalogReady(true);
      vtkBackgroundLoadPolicy.reconcile(resultId, fieldName, nextTimesteps);
      setTimesteps(previous => (
        areTimestepArraysEqual(previous, nextTimesteps) ? previous : nextTimesteps
      ));
      setTotalTimesteps(nextTotalTimesteps);
      setFirstTimestep(nextTimesteps.length > 0 ? nextTimesteps[0] : null);
      setLastTimestep(nextTimesteps.length > 0 ? nextTimesteps[nextTimesteps.length - 1] : null);
      preferredTimestepAfterFieldChangeRef.current = null;
      currentTimestepRef.current = nextCurrentTimestep;
      setBufferPrefetchTimestep(null);
      setCurrentTimestepState(nextCurrentTimestep);
      setMetadataError(null);
    };
    try {
      const response = await requestCache.getTimesteps(resultId, metadataFieldName, {
        refresh: options.refresh !== false,
        forceLabelRefresh: options.forceLabelRefresh === true,
        refreshAfterInFlight: options.refreshAfterInFlight === true,
        shouldRefreshAfterInFlight: options.refreshAfterInFlight === true
          ? isCurrentResource
          : undefined,
        onProgress: partial => {
          if (!canApplyRequest()) return;
          const scope = JSON.stringify([authEpoch, resultId, fieldName]);
          // Discovery can start the first frame, but cannot commit a catalog,
          // prune old entries, or infer deletion from a refresh page.
          if (committedCatalogRef.current?.scope === scope) return;
          const labels = uniqueSortedTimesteps(partial.timesteps);
          if (labels.length === 0) return;
          const selected = currentTimestepRef.current ?? labels[0];
          currentTimestepRef.current = selected;
          setCurrentTimestepState(selected);
          setTimesteps(previous => uniqueSortedTimesteps([...previous, ...labels, selected]));
          setTotalTimesteps(normalizeTotalTimesteps(partial.total_timesteps));
        },
      });
      if (!canApplyRequest()) return;
      applyMetadataCatalog(response);
    } catch (error) {
      if (!canApplyRequest()) return;
      if (error instanceof Error && error.name === 'AbortError') return;

      setMetadataError(error);
    } finally {
      // A silent refresh may become the latest logical subscriber of the same
      // shared in-flight request that originally raised the visible pending
      // state. Whichever subscriber is latest owns closing that state.
      if (canApplyRequest()) setMetadataPending(false);
    }
  }, [canLoad, fieldName, metadataFieldName, requestCache, resultId, authEpoch]);

  useEffect(() => {
    if (!resultId) return;
    return subscribeVisualizationRefresh(resultId, () => refreshMetadata({
      refresh: true, forceLabelRefresh: true, refreshAfterInFlight: true,
      revalidateTimes: true, authoritativeForResource: true,
    }));
  }, [resultId, refreshMetadata]);

  useEffect(() => {
    if (!canLoad) return;

    void refreshMetadata({
      refresh: true,
      refreshAfterInFlight: true,
      authoritativeForResource: true,
    });

    const subscription = metadataStreamingEnabled && resultId && metadataFieldName
      ? subscribeCoordinatedResultOutputs(resultId, metadataFieldName, {
          refresh: async changes => {
            setMetadataStreamError(null);
            const changed = new Set([...changes.changed, ...changes.removed]);
            vtkBackgroundLoadPolicy.changed(resultId, metadataFieldName, [...changed]);
            for (const timestep of changed) {
              inFlightTimestepsRef.current.get(timestep)?.controller.abort();
              inFlightTimestepsRef.current.delete(timestep);
              requestCache.invalidateContent(resultId, metadataFieldName, timestep, true);
            }
            if (changed.size) setCache(previous => Object.fromEntries(Object.entries(previous)
              .filter(([timestep]) => !changed.has(Number(timestep)))));
            await refreshMetadata({ silent: true, refresh: true, forceLabelRefresh: true });
          },
          onError: setMetadataStreamError,
        })
      : null;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshMetadata({ silent: true, forceLabelRefresh: true, refreshAfterInFlight: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      subscription?.();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [canLoad, metadataFieldName, metadataStreamingEnabled, refreshMetadata, requestCache, resultId]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsDocumentVisible(document.visibilityState !== 'hidden');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const setCurrentTimestep = useCallback((timestep: number) => {
    if (!Number.isFinite(timestep) || !timesteps.includes(timestep)) return;
    const previousTimestep = currentTimestepRef.current;
    if (previousTimestep !== timestep) {
      currentSelectionGenerationRef.current += 1;
      if (cache[timestep]?.status === 'ready') {
        requestCache.recordDemandHit();
      }
    }

    if (resultId && fieldName) {
      requestCache.promoteContent(resultId, fieldName, timestep, true, 'current');
    }

    if (previousTimestep !== timestep && cache[timestep]?.status === 'error') {
      setCache(previous => { const next = { ...previous }; delete next[timestep]; return next; });
    }
    prepareRequestsForCurrentFetch(timestep);
    setBufferPrefetchTimestep(null);
    currentTimestepRef.current = timestep;
    setCurrentTimestepState(timestep);
  }, [
    cache,
    fieldName,
    prepareRequestsForCurrentFetch,
    requestCache,
    resultId,
    timesteps,
  ]);

  const retryCurrentTimestep = useCallback(() => {
    const timestep = currentTimestepRef.current;
    if (timestep === null || !resultId || !fieldName) return;

    const entry = cache[timestep];
    if (
      entry?.status !== 'error'
      || !isMatchingIdentity(entry, resultId, fieldName, timestep)
    ) return;

    // React may not have committed the loading state before a second click arrives.
    if (lastRetriedEntryRef.current === entry) return;
    lastRetriedEntryRef.current = entry;

    currentSelectionGenerationRef.current += 1;
    const inFlightRequest = inFlightTimestepsRef.current.get(timestep);
    if (inFlightRequest) {
      inFlightRequest.controller.abort();
      inFlightTimestepsRef.current.delete(timestep);
    }
    prepareRequestsForCurrentFetch(timestep);
    getPhysicalTimeCatalogStore(resultId, fieldName).invalidate([timestep]);
    // Failed content is already evicted. Keep another consumer's recovery request alive.
    setBufferPrefetchTimestep(null);
    setCache(previous => {
      const current = previous[timestep];
      if (
        current?.status !== 'error'
        || !isMatchingIdentity(current, resultId, fieldName, timestep)
      ) return previous;

      const next = { ...previous };
      delete next[timestep];
      return next;
    });
  }, [cache, fieldName, prepareRequestsForCurrentFetch, resultId]);

  const prefetchBufferedTimesteps = useCallback(() => {
    if (currentOnly) return;
    const timestep = currentTimestepRef.current;
    if (timestep === null) return;

    setBufferPrefetchTimestep(previous => (
      previous === timestep ? previous : timestep
    ));
  }, [currentOnly]);

  const cacheWindow = useMemo(
    () => currentOnly
      ? (currentTimestep === null ? [] : [currentTimestep])
      : getPriorityTimestepWindow(
        timesteps,
        currentTimestep,
        cacheMultiplier,
        cacheStrategy,
      ),
    [
      cacheMultiplier,
      cacheStrategy,
      currentOnly,
      currentTimestep,
      timesteps,
    ],
  );
  const cacheWindowSet = useMemo(() => new Set(cacheWindow), [cacheWindow]);

  useEffect(() => {
    if (!canLoad || !resultId || !fieldName || cacheWindow.length === 0) {
      if (
        Object.keys(cache).length > 0
        || inFlightTimestepsRef.current.size > 0
        || latestCacheWindowRef.current.length > 0
      ) {
        resetCache();
      }
      return;
    }

    const latestWindow = new Set(cacheWindow);
    const automaticWindow = new Set(getBackgroundTimestepOrder(timesteps, currentTimestep, cacheStrategy)
      .slice(0, VTK_AUTOMATIC_NEIGHBOR_LIMIT));
    latestWindowRef.current = latestWindow;
    latestCacheWindowRef.current = cacheWindow;

    const abortedBufferTimesteps = new Set<number>();
    inFlightTimestepsRef.current.forEach((request, timestep) => {
      if (request.kind === 'current' || (automaticWindow.has(timestep) && isDocumentVisible)) return;
      request.controller.abort();
      inFlightTimestepsRef.current.delete(timestep);
      abortedBufferTimesteps.add(timestep);
    });
    clearAbortedLoadingEntries(abortedBufferTimesteps);

    const currentWindowTimestep = (
      currentTimestep !== null && latestWindow.has(currentTimestep)
    ) ? currentTimestep : null;
    const currentWindowEntry = currentWindowTimestep === null
      ? null
      : isMatchingIdentity(
        cache[currentWindowTimestep],
        resultId,
        fieldName,
        currentWindowTimestep,
      )
        ? cache[currentWindowTimestep]
        : null;
    const shouldFetchCurrentTimestep = (
      currentWindowTimestep !== null
      && currentWindowEntry === null
      && !inFlightTimestepsRef.current.has(currentWindowTimestep)
    );
    const canFetchBufferTimesteps = (
      !currentOnly && catalogReady && !metadataPending && isDocumentVisible
      && requestCache.canPersistMoreContent()
      && currentWindowTimestep !== null
      && currentWindowEntry?.status === 'ready'
      && bufferPrefetchTimestep === currentWindowTimestep
    );
    const availableRequestSlots = Math.max(
      0,
      Math.max(1, maxInFlightRequests)
        - inFlightTimestepsRef.current.size
        - (shouldFetchCurrentTimestep ? 1 : 0),
    );
    const bufferTimestepsToFetch = canFetchBufferTimesteps
      ? getBackgroundTimestepOrder(timesteps, currentWindowTimestep, cacheStrategy).slice(0, VTK_AUTOMATIC_NEIGHBOR_LIMIT).filter(timestep => (
          timestep !== currentWindowTimestep
          && !isMatchingIdentity(cache[timestep], resultId, fieldName, timestep)
          && !inFlightTimestepsRef.current.has(timestep)
          && vtkBackgroundLoadPolicy.canStart(resultId, fieldName, timestep)
        )).slice(0, availableRequestSlots)
      : [];
    const timestepsToFetch = [
      ...(shouldFetchCurrentTimestep && currentWindowTimestep !== null
        ? [currentWindowTimestep]
        : []),
      ...bufferTimestepsToFetch,
    ];
    const timestepsToMarkLoading = new Set(timestepsToFetch);

    setCache(prev => {
      const next: Record<number, VtkTimestepCacheEntry> = { ...prev };

      cacheWindow.forEach(timestep => {
        const entry = prev[timestep];
        if (isMatchingIdentity(entry, resultId, fieldName, timestep)) {
          next[timestep] = entry;
          return;
        }

        if (timestepsToMarkLoading.has(timestep)) {
          next[timestep] = {
            status: 'loading',
            identity: { resultId, fieldName, timestep },
          };
        } else {
          delete next[timestep];
        }
      });

      const prunedCache = pruneTimestepCache(
        next,
        cacheWindow,
        currentWindowTimestep,
        retainedCacheExtra,
      );

      return areCacheMapsEqual(prev, prunedCache) ? prev : prunedCache;
    });

    timestepsToFetch.forEach(timestep => {
      const requestResourceVersion = resourceVersionRef.current;
      const requestSelectionGeneration = currentSelectionGenerationRef.current;
      const requestKind = timestep === currentWindowTimestep ? 'current' : 'buffer';
      const controller = new AbortController();
      const identity: VtkTimestepContentIdentity = { resultId, fieldName, timestep };
      inFlightTimestepsRef.current.set(timestep, {
        controller,
        requestResourceVersion,
        requestSelectionGeneration,
        kind: requestKind,
      });

      void requestCache.getContent(resultId, fieldName, timestep, {
        cachePriority: requestKind === 'current' ? 'current' : 'window',
        includePieces: true,
        priority: requestKind === 'current' ? 'high' : 'low',
        signal: controller.signal,
      })
        .then(data => {
          if (controller.signal.aborted || requestResourceVersion !== resourceVersionRef.current) return;
          if (latestCacheWindowRef.current.length === 0) return;

          // 도착한 content 는 (resultId, field, timestep) 기준으로 불변이라 그 사이 사용자가
          // 다른 timestep 을 선택했어도 캐시에 저장하는 것이 항상 안전하다. selection generation
          // 은 "지금 current 인 frame 에 대한 후속 piece 요청"에만 적용한다. 저장까지 막으면
          // 프리페치해 둔 frame 이 이동 직후 전부 버려져 forward buffer가 무력해진다.
          const isSelectionStale = requestSelectionGeneration !== currentSelectionGenerationRef.current;

          if (shouldPrefetchPiecesForEntry({ status: 'ready', identity, data })) {
            const pieceError = new Error(VTR_PIECE_RESPONSE_TIMEOUT_MESSAGE);
            requestCache.invalidateContent(resultId, fieldName, timestep, true);
            setCache(prev => {
              if (!latestWindowRef.current.has(timestep)) return prev;
              const prunedCache = pruneTimestepCache({
                ...prev,
                [timestep]: {
                  status: 'error',
                  identity,
                  error: pieceError,
                  kind: 'piece-response',
                },
              }, latestCacheWindowRef.current, currentTimestepRef.current, retainedCacheExtra);

              return areCacheMapsEqual(prev, prunedCache) ? prev : prunedCache;
            });
            return;
          }

          if (!isSelectionStale && requestKind === 'current') {
            setBufferPrefetchTimestep(timestep);
          }
          setCache(prev => {
            const prunedCache = pruneTimestepCache({
              ...prev,
              [timestep]: { status: 'ready', identity, data },
            }, latestCacheWindowRef.current, currentTimestepRef.current, retainedCacheExtra);

            return areCacheMapsEqual(prev, prunedCache) ? prev : prunedCache;
          });
        })
        .catch(error => {
          if (controller.signal.aborted) return;
          if (requestResourceVersion !== resourceVersionRef.current) return;
          if (error instanceof Error && error.name === 'AbortError') {
            clearAbortedLoadingEntries(new Set([timestep]));
            return;
          }

          setCache(prev => {
            if (!latestWindowRef.current.has(timestep)) return prev;
            const existingEntry = prev[timestep];
            if (
              existingEntry?.status === 'ready'
              && isMatchingIdentity(existingEntry, resultId, fieldName, timestep)
            ) return prev;

            const prunedCache = pruneTimestepCache({
              ...prev,
              [timestep]: {
                status: 'error',
                identity,
                error,
                kind: 'content',
              },
            }, latestCacheWindowRef.current, currentTimestepRef.current, retainedCacheExtra);

            return areCacheMapsEqual(prev, prunedCache) ? prev : prunedCache;
          });
        })
        .finally(() => {
          const currentRequest = inFlightTimestepsRef.current.get(timestep);
          if (
            currentRequest?.requestResourceVersion === requestResourceVersion
            && currentRequest.requestSelectionGeneration === requestSelectionGeneration
            && currentRequest.controller === controller
          ) {
            inFlightTimestepsRef.current.delete(timestep);
          }
        });
    });
  }, [
    bufferPrefetchTimestep,
    catalogReady,
    currentOnly,
    metadataPending,
    isDocumentVisible,
    cacheStrategy,
    timesteps,
    cache,
    cacheWindow,
    canLoad,
    clearAbortedLoadingEntries,
    currentTimestep,
    fieldName,
    maxInFlightRequests,
    resetCache,
    resultId,
    retainedCacheExtra,
    requestCache,
  ]);

  const currentEntryCandidate = currentTimestep === null ? null : cache[currentTimestep] ?? null;
  const currentEntry = currentTimestep !== null && isMatchingIdentity(
    currentEntryCandidate,
    resultId,
    fieldName,
    currentTimestep,
  )
    ? currentEntryCandidate
    : null;
  const currentContent = currentEntry?.status === 'ready' ? currentEntry.data : null;
  const contentError = currentEntry?.status === 'error' ? currentEntry.error : null;
  const pieceResponseError = currentEntry?.status === 'error'
    && currentEntry.kind === 'piece-response'
    && currentEntry.error instanceof Error
    ? currentEntry.error
    : null;

  useEffect(() => {
    setCompletedCatalogCacheTimesteps(previous => {
      const catalog = new Set(timesteps);
      const next = new Set(Array.from(previous).filter(timestep => catalog.has(timestep)));
      return next.size === previous.size ? previous : next;
    });
  }, [timesteps, resultId, fieldName]);

  useEffect(() => {
    const readyTimesteps = Object.entries(cache)
      .filter(([timestep, entry]) => (
        entry.status === 'ready'
        && isMatchingIdentity(entry, resultId, fieldName, Number(timestep))
      ))
      .map(([timestep]) => Number(timestep));
    if (readyTimesteps.length === 0) return;

    setCompletedCatalogCacheTimesteps(previous => {
      const next = new Set(previous);
      readyTimesteps.forEach(timestep => next.add(timestep));
      return next.size === previous.size ? previous : next;
    });
  }, [cache, fieldName, resultId]);

  useEffect(() => {
    if (
      currentOnly
      || !canLoad
      || !catalogReady
      || !resultId
      || !fieldName
      || currentTimestep === null
      || currentEntry?.status !== 'ready'
      || metadataPending
      || !requestCacheStats.persistentReady
      || !requestCacheStats.persistentAvailable
      || !isDocumentVisible
    ) {
      return undefined;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    const candidates = getBackgroundTimestepOrder(
      timesteps,
      currentTimestep,
      cacheStrategy,
    );

    const warmCatalogTimesteps = async () => {
      for (const timestep of candidates) {
        if (cancelled || !requestCache.canPersistMoreContent()
          || !vtkBackgroundLoadPolicy.canContinue(resultId, fieldName)) {
          break;
        }

        const hasCachedContent = await requestCache.hasContentAsync(
          resultId,
          fieldName,
          timestep,
          true,
        );
        if (cancelled) break;
        if (hasCachedContent) {
          markCatalogTimestepCached(timestep);
          continue;
        }

        if (!vtkBackgroundLoadPolicy.canStart(resultId, fieldName, timestep)) continue;
        const controller = new AbortController();
        activeController = controller;
        try {
          await requestCache.getContent(resultId, fieldName, timestep, {
            cachePriority: 'background',
            includePieces: true,
            priority: 'low',
            signal: controller.signal,
          });
          if (!cancelled) markCatalogTimestepCached(timestep);
        } catch {
          if (!controller.signal.aborted) {
            // Preserve failure history; do not walk the rest of the catalog after failure.
            break;
          }
        } finally {
          if (activeController === controller) activeController = null;
        }
      }
    };

    void warmCatalogTimesteps();

    return () => {
      cancelled = true;
      activeController?.abort();
    };
  }, [
    canLoad,
    cacheStrategy,
    currentOnly,
    catalogReady,
    currentEntry?.status,
    currentTimestep,
    fieldName,
    isDocumentVisible,
    metadataPending,
    markCatalogTimestepCached,
    requestCache,
    requestCacheStats.persistentAvailable,
    requestCacheStats.persistentReady,
    resultId,
    timesteps,
  ]);
  const cachedTimesteps = useMemo(
    () => Object.entries(cache)
      .filter(([timestep, entry]) => (
        cacheWindowSet.has(Number(timestep))
        && entry.status === 'ready'
        && isMatchingIdentity(entry, resultId, fieldName, Number(timestep))
      ))
      .map(([timestep]) => Number(timestep))
      .sort((a, b) => a - b),
    [cache, cacheWindowSet, fieldName, resultId],
  );
  const cachedContents = useMemo(
    () => Object.entries(cache)
      .filter(([timestep, entry]) => (
        cacheWindowSet.has(Number(timestep))
        && entry.status === 'ready'
        && isMatchingIdentity(entry, resultId, fieldName, Number(timestep))
      ))
      .map(([timestep, entry]) => ({
        timestep: Number(timestep),
        data: entry.status === 'ready' ? entry.data : null,
      }))
      .filter((entry): entry is { timestep: number; data: ResultFieldTimestepContentResponse } => (
        entry.data !== null
      ))
      .sort((a, b) => a.timestep - b.timestep),
    [cache, cacheWindowSet, fieldName, resultId],
  );
  const loadingTimesteps = useMemo(
    () => Object.entries(cache)
      .filter(([timestep, entry]) => (
        cacheWindowSet.has(Number(timestep))
        && entry.status === 'loading'
        && isMatchingIdentity(entry, resultId, fieldName, Number(timestep))
      ))
      .map(([timestep]) => Number(timestep))
      .sort((a, b) => a - b),
    [cache, cacheWindowSet, fieldName, resultId],
  );
  const contentPending = currentEntry?.status === 'loading' || loadingTimesteps.length > 0;
  const completedCatalogCacheTimestepCount = timesteps.reduce(
    (count, timestep) => count + (completedCatalogCacheTimesteps.has(timestep) ? 1 : 0),
    0,
  );

  return {
    catalogReady,
    currentTimestep,
    setCurrentTimestep,
    timesteps,
    totalTimesteps,
    firstTimestep,
    lastTimestep,
    cacheWindow,
    cachedTimesteps,
    cachedContents,
    loadingTimesteps,
    currentContent,
    currentEntry,
    metadataPending,
    contentPending,
    metadataError: metadataError ?? (
      canLoad && metadataStreamingEnabled ? metadataStreamError : null
    ),
    contentError,
    pieceResponseError,
    requestCacheStats,
    catalogCacheProgress: {
      completedTimesteps: completedCatalogCacheTimestepCount,
      totalTimesteps: timesteps.length,
    },
    refreshMetadata,
    retryCurrentTimestep,
    prefetchBufferedTimesteps,
    resetCache,
  };
}
