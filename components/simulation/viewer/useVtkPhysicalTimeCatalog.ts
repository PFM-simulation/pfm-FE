'use client';

import { useEffect, useMemo, useState } from 'react';

import { getResultFieldTimestepContentManifest } from '@/lib/api/results';

export type VtkPhysicalTimeCatalogStatus = 'disabled' | 'loading' | 'ready';

export interface VtkPhysicalTimeCatalogEntry {
  timestep: number;
  physicalTime: number;
}

export interface UseVtkPhysicalTimeCatalogResult {
  entries: VtkPhysicalTimeCatalogEntry[];
  status: VtkPhysicalTimeCatalogStatus;
  completedTimesteps: number;
  totalTimesteps: number;
  unavailableTimesteps: number;
}

function normalizeTimesteps(timesteps: number[]): number[] {
  return Array.from(new Set(timesteps))
    .filter(timestep => Number.isFinite(timestep))
    .sort((left, right) => left - right);
}

function getPhysicalTimeWorkerCount(totalTimesteps: number): number {
  if (totalTimesteps <= 0) return 0;

  return 1;
}

/**
 * Loads only the existing content manifests so the physical-time axis can be
 * positioned without downloading or parsing the VTK payloads themselves.
 */
export function useVtkPhysicalTimeCatalog({
  resultId,
  fieldName,
  timesteps,
  enabled,
}: {
  resultId: string;
  fieldName: string | null;
  timesteps: number[];
  enabled: boolean;
}): UseVtkPhysicalTimeCatalogResult {
  const timestepKey = normalizeTimesteps(timesteps).join(',');
  const normalizedTimesteps = useMemo(() => timestepKey ? timestepKey.split(',').map(Number) : [], [timestepKey]);
  const [result, setResult] = useState<UseVtkPhysicalTimeCatalogResult>({
    entries: [],
    status: 'disabled',
    completedTimesteps: 0,
    totalTimesteps: 0,
    unavailableTimesteps: 0,
  });

  useEffect(() => {
    if (!enabled || !resultId || !fieldName || normalizedTimesteps.length === 0) {
      setResult({
        entries: [],
        status: 'disabled',
        completedTimesteps: 0,
        totalTimesteps: normalizedTimesteps.length,
        unavailableTimesteps: 0,
      });
      return undefined;
    }

    const controller = new AbortController();
    const physicalTimes = new Map<number, number>();
    const totalTimesteps = normalizedTimesteps.length;
    const progressUpdateInterval = Math.max(1, Math.ceil(totalTimesteps / 100));
    let nextIndex = 0;
    let completedTimesteps = 0;
    let unavailableTimesteps = 0;

    setResult({
      entries: [],
      status: 'loading',
      completedTimesteps: 0,
      totalTimesteps,
      unavailableTimesteps: 0,
    });

    const loadNextManifest = async () => {
      while (!controller.signal.aborted) {
        const timestepIndex = nextIndex;
        nextIndex += 1;
        const timestep = normalizedTimesteps[timestepIndex];
        if (timestep === undefined) return;

        try {
          const manifest = await getResultFieldTimestepContentManifest(
            resultId,
            fieldName,
            timestep,
            { priority: 'low', signal: controller.signal },
          );
          const factors = { s: 1, ms: 0.001, us: 0.000001, ns: 0.000000001 };
          const factor = manifest.physicalTimeUnit ? factors[manifest.physicalTimeUnit] : undefined;
          if (manifest.physicalTime === null || factor === undefined) {
            unavailableTimesteps += 1;
          } else {
            physicalTimes.set(timestep, manifest.physicalTime * factor);
          }
        } catch {
          if (controller.signal.aborted) return;
          // Stop this optional catalog pass instead of hammering every remaining frame.
          unavailableTimesteps += totalTimesteps - timestepIndex;
          nextIndex = totalTimesteps;
        }

        completedTimesteps += 1;
        if (
          completedTimesteps % progressUpdateInterval === 0
          || completedTimesteps === totalTimesteps
        ) {
          setResult(previous => ({
            ...previous,
            completedTimesteps,
            unavailableTimesteps,
          }));
        }
      }
    };

    const workerCount = getPhysicalTimeWorkerCount(totalTimesteps);
    void Promise.all(Array.from({ length: workerCount }, loadNextManifest)).then(() => {
      if (controller.signal.aborted) return;

      setResult({
        entries: normalizedTimesteps
          .filter(timestep => physicalTimes.has(timestep))
          .map(timestep => ({
            timestep,
            physicalTime: physicalTimes.get(timestep) as number,
          })),
        status: 'ready',
        completedTimesteps,
        totalTimesteps,
        unavailableTimesteps,
      });
    });

    return () => controller.abort();
  }, [enabled, fieldName, normalizedTimesteps, resultId, timestepKey]);

  return result;
}
