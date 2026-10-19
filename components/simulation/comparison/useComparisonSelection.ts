'use client';

import { useCallback, useMemo, useState } from 'react';
import { listSimulationResults } from '@/lib/api/results';
import { discoverComparisonFields, discoverComparisonTimesteps, type ComparisonFrame } from '@/lib/api/resultComparison';
import { useComparisonCatalog } from './useComparisonCatalog';

export interface ComparisonSeed { simulationId: string; resultId: string; fieldName?: string | null; outputTimestep?: number | null; arrayAssociation?: 'point' | 'cell'; component?: ComparisonFrame['component'] }

/** Owns one independent execution selector; changing a parent clears dependent choices. */
export function useComparisonSelection(seed?: ComparisonSeed) {
  const [selection, setSelection] = useState({ simulationId: seed?.simulationId ?? '', resultId: seed?.resultId ?? '', field: seed?.fieldName ?? '', timestep: seed?.outputTimestep ?? null as number | null, association: seed?.arrayAssociation ?? 'point' as 'point' | 'cell', component: seed?.component ?? 'scalar' as ComparisonFrame['component'] });
  const resultsLoader = useCallback(async (_offset: number, signal: AbortSignal) => {
    const response = await listSimulationResults(selection.simulationId, { sync: false, signal, timeoutMs: 30_000 });
    return { ...response, offset: 0, limit: response.items.length, nextOffset: null };
  }, [selection.simulationId]);
  const fieldsLoader = useCallback((offset: number, signal: AbortSignal) => discoverComparisonFields(selection.resultId, offset, signal), [selection.resultId]);
  const timesLoader = useCallback((offset: number, signal: AbortSignal) => discoverComparisonTimesteps(selection.resultId, selection.field, offset, signal), [selection.resultId, selection.field]);
  const results = useComparisonCatalog(selection.simulationId ? resultsLoader : null);
  const fields = useComparisonCatalog(selection.resultId ? fieldsLoader : null);
  const times = useComparisonCatalog(selection.resultId && selection.field ? timesLoader : null);
  const result = results.items.find(item => item.resultId === selection.resultId);
  const frame: ComparisonFrame | null = useMemo(() => selection.resultId && selection.field && selection.timestep !== null ? {
    resultId: selection.resultId, fieldName: selection.field, outputTimestep: selection.timestep,
    arrayAssociation: selection.association, component: selection.component,
  } : null, [selection]);
  return {
    selection, results, fields, times, frame, jobId: result?.jobId,
    setSimulation: (simulationId: string) => setSelection(previous => ({ ...previous, simulationId, resultId: '', field: '', timestep: null })),
    setResult: (resultId: string) => setSelection(previous => ({ ...previous, resultId, field: '', timestep: null })),
    setField: (field: string) => setSelection(previous => ({ ...previous, field, timestep: null })),
    setTime: (timestep: number | null) => setSelection(previous => ({ ...previous, timestep })),
    setAssociation: (association: 'point' | 'cell') => setSelection(previous => ({ ...previous, association })),
    setComponent: (component: ComparisonFrame['component']) => setSelection(previous => ({ ...previous, component })),
  };
}
export type ComparisonSelectionModel = ReturnType<typeof useComparisonSelection>;
