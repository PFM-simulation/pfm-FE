'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';

import { useVtkRequestCache } from './VtkRequestCache';

export const VTK_SUPPLEMENTAL_FIELD_MAX_IN_FLIGHT_REQUESTS = 6;

interface VtkSupplementalFieldIdentity {
  resultId: string;
  fieldName: string;
  timestep: number;
}

export type VtkSupplementalFieldCacheEntry =
  | { status: 'loading'; identity: VtkSupplementalFieldIdentity }
  | {
    status: 'ready';
    identity: VtkSupplementalFieldIdentity;
    data: ResultFieldTimestepContentResponse;
  }
  | { status: 'error'; identity: VtkSupplementalFieldIdentity; error: unknown };

type InFlightFieldRequest = {
  controller: AbortController;
  resourceVersion: number;
};

interface UseVtkSupplementalFieldCacheParams {
  resultId: string | null;
  fieldNames: string[];
  timesteps: number[];
  currentTimestep: number | null;
  enabled?: boolean;
  maxInFlightRequests?: number;
}

export interface UseVtkSupplementalFieldCacheResult {
  getContent: (fieldName: string, timestep: number | null) => ResultFieldTimestepContentResponse | null;
  hasReadyContent: (fieldName: string, timestep: number | null) => boolean;
  contentPending: boolean;
  contentError: unknown | null;
  loadingKeys: string[];
  readyContents: Array<{ fieldName: string; timestep: number; data: ResultFieldTimestepContentResponse }>;
  retryCurrentTimestep: () => void;
  resetCache: () => void;
}

function uniqueSortedTimesteps(timesteps: number[]): number[] {
  return Array.from(new Set(timesteps))
    .filter(timestep => Number.isFinite(timestep))
    .sort((left, right) => left - right);
}

function uniqueFieldNames(fieldNames: string[]): string[] {
  return Array.from(new Set(fieldNames.map(field => field.trim()).filter(Boolean)));
}

function cacheKey(fieldName: string, timestep: number): string {
  return `${fieldName}\u0000${timestep}`;
}

function splitCacheKey(key: string): { fieldName: string; timestep: number } {
  const [fieldName, timestep] = key.split('\u0000');
  return { fieldName, timestep: Number(timestep) };
}

function isMatchingIdentity(
  entry: VtkSupplementalFieldCacheEntry | null | undefined,
  resultId: string | null,
  fieldName: string,
  timestep: number,
): entry is VtkSupplementalFieldCacheEntry {
  return !!entry
    && resultId !== null
    && entry.identity.resultId === resultId
    && entry.identity.fieldName === fieldName
    && entry.identity.timestep === timestep;
}

function sortTimestepsByCurrent(timesteps: number[], currentTimestep: number | null): number[] {
  if (currentTimestep === null) return timesteps;

  return [...timesteps].sort((left, right) => {
    const distanceDelta = Math.abs(left - currentTimestep) - Math.abs(right - currentTimestep);
    return distanceDelta === 0 ? left - right : distanceDelta;
  });
}

export function useVtkSupplementalFieldCache({
  resultId,
  fieldNames,
  timesteps,
  currentTimestep,
  enabled = true,
  maxInFlightRequests = VTK_SUPPLEMENTAL_FIELD_MAX_IN_FLIGHT_REQUESTS,
}: UseVtkSupplementalFieldCacheParams): UseVtkSupplementalFieldCacheResult {
  const requestCache = useVtkRequestCache();
  const normalizedFieldNames = useMemo(() => uniqueFieldNames(fieldNames), [fieldNames]);
  // Supplemental fields are display demand; playback/analysis own their explicit ranges.
  const normalizedTimesteps = useMemo(() => uniqueSortedTimesteps(timesteps)
    .filter(timestep => timestep === currentTimestep), [timesteps, currentTimestep]);
  const [cache, setCache] = useState<Record<string, VtkSupplementalFieldCacheEntry>>({});
  const inFlightRequestsRef = useRef<Map<string, InFlightFieldRequest>>(new Map());
  const resourceVersionRef = useRef(0);
  const canLoad = enabled && !!resultId && normalizedFieldNames.length > 0 && normalizedTimesteps.length > 0;
  const fieldNamesKey = normalizedFieldNames.join('\u0001');
  const timestepsKey = normalizedTimesteps.join(',');

  const abortInFlightRequests = useCallback(() => {
    inFlightRequestsRef.current.forEach(request => request.controller.abort());
    inFlightRequestsRef.current.clear();
  }, []);

  const resetCache = useCallback(() => {
    abortInFlightRequests();
    resourceVersionRef.current += 1;
    setCache({});
  }, [abortInFlightRequests]);

  useEffect(() => () => {
    resourceVersionRef.current += 1;
    abortInFlightRequests();
  }, [abortInFlightRequests]);

  useEffect(() => {
    resetCache();
  }, [fieldNamesKey, resetCache, resultId]);

  useEffect(() => {
    if (!canLoad || !resultId) {
      if (Object.keys(cache).length > 0 || inFlightRequestsRef.current.size > 0) {
        resetCache();
      }
      return;
    }

    const allowedKeys = new Set<string>();
    normalizedFieldNames.forEach(fieldName => {
      normalizedTimesteps.forEach(timestep => allowedKeys.add(cacheKey(fieldName, timestep)));
    });

    setCache(previousCache => {
      const nextCache: Record<string, VtkSupplementalFieldCacheEntry> = {};
      Object.entries(previousCache).forEach(([key, entry]) => {
        const { fieldName, timestep } = splitCacheKey(key);
        if (
          allowedKeys.has(key)
          && isMatchingIdentity(entry, resultId, fieldName, timestep)
        ) nextCache[key] = entry;
      });
      return Object.keys(nextCache).length === Object.keys(previousCache).length
        ? previousCache
        : nextCache;
    });

    Array.from(inFlightRequestsRef.current.keys()).forEach(key => {
      if (allowedKeys.has(key)) return;
      const request = inFlightRequestsRef.current.get(key);
      request?.controller.abort();
      inFlightRequestsRef.current.delete(key);
    });

    const orderedTimesteps = sortTimestepsByCurrent(normalizedTimesteps, currentTimestep);
    const missingKeys: string[] = [];

    orderedTimesteps.forEach(timestep => {
      normalizedFieldNames.forEach(fieldName => {
        const key = cacheKey(fieldName, timestep);
        if (isMatchingIdentity(cache[key], resultId, fieldName, timestep)) return;
        if (inFlightRequestsRef.current.has(key)) return;
        missingKeys.push(key);
      });
    });

    const availableSlots = Math.max(
      0,
      Math.max(1, maxInFlightRequests) - inFlightRequestsRef.current.size,
    );
    const keysToFetch = missingKeys.slice(0, availableSlots);
    if (keysToFetch.length === 0) return;

    setCache(previousCache => {
      const nextCache = { ...previousCache };
      keysToFetch.forEach(key => {
        const { fieldName, timestep } = splitCacheKey(key);
        nextCache[key] = {
          status: 'loading',
          identity: { resultId, fieldName, timestep },
        };
      });
      return nextCache;
    });

    keysToFetch.forEach(key => {
      const { fieldName, timestep } = splitCacheKey(key);
      const controller = new AbortController();
      const resourceVersion = resourceVersionRef.current;
      const identity: VtkSupplementalFieldIdentity = { resultId, fieldName, timestep };
      inFlightRequestsRef.current.set(key, { controller, resourceVersion });

      void requestCache.getContent(resultId, fieldName, timestep, {
        cachePriority: 'current',
        priority: 'high',
        includePieces: true,
        signal: controller.signal,
      })
        .then(data => {
          if (controller.signal.aborted || resourceVersion !== resourceVersionRef.current) return;
          setCache(previousCache => ({
            ...previousCache,
            [key]: { status: 'ready', identity, data },
          }));
        })
        .catch(error => {
          if (controller.signal.aborted) return;
          if (resourceVersion !== resourceVersionRef.current) return;

          setCache(previousCache => ({
            ...previousCache,
            [key]: { status: 'error', identity, error },
          }));
        })
        .finally(() => {
          const request = inFlightRequestsRef.current.get(key);
          if (request?.controller === controller) {
            inFlightRequestsRef.current.delete(key);
          }
        });
    });
  }, [
    canLoad,
    cache,
    currentTimestep,
    maxInFlightRequests,
    normalizedFieldNames,
    normalizedTimesteps,
    resetCache,
    requestCache,
    resultId,
    timestepsKey,
  ]);

  const getContent = useCallback((fieldName: string, timestep: number | null) => {
    if (timestep === null) return null;
    const entry = cache[cacheKey(fieldName, timestep)];
    return entry?.status === 'ready'
      && isMatchingIdentity(entry, resultId, fieldName, timestep)
      ? entry.data
      : null;
  }, [cache, resultId]);

  const hasReadyContent = useCallback((fieldName: string, timestep: number | null) => {
    if (timestep === null) return false;
    const entry = cache[cacheKey(fieldName, timestep)];
    return entry?.status === 'ready'
      && isMatchingIdentity(entry, resultId, fieldName, timestep);
  }, [cache, resultId]);

  const retryCurrentTimestep = useCallback(() => {
    if (!resultId || currentTimestep === null) return;

    const retryKeys = normalizedFieldNames
      .map(fieldName => cacheKey(fieldName, currentTimestep))
      .filter(key => {
        const entry = cache[key];
        const { fieldName, timestep } = splitCacheKey(key);
        return entry?.status === 'error'
          && isMatchingIdentity(entry, resultId, fieldName, timestep);
      });
    if (retryKeys.length === 0) return;

    const retryKeySet = new Set(retryKeys);
    const requestsToAbortCount = Math.max(
      0,
      inFlightRequestsRef.current.size + retryKeys.length - Math.max(1, maxInFlightRequests),
    );
    const abortedKeys: string[] = [];
    Array.from(inFlightRequestsRef.current.entries())
      .filter(([key]) => splitCacheKey(key).timestep !== currentTimestep)
      .slice(0, requestsToAbortCount)
      .forEach(([key, request]) => {
        request.controller.abort();
        inFlightRequestsRef.current.delete(key);
        abortedKeys.push(key);
      });

    retryKeys.forEach(key => {
      const { fieldName, timestep } = splitCacheKey(key);
      requestCache.invalidateContent(resultId, fieldName, timestep, true);
    });
    setCache(previousCache => {
      const nextCache = { ...previousCache };
      retryKeySet.forEach(key => {
        const entry = nextCache[key];
        const { fieldName, timestep } = splitCacheKey(key);
        if (
          entry?.status === 'error'
          && isMatchingIdentity(entry, resultId, fieldName, timestep)
        ) delete nextCache[key];
      });
      abortedKeys.forEach(key => {
        if (nextCache[key]?.status === 'loading') delete nextCache[key];
      });
      return nextCache;
    });
  }, [cache, currentTimestep, maxInFlightRequests, normalizedFieldNames, requestCache, resultId]);

  const contentError = useMemo(() => {
    if (!resultId || currentTimestep === null) return null;

    for (const fieldName of normalizedFieldNames) {
      const entry = cache[cacheKey(fieldName, currentTimestep)];
      if (
        entry?.status === 'error'
        && isMatchingIdentity(entry, resultId, fieldName, currentTimestep)
      ) return entry.error;
    }
    return null;
  }, [cache, currentTimestep, normalizedFieldNames, resultId]);

  const loadingKeys = useMemo(
    () => Object.entries(cache)
      .filter(([key, entry]) => {
        if (entry.status !== 'loading') return false;
        const { fieldName, timestep } = splitCacheKey(key);
        return isMatchingIdentity(entry, resultId, fieldName, timestep);
      })
      .map(([key]) => key),
    [cache, resultId],
  );
  const readyContents = useMemo(
    () => Object.entries(cache)
      .map(([key, entry]) => {
        if (entry.status !== 'ready') return null;
        const { fieldName, timestep } = splitCacheKey(key);
        if (!isMatchingIdentity(entry, resultId, fieldName, timestep)) return null;
        return { fieldName, timestep, data: entry.data };
      })
      .filter((entry): entry is { fieldName: string; timestep: number; data: ResultFieldTimestepContentResponse } => (
        entry !== null
      )),
    [cache, resultId],
  );

  return {
    getContent,
    hasReadyContent,
    contentPending: loadingKeys.length > 0,
    contentError,
    loadingKeys,
    readyContents,
    retryCurrentTimestep,
    resetCache,
  };
}
