'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';

import { useVtkRequestCache } from './VtkRequestCache';

export const VTK_SUPPLEMENTAL_FIELD_MAX_IN_FLIGHT_REQUESTS = 6;

export type VtkSupplementalFieldCacheEntry =
  | { status: 'loading' }
  | { status: 'ready'; data: ResultFieldTimestepContentResponse }
  | { status: 'error'; error: unknown };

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
  const normalizedTimesteps = useMemo(() => uniqueSortedTimesteps(timesteps), [timesteps]);
  const [cache, setCache] = useState<Record<string, VtkSupplementalFieldCacheEntry>>({});
  const [contentError, setContentError] = useState<unknown | null>(null);
  const inFlightRequestsRef = useRef<Map<string, InFlightFieldRequest>>(new Map());
  const resourceVersionRef = useRef(0);
  const canLoad = enabled && !!resultId && normalizedFieldNames.length > 0 && normalizedTimesteps.length > 0;
  const fieldNamesKey = normalizedFieldNames.join('\u0001');
  const timestepsKey = normalizedTimesteps.join(',');

  const resetCache = useCallback(() => {
    inFlightRequestsRef.current.forEach(request => request.controller.abort());
    inFlightRequestsRef.current.clear();
    resourceVersionRef.current += 1;
    setCache({});
    setContentError(null);
  }, []);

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
        if (allowedKeys.has(key)) nextCache[key] = entry;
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
        if (cache[key]) return;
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
        nextCache[key] = { status: 'loading' };
      });
      return nextCache;
    });

    keysToFetch.forEach(key => {
      const { fieldName, timestep } = splitCacheKey(key);
      const controller = new AbortController();
      const resourceVersion = resourceVersionRef.current;
      inFlightRequestsRef.current.set(key, { controller, resourceVersion });

      void requestCache.getContent(resultId, fieldName, timestep, {
        includePieces: true,
        signal: controller.signal,
      })
        .then(data => {
          if (resourceVersion !== resourceVersionRef.current) return;
          setCache(previousCache => ({
            ...previousCache,
            [key]: { status: 'ready', data },
          }));
        })
        .catch(error => {
          if (controller.signal.aborted) return;
          if (resourceVersion !== resourceVersionRef.current) return;

          setContentError(error);
          setCache(previousCache => ({
            ...previousCache,
            [key]: { status: 'error', error },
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
    return entry?.status === 'ready' ? entry.data : null;
  }, [cache]);

  const hasReadyContent = useCallback((fieldName: string, timestep: number | null) => {
    if (timestep === null) return false;
    return cache[cacheKey(fieldName, timestep)]?.status === 'ready';
  }, [cache]);

  const loadingKeys = useMemo(
    () => Object.entries(cache)
      .filter(([, entry]) => entry.status === 'loading')
      .map(([key]) => key),
    [cache],
  );
  const readyContents = useMemo(
    () => Object.entries(cache)
      .map(([key, entry]) => {
        if (entry.status !== 'ready') return null;
        const { fieldName, timestep } = splitCacheKey(key);
        return { fieldName, timestep, data: entry.data };
      })
      .filter((entry): entry is { fieldName: string; timestep: number; data: ResultFieldTimestepContentResponse } => (
        entry !== null
      )),
    [cache],
  );

  return {
    getContent,
    hasReadyContent,
    contentPending: loadingKeys.length > 0,
    contentError,
    loadingKeys,
    readyContents,
    resetCache,
  };
}
