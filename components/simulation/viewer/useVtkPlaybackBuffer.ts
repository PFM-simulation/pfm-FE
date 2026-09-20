'use client';

import { useEffect, useMemo, useState } from 'react';

import { useVtkRequestCache } from './VtkRequestCache';

const VTK_PLAYBACK_PREFETCH_WORKERS = 2;

interface UseVtkPlaybackBufferParams {
  resultId: string;
  fieldName: string;
  timesteps: number[];
  enabled: boolean;
}

export interface VtkPlaybackBufferState {
  readyTimesteps: ReadonlySet<number>;
  failedTimesteps: ReadonlySet<number>;
  completedCount: number;
  totalCount: number;
  isComplete: boolean;
}

/**
 * Warms the shared raw VTK content cache for a playback sequence.
 * The active viewer can promote the same in-flight request to current priority,
 * while this hook keeps network concurrency bounded and continues with later frames.
 */
export function useVtkPlaybackBuffer({
  resultId,
  fieldName,
  timesteps,
  enabled,
}: UseVtkPlaybackBufferParams): VtkPlaybackBufferState {
  const requestCache = useVtkRequestCache();
  const timestepKey = timesteps.join(',');
  const normalizedTimesteps = useMemo(
    () => (timestepKey === '' ? [] : timestepKey.split(',').map(Number)),
    [timestepKey],
  );
  const [readyTimesteps, setReadyTimesteps] = useState<ReadonlySet<number>>(new Set());
  const [failedTimesteps, setFailedTimesteps] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    setReadyTimesteps(new Set());
    setFailedTimesteps(new Set());
    if (!enabled || normalizedTimesteps.length === 0) return undefined;

    const controller = new AbortController();
    let cursor = 0;

    const loadNextTimestep = async () => {
      while (!controller.signal.aborted) {
        const timestepIndex = cursor;
        cursor += 1;
        const timestep = normalizedTimesteps[timestepIndex];
        if (timestep === undefined) return;

        try {
          await requestCache.getContent(resultId, fieldName, timestep, {
            includePieces: true,
            priority: 'auto',
            cachePriority: 'demand',
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;

          setReadyTimesteps(previous => {
            const next = new Set(previous);
            next.add(timestep);
            return next;
          });
        } catch (error) {
          if (controller.signal.aborted) return;
          if (error instanceof Error && error.name === 'AbortError') return;

          setFailedTimesteps(previous => {
            const next = new Set(previous);
            next.add(timestep);
            return next;
          });
        }
      }
    };

    const workerCount = Math.min(VTK_PLAYBACK_PREFETCH_WORKERS, normalizedTimesteps.length);
    for (let workerIndex = 0; workerIndex < workerCount; workerIndex += 1) {
      void loadNextTimestep();
    }

    return () => controller.abort();
  }, [enabled, fieldName, normalizedTimesteps, requestCache, resultId]);

  const completedCount = readyTimesteps.size + failedTimesteps.size;
  return {
    readyTimesteps,
    failedTimesteps,
    completedCount,
    totalCount: normalizedTimesteps.length,
    isComplete: completedCount >= normalizedTimesteps.length,
  };
}
