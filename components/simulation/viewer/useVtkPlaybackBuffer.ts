'use client';

import { useEffect, useMemo, useState } from 'react';

import { useVtkRequestCache } from './VtkRequestCache';
import { isCustomFieldSelection, parseCustomFieldSelection } from './vtkCustomField';

import type { VtkModelPreparation } from './vtkModelPreparation';
import { getVtkGeometryPointBudget, type VtkGeometryDetail } from './vtkRenderingPreferences';

const VTK_PLAYBACK_PREFETCH_WORKERS = 1;

interface UseVtkPlaybackBufferParams {
  resultId: string;
  fieldName: string;
  timesteps: number[];
  enabled: boolean;
  currentTimestep: number;
  modelPreparation: VtkModelPreparation;
  geometryDetail?: VtkGeometryDetail;
  isLooping?: boolean;
  fieldsAvailable?: string[];
}

export interface VtkPlaybackBufferState {
  readyTimesteps: ReadonlySet<number>;
  failedTimesteps: ReadonlySet<number>;
  completedCount: number;
  totalCount: number;
  isComplete: boolean;
}

/**
 * Prepares raw content and decoded models for the current frame and seven successors.
 * The active viewer can promote the same in-flight request to current priority,
 * while this hook bounds memory and prepares models before reporting a frame ready.
 */
export function useVtkPlaybackBuffer({
  resultId,
  fieldName,
  timesteps,
  enabled,
  currentTimestep,
  modelPreparation,
  geometryDetail = 'balanced',
  isLooping = false,
  fieldsAvailable = [],
}: UseVtkPlaybackBufferParams): VtkPlaybackBufferState {
  const requestCache = useVtkRequestCache();
  const parsed = parseCustomFieldSelection(fieldName, fieldsAvailable);
  const sourceFieldsKey = JSON.stringify(isCustomFieldSelection(fieldName)
    ? parsed?.ok ? parsed.spec.referencedFields : [] : [fieldName]);
  const startIndex = Math.max(0, timesteps.indexOf(currentTimestep));
  const ordered = isLooping ? [...timesteps.slice(startIndex), ...timesteps.slice(0, startIndex)] : timesteps.slice(startIndex);
  const timestepKey = ordered.slice(0, 8).join(',');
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
          const sourceFields = JSON.parse(sourceFieldsKey) as string[];
          if (!sourceFields.length) throw new Error('Select available fields before playback.');
          // Each worker loads one source at a time: composing two fields must
          // not double the bounded transport concurrency or send a UI expression upstream.
          for (const sourceField of sourceFields) {
            const content = await requestCache.getContent(resultId, sourceField, timestep, {
              includePieces: true,
              priority: 'auto',
              cachePriority: 'demand',
              signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            await modelPreparation.prepare(content, getVtkGeometryPointBudget(geometryDetail));
          }
          if (controller.signal.aborted) return;

          setReadyTimesteps(previous => {
            const next = new Set(previous);
            next.add(timestep);
            return next;
          });
        } catch (error) {
          if (controller.signal.aborted) return;
          if (error instanceof Error && error.name === 'AbortError') {
            // A foreground seek may preempt worker preparation without failing this frame.
            cursor -= 1;
            continue;
          }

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
  }, [enabled, sourceFieldsKey, normalizedTimesteps, requestCache, resultId, modelPreparation, geometryDetail]);

  const completedCount = readyTimesteps.size + failedTimesteps.size;
  return {
    readyTimesteps,
    failedTimesteps,
    completedCount,
    totalCount: normalizedTimesteps.length,
    isComplete: completedCount >= normalizedTimesteps.length,
  };
}
