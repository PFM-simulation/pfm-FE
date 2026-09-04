'use client';

import { useEffect, useMemo, useState } from 'react';

import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';

import { useVtkRequestCache } from './VtkRequestCache';

export interface VtkAnalysisTimestepContent {
  timestep: number;
  primary: ResultFieldTimestepContentResponse;
  supplementalByField: Readonly<Record<string, ResultFieldTimestepContentResponse>>;
}

interface UseVtkAnalysisTimestepContentsParams<TSample> {
  resultId: string | null;
  primaryFieldName: string | null;
  supplementalFieldNames?: string[];
  timesteps: number[];
  createSample: (content: VtkAnalysisTimestepContent) => TSample;
  enabled?: boolean;
}

interface AnalysisContentsState<TSample> {
  requestKey: string | null;
  samples: TSample[];
  completedCount: number;
  totalCount: number;
  pending: boolean;
  error: unknown | null;
}

export interface UseVtkAnalysisTimestepContentsResult<TSample> {
  samples: TSample[];
  completedCount: number;
  totalCount: number;
  pending: boolean;
  error: unknown | null;
}

function createIdleState<TSample>(): AnalysisContentsState<TSample> {
  return {
    requestKey: null,
    samples: [],
    completedCount: 0,
    totalCount: 0,
    pending: false,
    error: null,
  };
}

function uniqueFieldNames(fieldNames: string[]): string[] {
  return Array.from(new Set(fieldNames.map(fieldName => fieldName.trim()).filter(Boolean)));
}

function uniqueTimesteps(timesteps: number[]): number[] {
  return Array.from(new Set(timesteps))
    .filter(timestep => Number.isFinite(timestep))
    .sort((left, right) => left - right);
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Demand-loads the exact timestep samples selected by the time-analysis range.
 * Requests are processed in timestep order so partial graph results are deterministic.
 * The shared request cache continues to own IndexedDB persistence and byte-LRU eviction.
 */
export function useVtkAnalysisTimestepContents<TSample>({
  resultId,
  primaryFieldName,
  supplementalFieldNames = [],
  timesteps,
  createSample,
  enabled = true,
}: UseVtkAnalysisTimestepContentsParams<TSample>): UseVtkAnalysisTimestepContentsResult<TSample> {
  const requestCache = useVtkRequestCache();
  const normalizedSupplementalFields = useMemo(
    () => uniqueFieldNames(supplementalFieldNames).filter(field => field !== primaryFieldName),
    [primaryFieldName, supplementalFieldNames],
  );
  const normalizedTimesteps = useMemo(() => uniqueTimesteps(timesteps), [timesteps]);
  const canLoad = enabled
    && !!resultId
    && !!primaryFieldName
    && normalizedTimesteps.length > 0;
  const requestKey = canLoad
    ? JSON.stringify([resultId, primaryFieldName, normalizedSupplementalFields, normalizedTimesteps])
    : null;
  const [state, setState] = useState<AnalysisContentsState<TSample>>(
    createIdleState<TSample>,
  );

  useEffect(() => {
    if (!canLoad || !resultId || !primaryFieldName || !requestKey) return;

    const controller = new AbortController();
    const totalCount = normalizedTimesteps.length;
    setState({
      requestKey,
      samples: [],
      completedCount: 0,
      totalCount,
      pending: true,
      error: null,
    });

    const loadField = async (fieldName: string, timestep: number) => {
      while (!controller.signal.aborted) {
        try {
          return await requestCache.getContent(
            resultId,
            fieldName,
            timestep,
            {
              cachePriority: 'demand',
              includePieces: true,
              priority: 'high',
              signal: controller.signal,
            },
          );
        } catch (error) {
          // The actively viewed frame may preempt analysis I/O. Requeue this sample
          // after that frame without changing the user's selected analysis range.
          if (!controller.signal.aborted && isAbortError(error)) continue;
          throw error;
        }
      }

      throw new DOMException('The request was aborted.', 'AbortError');
    };

    void (async () => {
      const samples: TSample[] = [];
      let firstError: unknown | null = null;

      for (const timestep of normalizedTimesteps) {
        if (controller.signal.aborted) return;

        try {
          const [primary, ...supplementalContents] = await Promise.all([
            loadField(primaryFieldName, timestep),
            ...normalizedSupplementalFields.map(fieldName => loadField(fieldName, timestep)),
          ]);
          if (controller.signal.aborted) return;

          const supplementalByField = Object.fromEntries(
            normalizedSupplementalFields.map((fieldName, index) => (
              [fieldName, supplementalContents[index]]
            )),
          );
          const sample = createSample({ timestep, primary, supplementalByField });
          samples.push(sample);
          setState({
            requestKey,
            samples: [...samples],
            completedCount: samples.length,
            totalCount,
            pending: samples.length < totalCount,
            error: firstError,
          });
        } catch (error) {
          if (controller.signal.aborted) return;
          firstError ??= error;
        }
      }

      if (controller.signal.aborted) return;
      setState({
        requestKey,
        samples,
        completedCount: samples.length,
        totalCount,
        pending: false,
        error: firstError,
      });
    })();

    return () => controller.abort();
  }, [
    canLoad,
    createSample,
    normalizedSupplementalFields,
    normalizedTimesteps,
    primaryFieldName,
    requestCache,
    requestKey,
    resultId,
  ]);

  const isCurrentRequest = requestKey !== null && state.requestKey === requestKey;
  if (!isCurrentRequest) {
    return {
      samples: [],
      completedCount: 0,
      totalCount: normalizedTimesteps.length,
      pending: false,
      error: null,
    };
  }

  return {
    samples: state.samples,
    completedCount: state.completedCount,
    totalCount: state.totalCount,
    pending: state.pending,
    error: state.error,
  };
}
