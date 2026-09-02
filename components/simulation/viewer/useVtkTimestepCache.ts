'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  type ResultFieldTimestepCatalog,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';
import { subscribeResultEvents } from '@/lib/api/resourceEvents';

import {
  useVtkRequestCache,
  useVtkRequestCacheStats,
  type VtkRequestCacheStats,
} from './VtkRequestCache';
import {
  VTK_CACHE_DEFAULT_MULTIPLIER,
  normalizeVtkCacheMultiplier,
} from './vtkCachePreferences';

export const VTR_PIECE_RESPONSE_TIMEOUT_MESSAGE = '렌더링 가능한 VTR piece가 없습니다.';
export const VTK_TIMESTEP_MAX_IN_FLIGHT_REQUESTS = 6;
export const VTK_TIMESTEP_RETAINED_CACHE_EXTRA = 4;

type TimestepTraversalDirection = -1 | 0 | 1;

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
  cacheInterval?: number;
  maxInFlightRequests?: number;
  metadataStreamingEnabled?: boolean;
  retainedCacheExtra?: number;
  currentOnly?: boolean;
}

interface RefreshMetadataOptions {
  silent?: boolean;
  refresh?: boolean;
  forceLabelRefresh?: boolean;
  refreshAfterInFlight?: boolean;
  authoritativeForResource?: boolean;
}

export interface UseVtkTimestepCacheResult {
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

export function getSlidingTimestepWindow(
  timesteps: number[],
  center: number | null,
  multiplier = VTK_CACHE_DEFAULT_MULTIPLIER,
  interval = 1,
): number[] {
  if (center === null || !Number.isFinite(center)) return [];
  const normalizedMultiplier = normalizeVtkCacheMultiplier(
    multiplier,
    VTK_CACHE_DEFAULT_MULTIPLIER,
  );
  const normalizedInterval = Number.isFinite(interval)
    ? Math.max(1, Math.trunc(interval))
    : 1;
  const catalog = uniqueSortedTimesteps(timesteps);
  const centerIndex = catalog.indexOf(center);
  if (centerIndex < 0) return [];

  const windowIndices = [centerIndex];
  for (let step = 1; step <= normalizedMultiplier; step += 1) {
    const index = centerIndex - step * normalizedInterval;
    if (index < 0) break;
    windowIndices.push(index);
  }
  for (let step = 1; step <= normalizedMultiplier; step += 1) {
    const index = centerIndex + step * normalizedInterval;
    if (index >= catalog.length) break;
    windowIndices.push(index);
  }

  return windowIndices
    .sort((left, right) => left - right)
    .map(index => catalog[index]);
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

function sortTimestepsByIndexDistance(
  timesteps: number[],
  center: number,
  direction: TimestepTraversalDirection = 0,
): number[] {
  const catalog = uniqueSortedTimesteps(timesteps);
  const centerIndex = catalog.indexOf(center);
  if (centerIndex < 0) return catalog;

  return catalog
    .map((timestep, index) => ({ timestep, distance: Math.abs(index - centerIndex), index }))
    .filter(entry => entry.timestep !== center)
    .sort((left, right) => (
      left.distance - right.distance
      || getTraversalPenalty(left.timestep, center, direction)
        - getTraversalPenalty(right.timestep, center, direction)
      || left.index - right.index
    ))
    .map(entry => entry.timestep);
}

function getTraversalPenalty(
  timestep: number,
  center: number,
  direction: TimestepTraversalDirection,
): number {
  if (direction === 0 || timestep === center) return 0;

  const delta = timestep - center;
  const candidateDirection = delta > 0 ? 1 : -1;
  return candidateDirection === direction ? 0 : 1;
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
  cacheInterval = 1,
  maxInFlightRequests = VTK_TIMESTEP_MAX_IN_FLIGHT_REQUESTS,
  metadataStreamingEnabled = false,
  retainedCacheExtra = VTK_TIMESTEP_RETAINED_CACHE_EXTRA,
  currentOnly = false,
}: UseVtkTimestepCacheParams): UseVtkTimestepCacheResult {
  const requestCache = useVtkRequestCache();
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
  const [metadataPending, setMetadataPending] = useState(false);
  const [metadataError, setMetadataError] = useState<unknown | null>(null);
  const [metadataStreamError, setMetadataStreamError] = useState<unknown | null>(null);
  const [bufferPrefetchTimestep, setBufferPrefetchTimestep] = useState<number | null>(null);
  const [traversalDirection, setTraversalDirection] = useState<TimestepTraversalDirection>(0);
  const latestWindowRef = useRef<Set<number>>(new Set());
  const latestCacheWindowRef = useRef<number[]>([]);
  const inFlightTimestepsRef = useRef<Map<number, InFlightTimestepRequest>>(new Map());
  const currentTimestepRef = useRef<number | null>(restoredTimestep);
  const initialTimestepRef = useRef<number | null>(restoredTimestep);
  const isFirstResourceSyncRef = useRef(true);
  const resourceVersionRef = useRef(0);
  const metadataRequestSeqRef = useRef(0);
  const preferredTimestepAfterFieldChangeRef = useRef<number | null>(null);
  const previousResourceRef = useRef<{ resultId: string | null; fieldName: string | null }>({
    resultId: null,
    fieldName: null,
  });
  const currentSelectionGenerationRef = useRef(0);

  const canLoad = enabled && !!resultId && !!fieldName;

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

    // 이전 current 요청은 취소하지 않고 buffer 로 강등한다. 여기서 전부 취소하면 타임스텝을
    // 옮길 때마다 프리페치 버퍼가 폐기돼 sliding window 캐시가 무력해진다. 창을 벗어난 요청은
    // cacheWindow effect 가, 동시 요청 한도 초과분은 아래 용량 로직이 취소한다.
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
      return;
    }

    if (cache[nextCurrentTimestep]?.status === 'ready') {
      return;
    }

    const requestLimit = Math.max(1, maxInFlightRequests);
    const requestsToAbortCount = Math.max(
      0,
      inFlightTimestepsRef.current.size - requestLimit + 1,
    );
    if (requestsToAbortCount === 0) return;

    const bufferTimestepSet = new Set(
      Array.from(inFlightTimestepsRef.current.entries())
        .filter(([, request]) => request.kind === 'buffer')
        .map(([timestep]) => timestep),
    );
    const abortCandidates = sortTimestepsByIndexDistance(
      timesteps,
      nextCurrentTimestep,
      traversalDirection,
    ).filter(timestep => bufferTimestepSet.has(timestep)).reverse();

    abortCandidates.slice(0, requestsToAbortCount).forEach(timestep => {
      const request = inFlightTimestepsRef.current.get(timestep);
      if (!request) return;
      request.controller.abort();
      inFlightTimestepsRef.current.delete(timestep);
      abortedTimesteps.add(timestep);
    });

    clearAbortedLoadingEntries(abortedTimesteps);
  }, [
    cache,
    clearAbortedLoadingEntries,
    maxInFlightRequests,
    timesteps,
    traversalDirection,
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
    const shouldPreserveTimestep = (
      resultId !== null
      && fieldName !== null
      && previousResource.resultId === resultId
      && previousResource.fieldName !== fieldName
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
    previousResourceRef.current = { resultId, fieldName };
    setCurrentTimestepState(provisionalTimestep);
    setTimesteps(provisionalTimestep === null ? [] : [provisionalTimestep]);
    setTotalTimesteps(0);
    setFirstTimestep(provisionalTimestep);
    setLastTimestep(provisionalTimestep);
    setMetadataError(null);
    setMetadataStreamError(null);
    setBufferPrefetchTimestep(null);
    setTraversalDirection(0);
    resetCache();
  }, [fieldName, resetCache, resultId]);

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

    const requestResourceVersion = resourceVersionRef.current;
    const requestSeq = metadataRequestSeqRef.current + 1;
    metadataRequestSeqRef.current = requestSeq;
    const isCurrentResource = () => requestResourceVersion === resourceVersionRef.current;
    const isLatestRequest = () => (
      isCurrentResource()
      && requestSeq === metadataRequestSeqRef.current
    );
    const canApplyRequest = options.authoritativeForResource === true
      ? isCurrentResource
      : isLatestRequest;
    const showPending = options.silent !== true;
    if (showPending) {
      setMetadataPending(true);
      setMetadataError(null);
    }
    const applyMetadataCatalog = (
      response: ResultFieldTimestepCatalog,
      isComplete: boolean,
    ) => {
      if (!canApplyRequest()) return;

      const nextTotalTimesteps = normalizeTotalTimesteps(response.total_timesteps);
      const receivedTimesteps = uniqueSortedTimesteps(response.timesteps);
      const preferredTimestep = preferredTimestepAfterFieldChangeRef.current
        ?? currentTimestepRef.current;
      // A files page is only a partial view of the real timestep catalog. Do
      // not promote its first label to the active frame: page ordering may put
      // timestep 1 (or a much later label) ahead of timestep 0. Keeping the
      // selection null leaves the Ground Plane in a pre-timestep state until
      // the complete, sorted catalog can select its actual first label.
      const nextCurrentTimestep = preferredTimestep !== null
        ? isComplete
          ? pickAvailableTimestep(receivedTimesteps, preferredTimestep)
          : preferredTimestep
        : isComplete
          ? pickAvailableTimestep(receivedTimesteps, null)
          : null;
      const nextTimesteps = (
        nextCurrentTimestep !== null && !receivedTimesteps.includes(nextCurrentTimestep)
      )
        ? uniqueSortedTimesteps([...receivedTimesteps, nextCurrentTimestep])
        : receivedTimesteps;

      setTimesteps(previous => (
        areTimestepArraysEqual(previous, nextTimesteps) ? previous : nextTimesteps
      ));
      setTotalTimesteps(nextTotalTimesteps);
      setFirstTimestep(nextTimesteps.length > 0 ? nextTimesteps[0] : null);
      setLastTimestep(nextTimesteps.length > 0 ? nextTimesteps[nextTimesteps.length - 1] : null);
      if (isComplete) preferredTimestepAfterFieldChangeRef.current = null;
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
        onProgress: partialCatalog => applyMetadataCatalog(partialCatalog, false),
      });
      if (!canApplyRequest()) return;
      applyMetadataCatalog(response, true);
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
  }, [canLoad, fieldName, metadataFieldName, requestCache, resultId]);

  useEffect(() => {
    if (!canLoad) return;

    void refreshMetadata({
      refresh: true,
      refreshAfterInFlight: true,
      authoritativeForResource: true,
    });

    const subscription = metadataStreamingEnabled && resultId && metadataFieldName
      ? subscribeResultEvents(resultId, {
          channels: ['outputs'],
          fields: [metadataFieldName],
          onEvent: event => {
            if (event.type === 'error') {
              setMetadataStreamError(event.data);
              return;
            }
            if (event.type === 'heartbeat' || event.channel !== 'outputs') return;

            setMetadataStreamError(null);
            void refreshMetadata({
              silent: true,
              refresh: true,
              forceLabelRefresh: true,
              refreshAfterInFlight: true,
              authoritativeForResource: true,
            });
          },
          onConnectionStateChange: snapshot => {
            if (snapshot.state === 'open') setMetadataStreamError(null);
          },
          onError: setMetadataStreamError,
        })
      : null;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshMetadata({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      subscription?.cleanup();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [canLoad, metadataFieldName, metadataStreamingEnabled, refreshMetadata, resultId]);

  const setCurrentTimestep = useCallback((timestep: number) => {
    if (!Number.isFinite(timestep) || !timesteps.includes(timestep)) return;
    const previousTimestep = currentTimestepRef.current;
    if (previousTimestep !== null && previousTimestep !== timestep) {
      const nextDirection = timestep > previousTimestep ? 1 : -1;
      setTraversalDirection(nextDirection);
    }
    if (previousTimestep !== timestep) {
      currentSelectionGenerationRef.current += 1;
      if (cache[timestep]?.status === 'ready') {
        requestCache.recordDemandHit();
      }
    }

    if (resultId && fieldName) {
      requestCache.promoteContent(resultId, fieldName, timestep, true, 'current');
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

    currentSelectionGenerationRef.current += 1;
    const inFlightRequest = inFlightTimestepsRef.current.get(timestep);
    if (inFlightRequest) {
      inFlightRequest.controller.abort();
      inFlightTimestepsRef.current.delete(timestep);
    }
    prepareRequestsForCurrentFetch(timestep);
    requestCache.invalidateContent(resultId, fieldName, timestep, true);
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
  }, [cache, fieldName, prepareRequestsForCurrentFetch, requestCache, resultId]);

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
      : getSlidingTimestepWindow(
        timesteps,
        currentTimestep,
        cacheMultiplier,
        cacheInterval,
      ),
    [
      cacheInterval,
      cacheMultiplier,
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
    latestWindowRef.current = latestWindow;
    latestCacheWindowRef.current = cacheWindow;

    const abortedBufferTimesteps = new Set<number>();
    inFlightTimestepsRef.current.forEach((request, timestep) => {
      if (request.kind === 'current' || latestWindow.has(timestep)) return;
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
      currentWindowTimestep !== null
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
      ? sortTimestepsByIndexDistance(
        cacheWindow,
        currentWindowTimestep,
        traversalDirection,
      ).filter(timestep => (
          timestep !== currentWindowTimestep
          && !isMatchingIdentity(cache[timestep], resultId, fieldName, timestep)
          && !inFlightTimestepsRef.current.has(timestep)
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
          if (requestResourceVersion !== resourceVersionRef.current) return;
          if (latestCacheWindowRef.current.length === 0) return;

          // 도착한 content 는 (resultId, field, timestep) 기준으로 불변이라 그 사이 사용자가
          // 다른 timestep 을 선택했어도 캐시에 저장하는 것이 항상 안전하다. selection generation
          // 은 "지금 current 인 frame 에 대한 후속 piece 요청"에만 적용한다. 저장까지 막으면
          // 프리페치해 둔 frame 이 이동 직후 전부 버려져 sliding window 캐시가 무력해진다.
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
    traversalDirection,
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

  // Keep navigation-responsive frames ahead of whole-catalog persistence. The
  // second phase must not consume network capacity until every window entry is ready.
  const isPrimaryCacheWindowReady = cacheWindow.length > 0 && cacheWindow.every(timestep => {
    const entry = cache[timestep];
    return entry?.status === 'ready'
      && isMatchingIdentity(entry, resultId, fieldName, timestep);
  });

  useEffect(() => {
    if (
      currentOnly
      || !canLoad
      || !resultId
      || !fieldName
      || currentTimestep === null
      || currentEntry?.status !== 'ready'
      || metadataPending
      || !isPrimaryCacheWindowReady
      || !requestCacheStats.persistentReady
      || !requestCacheStats.persistentAvailable
      || requestCacheStats.persistentCapacityReached
      || (typeof document !== 'undefined' && document.visibilityState === 'hidden')
    ) {
      return undefined;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    const candidates = sortTimestepsByIndexDistance(
      timesteps,
      currentTimestep,
      traversalDirection,
    )
      .filter(timestep => !cacheWindowSet.has(timestep));

    const warmAdjacentTimesteps = async () => {
      for (const timestep of candidates) {
        if (cancelled || !requestCache.canPersistMoreContent()) {
          break;
        }

        const hasCachedContent = await requestCache.hasContentAsync(
          resultId,
          fieldName,
          timestep,
          true,
        );
        if (cancelled) break;
        if (hasCachedContent) continue;

        const controller = new AbortController();
        activeController = controller;
        try {
          await requestCache.getContent(resultId, fieldName, timestep, {
            cachePriority: 'background',
            includePieces: true,
            priority: 'low',
            signal: controller.signal,
          });
        } catch {
          if (!controller.signal.aborted) {
            // Persistent warming is best-effort. Demand loading owns user-facing errors.
            continue;
          }
        } finally {
          if (activeController === controller) activeController = null;
        }
      }
    };

    void warmAdjacentTimesteps();

    return () => {
      cancelled = true;
      activeController?.abort();
    };
  }, [
    canLoad,
    cacheWindowSet,
    currentOnly,
    currentEntry?.status,
    currentTimestep,
    fieldName,
    isPrimaryCacheWindowReady,
    metadataPending,
    requestCache,
    requestCacheStats.persistentAvailable,
    requestCacheStats.persistentCapacityReached,
    requestCacheStats.persistentReady,
    resultId,
    timesteps,
    traversalDirection,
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

  return {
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
    refreshMetadata,
    retryCurrentTimestep,
    prefetchBufferedTimesteps,
    resetCache,
  };
}
