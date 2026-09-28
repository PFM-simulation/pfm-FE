'use client';

import { useEffect, useState } from 'react';
import { getJobVisualizationPreview, type JobVisualizationPreview } from '@/lib/api/visualizationPreview';
import { normalizeApiError } from '@/lib/api/errors';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

interface PreviewState {
  frame: JobVisualizationPreview | null;
  message: string | null;
}

/** A hover reads the DB image and parameter template without selecting or rendering a VTK frame. */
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
    void getJobVisualizationPreview(jobId, { signal: abort.signal }).then(frame => {
      if (active) setState({ frame, message: frame ? null : '아직 직접 확인한 시각화 이미지가 없습니다.' });
    }).catch(error => {
      if (active) setState({ frame: null, message: normalizeApiError(error).userMessage });
    });
    return () => { active = false; abort.abort(); unsubscribe(); };
  }, [simulationId, jobId]);
  return state;
}
