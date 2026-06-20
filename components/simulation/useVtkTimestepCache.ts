'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  getResultFieldTimestepContent,
  listResultFieldTimesteps,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';

export const VTK_TIMESTEP_CACHE_RADIUS = 5;
export const VTK_TIMESTEP_METADATA_POLL_MS = 10_000;

export type VtkTimestepCacheEntry =
  | { status: 'loading' }
  | { status: 'ready'; data: ResultFieldTimestepContentResponse }
  | { status: 'error'; error: unknown };

type InFlightTimestepRequest = {
  controller: AbortController;
  requestResourceVersion: number;
  kind: 'current' | 'buffer';
};

interface UseVtkTimestepCacheParams {
  resultId: string | null;
  fieldName: string | null;
  enabled?: boolean;
  cacheRadius?: number;
  metadataPollMs?: number;
}

interface RefreshMetadataOptions {
  silent?: boolean;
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
  refreshMetadata: (options?: RefreshMetadataOptions) => Promise<void>;
  prefetchBufferedTimesteps: () => void;
  resetCache: () => void;
}

function uniqueSortedTimesteps(timesteps: number[]): number[] {
  return Array.from(new Set(timesteps))
    .filter(timestep => Number.isFinite(timestep))
    .sort((a, b) => a - b);
}

export function getSlidingTimestepWindow(
  timesteps: number[],
  center: number | null,
  radius = VTK_TIMESTEP_CACHE_RADIUS,
): number[] {
  if (center === null || !Number.isFinite(center)) return [];
  const lower = center - radius;
  const upper = center + radius;
  return uniqueSortedTimesteps(timesteps).filter(
    timestep => timestep >= lower && timestep <= upper,
  );
}

function pickAvailableTimestep(
  timesteps: number[],
  preferred: number | null,
): number | null {
  if (timesteps.length === 0) return null;
  if (preferred !== null && timesteps.includes(preferred)) return preferred;
  return timesteps[0];
}

export function useVtkTimestepCache({
  resultId,
  fieldName,
  enabled = true,
  cacheRadius = VTK_TIMESTEP_CACHE_RADIUS,
  metadataPollMs = VTK_TIMESTEP_METADATA_POLL_MS,
}: UseVtkTimestepCacheParams): UseVtkTimestepCacheResult {
  const [currentTimestep, setCurrentTimestepState] = useState<number | null>(null);
  const [timesteps, setTimesteps] = useState<number[]>([]);
  const [totalTimesteps, setTotalTimesteps] = useState(0);
  const [firstTimestep, setFirstTimestep] = useState<number | null>(null);
  const [lastTimestep, setLastTimestep] = useState<number | null>(null);
  const [cache, setCache] = useState<Record<number, VtkTimestepCacheEntry>>({});
  const [metadataPending, setMetadataPending] = useState(false);
  const [metadataError, setMetadataError] = useState<unknown | null>(null);
  const [contentError, setContentError] = useState<unknown | null>(null);
  const [bufferPrefetchTimestep, setBufferPrefetchTimestep] = useState<number | null>(null);
  const latestWindowRef = useRef<Set<number>>(new Set());
  const inFlightTimestepsRef = useRef<Map<number, InFlightTimestepRequest>>(new Map());
  const currentTimestepRef = useRef<number | null>(null);
  const resourceVersionRef = useRef(0);
  const metadataRequestSeqRef = useRef(0);
  const preferredTimestepAfterFieldChangeRef = useRef<number | null>(null);
  const previousResourceRef = useRef<{ resultId: string | null; fieldName: string | null }>({
    resultId: null,
    fieldName: null,
  });

  const canLoad = enabled && !!resultId && !!fieldName;

  const clearAbortedLoadingEntries = useCallback((abortedTimesteps: Set<number>) => {
    if (abortedTimesteps.size === 0) return;

    setCache(prev => {
      let didChange = false;
      const next: Record<number, VtkTimestepCacheEntry> = {};

      Object.entries(prev).forEach(([timestepKey, entry]) => {
        const timestep = Number(timestepKey);
        if (abortedTimesteps.has(timestep) && entry.status === 'loading') {
          didChange = true;
          return;
        }

        next[timestep] = entry;
      });

      return didChange ? next : prev;
    });
  }, []);

  const abortRequestsBeforeCurrentFetch = useCallback((currentTimestepToKeep: number) => {
    const abortedTimesteps = new Set<number>();

    inFlightTimestepsRef.current.forEach((request, timestep) => {
      if (timestep === currentTimestepToKeep && request.kind === 'current') {
        return;
      }

      request.controller.abort();
      inFlightTimestepsRef.current.delete(timestep);
      abortedTimesteps.add(timestep);
    });

    clearAbortedLoadingEntries(abortedTimesteps);
  }, [clearAbortedLoadingEntries]);

  const resetCache = useCallback(() => {
    inFlightTimestepsRef.current.forEach(request => {
      request.controller.abort();
    });
    inFlightTimestepsRef.current.clear();
    latestWindowRef.current = new Set();
    setCache({});
    setContentError(null);
  }, []);

  useEffect(() => {
    const previousResource = previousResourceRef.current;
    const shouldPreserveTimestep = (
      resultId !== null
      && fieldName !== null
      && previousResource.resultId === resultId
      && previousResource.fieldName !== fieldName
      && previousResource.fieldName !== null
    );

    preferredTimestepAfterFieldChangeRef.current = shouldPreserveTimestep
      ? currentTimestepRef.current
      : null;
    currentTimestepRef.current = null;
    resourceVersionRef.current += 1;
    previousResourceRef.current = { resultId, fieldName };
    setCurrentTimestepState(null);
    setTimesteps([]);
    setTotalTimesteps(0);
    setFirstTimestep(null);
    setLastTimestep(null);
    setMetadataError(null);
    setBufferPrefetchTimestep(null);
    resetCache();
  }, [resultId, fieldName, resetCache]);

  const refreshMetadata = useCallback(async (options: RefreshMetadataOptions = {}) => {
    if (!canLoad || !resultId || !fieldName) return;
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
    try {
      const response = await listResultFieldTimesteps(resultId, fieldName);
      if (!isLatestRequest()) return;

      const nextTimesteps = uniqueSortedTimesteps(response.timesteps ?? []);

      setTimesteps(nextTimesteps);
      setTotalTimesteps(response.total_timesteps ?? nextTimesteps.length);
      setFirstTimestep(response.first_timestep ?? nextTimesteps[0] ?? null);
      setLastTimestep(response.last_timestep ?? nextTimesteps[nextTimesteps.length - 1] ?? null);
      const preferredTimestep = preferredTimestepAfterFieldChangeRef.current
        ?? currentTimestepRef.current;
      const nextCurrentTimestep = pickAvailableTimestep(nextTimesteps, preferredTimestep);

      preferredTimestepAfterFieldChangeRef.current = null;
      currentTimestepRef.current = nextCurrentTimestep;
      setBufferPrefetchTimestep(null);
      setCurrentTimestepState(nextCurrentTimestep);
      setMetadataError(null);
    } catch (error) {
      if (!isLatestRequest()) return;

      setMetadataError(error);
    } finally {
      if (showPending && isLatestRequest()) {
        setMetadataPending(false);
      }
    }
  }, [canLoad, fieldName, resultId]);

  useEffect(() => {
    if (!canLoad) return;

    void refreshMetadata();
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
    if (!Number.isFinite(timestep)) return;
    abortRequestsBeforeCurrentFetch(timestep);
    setBufferPrefetchTimestep(null);
    currentTimestepRef.current = timestep;
    setCurrentTimestepState(timestep);
  }, [abortRequestsBeforeCurrentFetch]);

  const prefetchBufferedTimesteps = useCallback(() => {
    const timestep = currentTimestepRef.current;
    if (timestep === null) return;

    setBufferPrefetchTimestep(previous => (
      previous === timestep ? previous : timestep
    ));
  }, []);

  const cacheWindow = useMemo(
    () => getSlidingTimestepWindow(timesteps, currentTimestep, cacheRadius),
    [cacheRadius, currentTimestep, timesteps],
  );

  useEffect(() => {
    if (!canLoad || !resultId || !fieldName || cacheWindow.length === 0) {
      latestWindowRef.current = new Set();
      if (Object.keys(cache).length > 0) {
        setCache({});
      }
      return;
    }

    const latestWindow = new Set(cacheWindow);
    latestWindowRef.current = latestWindow;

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
    const bufferTimestepsToFetch = canFetchBufferTimesteps
      ? cacheWindow.filter(timestep => (
        timestep !== currentWindowTimestep
        && cache[timestep] === undefined
        && !inFlightTimestepsRef.current.has(timestep)
      ))
      : [];
    const timestepsToFetch = [
      ...(shouldFetchCurrentTimestep && currentWindowTimestep !== null
        ? [currentWindowTimestep]
        : []),
      ...bufferTimestepsToFetch,
    ];
    const timestepsToMarkLoading = new Set(timestepsToFetch);

    setCache(prev => {
      const next: Record<number, VtkTimestepCacheEntry> = {};
      let didChange = false;

      Object.keys(prev).forEach(timestepKey => {
        if (!latestWindow.has(Number(timestepKey))) {
          didChange = true;
        }
      });

      cacheWindow.forEach(timestep => {
        const entry = prev[timestep];
        if (entry) {
          next[timestep] = entry;
          return;
        }

        if (timestepsToMarkLoading.has(timestep)) {
          didChange = true;
          next[timestep] = { status: 'loading' };
        }
      });

      return didChange ? next : prev;
    });

    timestepsToFetch.forEach(timestep => {
      const requestResourceVersion = resourceVersionRef.current;
      const requestKind = timestep === currentWindowTimestep ? 'current' : 'buffer';
      const controller = new AbortController();
      inFlightTimestepsRef.current.set(timestep, {
        controller,
        requestResourceVersion,
        kind: requestKind,
      });

      void getResultFieldTimestepContent(resultId, fieldName, timestep, {
        includePieces: true,
        signal: controller.signal,
      })
        .then(data => {
          if (requestResourceVersion !== resourceVersionRef.current) return;

          setCache(prev => {
            if (!latestWindowRef.current.has(timestep)) return prev;
            return {
              ...prev,
              [timestep]: { status: 'ready', data },
            };
          });
        })
        .catch(error => {
          if (controller.signal.aborted) return;
          if (requestResourceVersion !== resourceVersionRef.current) return;

          setContentError(error);
          setCache(prev => {
            if (!latestWindowRef.current.has(timestep)) return prev;
            return {
              ...prev,
              [timestep]: { status: 'error', error },
            };
          });
        })
        .finally(() => {
          const currentRequest = inFlightTimestepsRef.current.get(timestep);
          if (
            currentRequest?.requestResourceVersion === requestResourceVersion
            && currentRequest.controller === controller
          ) {
            inFlightTimestepsRef.current.delete(timestep);
          }
        });
    });
  }, [bufferPrefetchTimestep, cache, cacheWindow, canLoad, currentTimestep, fieldName, resultId]);

  const currentEntry = currentTimestep === null ? null : cache[currentTimestep] ?? null;
  const currentContent = currentEntry?.status === 'ready' ? currentEntry.data : null;
  const cachedTimesteps = useMemo(
    () => Object.entries(cache)
      .filter(([, entry]) => entry.status === 'ready')
      .map(([timestep]) => Number(timestep))
      .sort((a, b) => a - b),
    [cache],
  );
  const cachedContents = useMemo(
    () => Object.entries(cache)
      .filter(([, entry]) => entry.status === 'ready')
      .map(([timestep, entry]) => ({
        timestep: Number(timestep),
        data: entry.status === 'ready' ? entry.data : null,
      }))
      .filter((entry): entry is { timestep: number; data: ResultFieldTimestepContentResponse } => (
        entry.data !== null
      ))
      .sort((a, b) => a.timestep - b.timestep),
    [cache],
  );
  const loadingTimesteps = useMemo(
    () => Object.entries(cache)
      .filter(([, entry]) => entry.status === 'loading')
      .map(([timestep]) => Number(timestep))
      .sort((a, b) => a - b),
    [cache],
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
    refreshMetadata,
    prefetchBufferedTimesteps,
    resetCache,
  };
}
