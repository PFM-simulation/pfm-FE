'use client';

import { useEffect, useState } from 'react';
import { listResultFields, listResultFieldTimestepLabels, listSimulationResults } from '@/lib/api/results';
import { normalizeApiError } from '@/lib/api/errors';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

interface PreviewFrame {
  resultId: string;
  fieldName: string;
  fields: string[];
  timestep: number;
}

interface PreviewState {
  frame: PreviewFrame | null;
  message: string | null;
}

/** Resolves a hover's Job independently of the selected workbench Result and frame. */
export function useJobVisualizationPreview(simulationId: string, jobId: string): PreviewState {
  const [state, setState] = useState<PreviewState>({ frame: null, message: null });

  useEffect(() => {
    let active = true;
    const abort = new AbortController();
    const unsubscribe = subscribeAuthSessionChanged(() => {
      active = false;
      abort.abort();
      setState({ frame: null, message: '로그인 세션이 변경되었습니다.' });
    });
    setState({ frame: null, message: null });

    const load = async (): Promise<void> => {
      try {
        const results = await listSimulationResults(simulationId, { signal: abort.signal });
        if (!active) return;
        const result = results.items.filter(item => item.jobId === jobId)
          .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))[0];
        if (!result) {
          setState({ frame: null, message: '아직 시각화 결과가 없습니다.' });
          return;
        }
        const catalog = await listResultFields(result.resultId);
        if (!active) return;
        const fieldName = catalog.fields.find(field => field === 'phase') ?? catalog.fields[0];
        if (!fieldName) {
          setState({ frame: null, message: '아직 시각화 필드가 없습니다.' });
          return;
        }
        // Counts and cached lastTimestep metadata cannot establish the latest actual output label.
        const labels = await listResultFieldTimestepLabels(result.resultId, fieldName);
        if (!active) return;
        const timestep = labels.reduce<number | null>((latest, label) => latest === null ? label : Math.max(latest, label), null);
        setState(timestep === null
          ? { frame: null, message: '아직 시각화 타임스텝이 없습니다.' }
          : { frame: { resultId: result.resultId, fieldName, fields: catalog.fields, timestep }, message: null });
      } catch (error) {
        if (active) setState({ frame: null, message: normalizeApiError(error).userMessage });
      }
    };
    void load();
    return () => { active = false; abort.abort(); unsubscribe(); };
  }, [simulationId, jobId]);

  return state;
}
