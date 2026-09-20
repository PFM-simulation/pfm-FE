'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { getResultFieldTimestepContentManifest } from '@/lib/api/results';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { getPhysicalTimeCatalogStore, type PhysicalTimeValue } from './physicalTimeCatalogStore';

export type VtkPhysicalTimeCatalogStatus = 'disabled' | 'loading' | 'ready';
export interface VtkPhysicalTimeCatalogEntry { timestep: number; physicalTime: number }
export interface UseVtkPhysicalTimeCatalogResult {
  entries: VtkPhysicalTimeCatalogEntry[];
  status: VtkPhysicalTimeCatalogStatus;
  completedTimesteps: number;
  totalTimesteps: number;
  unavailableTimesteps: number;
  stale: boolean;
  values: Array<{ timestep: number; value: PhysicalTimeValue }>;
}

/** Pausing a UI subscription preserves values and failed-pass state. */
export function useVtkPhysicalTimeCatalog({ resultId, fieldName, timesteps, enabled, currentTimestep = null, currentOnly = false, catalogReady = true }: {
  resultId: string; fieldName: string | null; timesteps: number[]; enabled: boolean; currentTimestep?: number | null; currentOnly?: boolean; catalogReady?: boolean;
}): UseVtkPhysicalTimeCatalogResult {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const store = useMemo(() => getPhysicalTimeCatalogStore(resultId, fieldName ?? '', epoch), [resultId, fieldName, epoch]);
  const key = [...new Set(timesteps.filter(Number.isFinite))].sort((left, right) => left - right).join(',');
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useEffect(() => { if (catalogReady) store.setCatalog(key ? key.split(',').map(Number) : []); }, [store, key, catalogReady]);
  useEffect(() => { store.prioritize(currentTimestep); }, [store, currentTimestep]);
  const only = currentOnly ? currentTimestep ?? undefined : undefined;
  useEffect(() => {
    if (!catalogReady || !enabled || !resultId || !fieldName) return;
    return store.activate((timestep, signal) => getResultFieldTimestepContentManifest(resultId, fieldName, timestep,
      { priority: currentOnly ? 'high' : 'low', signal }), only);
  }, [store, resultId, fieldName, enabled, only, currentOnly, catalogReady]);
  return { ...snapshot, status: enabled ? snapshot.status : 'disabled' };
}
