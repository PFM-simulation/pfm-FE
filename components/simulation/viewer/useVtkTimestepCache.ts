'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  type ResultFieldTimestepCatalog,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';

import {
  useVtkRequestCache,
  useVtkRequestCacheStats,
  type VtkRequestCacheStats,
} from './VtkRequestCache';
import {
  VTK_CACHE_DEFAULT_MULTIPLIER,
  normalizeVtkCacheMultiplier,
} from './vtkCachePreferences';

export const VTK_TIMESTEP_METADATA_POLL_MS = 10_000;
export const VTR_PIECE_RESPONSE_TIMEOUT_MESSAGE = '렌더링 가능한 VTR piece가 없습니다.';
export const VTK_TIMESTEP_MAX_IN_FLIGHT_REQUESTS = 6;
export const VTK_TIMESTEP_RETAINED_CACHE_EXTRA = 4;

type TimestepTraversalDirection = -1 | 0 | 1;

export type VtkTimestepCacheEntry =
  | { status: 'loading' }
  | { status: 'ready'; data: ResultFieldTimestepContentResponse }
  | { status: 'error'; error: unknown };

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
  metadataPollMs?: number;
  retainedCacheExtra?: number;
  currentOnly?: boolean;
}

interface RefreshMetadataOptions {
  silent?: boolean;
  refresh?: boolean;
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

function sortTimestepsByIndexDistance(timesteps: number[], center: number): number[] {
  const catalog = uniqueSortedTimesteps(timesteps);
  const centerIndex = catalog.indexOf(center);
  if (centerIndex < 0) return catalog;

  return catalog
    .map((timestep, index) => ({ timestep, distance: Math.abs(index - centerIndex), index }))
    .filter(entry => entry.timestep !== center)
    .sort((left, right) => left.distance - right.distance || left.index - right.index)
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

function sortTimestepsByTraversalPriority(
  timesteps: number[],
  center: number | null,
  direction: TimestepTraversalDirection,
): number[] {
  if (center === null) return [...timesteps].sort((a, b) => a - b);

  return [...timesteps].sort((left, right) => {
    const distanceDelta = Math.abs(left - center) - Math.abs(right - center);
    if (distanceDelta !== 0) {
      return distanceDelta;
    }

    const traversalDelta = getTraversalPenalty(left, center, direction)
      - getTraversalPenalty(right, center, direction);
    if (traversalDelta !== 0) {
      return traversalDelta;
    }

    return left - right;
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
  metadataPollMs = VTK_TIMESTEP_METADATA_POLL_MS,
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
  const [contentError, setContentError] = useState<unknown | null>(null);
  const [pieceResponseError, setPieceResponseError] = useState<Error | null>(null);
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

    const abortCandidates = sortTimestepsByTraversalPriority(
      Array.from(inFlightTimestepsRef.current.entries())
        .filter(([, request]) => request.kind === 'buffer')
        .map(([timestep]) => timestep),
      nextCurrentTimestep,
      traversalDirection,
    ).reverse();

    abortCandidates.slice(0, requestsToAbortCount).forEach(timestep => {
      const request = inFlightTimestepsRef.current.get(timestep);
      if (!request) return;
      request.controller.abort();
      inFlightTimestepsRef.current.delete(timestep);
      abortedTimesteps.add(timestep);
    });

    clearAbortedLoadingEntries(abortedTimesteps);
  }, [cache, clearAbortedLoadingEntries, maxInFlightRequests, traversalDirection]);

  const resetCache = useCallback(() => {
    inFlightTimestepsRef.current.forEach(request => {
      request.controller.abort();
    });
    inFlightTimestepsRef.current.clear();
    latestWindowRef.current = new Set();
    latestCacheWindowRef.current = [];
    setCache({});
    setContentError(null);
    setPieceResponseError(null);
  }, []);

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
    previousResourceRef.current = { resultId, fieldName };
    setCurrentTimestepState(provisionalTimestep);
    setTimesteps(provisionalTimestep === null ? [] : [provisionalTimestep]);
    setTotalTimesteps(0);
    setFirstTimestep(provisionalTimestep);
    setLastTimestep(provisionalTimestep);
    setMetadataError(null);
    setBufferPrefetchTimestep(null);
    setTraversalDirection(0);
    resetCache();
  }, [fieldName, resetCache, resultId]);

  const refreshMetadata = useCallback(async (options: RefreshMetadataOptions = {}) => {
    if (!canLoad || !resultId || !fieldName || !metadataFieldName) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    const requestResourceVersion = resourceVersionRef.current;
    const requestSeq = metadataRequestSeqRef.current + 1;
    metadataRequestSeqRef.current = requestSeq;
    const isLatestRequest = () => (
      requestResourceVersion === resourceVersionRef.current
      && requestSeq === metadataRequestSeqRef.current
    );
    const showPending = options.silent !== true;
    if (showPending) {
      setMetadataPending(true);
      setMetadataError(null);
    }
    const applyMetadataCatalog = (
      response: ResultFieldTimestepCatalog,
      isComplete: boolean,
    ) => {
      if (!isLatestRequest()) return;

      const nextTotalTimesteps = normalizeTotalTimesteps(response.total_timesteps);
      const receivedTimesteps = uniqueSortedTimesteps(response.timesteps);
      const preferredTimestep = preferredTimestepAfterFieldChangeRef.current
        ?? currentTimestepRef.current;
      const nextCurrentTimestep = !isComplete && preferredTimestep !== null
        ? preferredTimestep
        : pickAvailableTimestep(receivedTimesteps, preferredTimestep);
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
        onProgress: partialCatalog => applyMetadataCatalog(partialCatalog, false),
      });
      if (!isLatestRequest()) return;
      applyMetadataCatalog(response, true);
    } catch (error) {
      if (!isLatestRequest()) return;

      setMetadataError(error);
    } finally {
      if (showPending && isLatestRequest()) {
        setMetadataPending(false);
      }
    }
  }, [canLoad, fieldName, metadataFieldName, requestCache, resultId]);

  useEffect(() => {
    if (!canLoad) return;

    void refreshMetadata({ refresh: false });
    const interval = window.setInterval(() => {
      void refreshMetadata({ silent: true });
    }, metadataPollMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshMetadata({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [canLoad, metadataPollMs, refreshMetadata]);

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

    prepareRequestsForCurrentFetch(timestep);
    setBufferPrefetchTimestep(null);
    currentTimestepRef.current = timestep;
    setCurrentTimestepState(timestep);
  }, [cache, prepareRequestsForCurrentFetch, requestCache, timesteps]);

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
      : cache[currentWindowTimestep] ?? null;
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
      ? sortTimestepsByTraversalPriority(
        cacheWindow.filter(timestep => (
          timestep !== currentWindowTimestep
          && cache[timestep] === undefined
          && !inFlightTimestepsRef.current.has(timestep)
        )),
        currentWindowTimestep,
        traversalDirection,
      ).slice(0, availableRequestSlots)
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
        if (entry) {
          next[timestep] = entry;
          return;
        }

        if (timestepsToMarkLoading.has(timestep)) {
          next[timestep] = { status: 'loading' };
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
      if (requestKind === 'current') {
        setPieceResponseError(null);
      }
      inFlightTimestepsRef.current.set(timestep, {
        controller,
        requestResourceVersion,
        requestSelectionGeneration,
        kind: requestKind,
      });

      void requestCache.getContent(resultId, fieldName, timestep, {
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

          if (shouldPrefetchPiecesForEntry({ status: 'ready', data })) {
            const pieceError = new Error(VTR_PIECE_RESPONSE_TIMEOUT_MESSAGE);
            requestCache.invalidateContent(resultId, fieldName, timestep, true);
            if (!isSelectionStale && requestKind === 'current') {
              setPieceResponseError(pieceError);
              setContentError(pieceError);
            }
            setCache(prev => {
              if (!latestWindowRef.current.has(timestep)) return prev;
              const prunedCache = pruneTimestepCache({
                ...prev,
                [timestep]: { status: 'error', error: pieceError },
              }, latestCacheWindowRef.current, currentTimestepRef.current, retainedCacheExtra);

              return areCacheMapsEqual(prev, prunedCache) ? prev : prunedCache;
            });
            return;
          }

          setContentError(null);
          if (!isSelectionStale && requestKind === 'current') {
            setPieceResponseError(null);
            setBufferPrefetchTimestep(timestep);
          }
          setCache(prev => {
            const prunedCache = pruneTimestepCache({
              ...prev,
              [timestep]: { status: 'ready', data },
            }, latestCacheWindowRef.current, currentTimestepRef.current, retainedCacheExtra);

            return areCacheMapsEqual(prev, prunedCache) ? prev : prunedCache;
          });
        })
        .catch(error => {
          if (controller.signal.aborted) return;
          if (requestResourceVersion !== resourceVersionRef.current) return;
          if (requestSelectionGeneration !== currentSelectionGenerationRef.current) return;

          const isCurrentTimestep = requestKind === 'current';
          const existingEntry = cache[timestep];
          if (isCurrentTimestep && existingEntry?.status === 'ready') {
            return;
          }

          setContentError(error);
          setCache(prev => {
            if (!latestWindowRef.current.has(timestep)) return prev;
            const prunedCache = pruneTimestepCache({
              ...prev,
              [timestep]: { status: 'error', error },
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

  const currentEntry = currentTimestep === null ? null : cache[currentTimestep] ?? null;
  const currentContent = currentEntry?.status === 'ready' ? currentEntry.data : null;

  useEffect(() => {
    if (
      currentOnly
      || !canLoad
      || !resultId
      || !fieldName
      || currentTimestep === null
      || currentEntry?.status !== 'ready'
      || metadataPending
      || !requestCache.canPersistMoreContent()
      || (typeof document !== 'undefined' && document.visibilityState === 'hidden')
    ) {
      return undefined;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    const candidates = sortTimestepsByIndexDistance(timesteps, currentTimestep);

    const warmAdjacentTimesteps = async () => {
      for (const timestep of candidates) {
        if (cancelled || !requestCache.canPersistMoreContent()) {
          break;
        }
        if (requestCache.hasContent(resultId, fieldName, timestep, true)) continue;

        const controller = new AbortController();
        activeController = controller;
        try {
          await requestCache.getContent(resultId, fieldName, timestep, {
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
    currentOnly,
    currentEntry?.status,
    currentTimestep,
    fieldName,
    metadataPending,
    requestCache,
    resultId,
    timesteps,
  ]);
  const cachedTimesteps = useMemo(
    () => Object.entries(cache)
      .filter(([timestep, entry]) => (
        cacheWindowSet.has(Number(timestep))
        && entry.status === 'ready'
      ))
      .map(([timestep]) => Number(timestep))
      .sort((a, b) => a - b),
    [cache, cacheWindowSet],
  );
  const cachedContents = useMemo(
    () => Object.entries(cache)
      .filter(([timestep, entry]) => (
        cacheWindowSet.has(Number(timestep))
        && entry.status === 'ready'
      ))
      .map(([timestep, entry]) => ({
        timestep: Number(timestep),
        data: entry.status === 'ready' ? entry.data : null,
      }))
      .filter((entry): entry is { timestep: number; data: ResultFieldTimestepContentResponse } => (
        entry.data !== null
      ))
      .sort((a, b) => a.timestep - b.timestep),
    [cache, cacheWindowSet],
  );
  const loadingTimesteps = useMemo(
    () => Object.entries(cache)
      .filter(([timestep, entry]) => (
        cacheWindowSet.has(Number(timestep))
        && entry.status === 'loading'
      ))
      .map(([timestep]) => Number(timestep))
      .sort((a, b) => a - b),
    [cache, cacheWindowSet],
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
    metadataError,
    contentError,
    pieceResponseError,
    requestCacheStats,
    refreshMetadata,
    prefetchBufferedTimesteps,
    resetCache,
  };
}
