'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { saveBlobDownload } from '@/components/pages/simulation/simulation2/workflowHelpers';
import { idleJobInputPreview, subscribeJobInputPreview, type JobInputPreviewState } from './jobInputPreviewRequest';

export interface JobInputPreviewModel extends JobInputPreviewState {
  retry: () => void;
  download: () => void;
}

/** Owns a visible consumer, not another transport/retry loop; closing releases all private file state. */
export function useJobInputPreview(jobId: string | null, enabled = true): JobInputPreviewModel {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<JobInputPreviewState>(idleJobInputPreview());
  const retryRef = useRef<(() => void) | null>(null);
  const retry = useCallback(() => {
    if (retryRef.current) retryRef.current();
    else setRevision(value => value + 1);
  }, []);

  useEffect(() => {
    if (!jobId || !enabled) {
      setState(idleJobInputPreview());
      return;
    }
    const subscription = subscribeJobInputPreview(jobId, setState);
    retryRef.current = subscription.retry;
    const unsubscribeAuth = subscribeAuthSessionChanged(() => {
      retryRef.current = null;
      setState(idleJobInputPreview(jobId));
    });
    return () => {
      retryRef.current = null;
      subscription.unsubscribe();
      unsubscribeAuth();
    };
  }, [jobId, enabled, revision]);

  const visibleState = enabled && state.jobId === jobId ? state : idleJobInputPreview(jobId);
  const download = useCallback(() => {
    if (!enabled || !jobId || state.jobId !== jobId || state.status !== 'ready' || !state.file) return;
    saveBlobDownload(new Blob([state.file.content], { type: 'text/plain;charset=utf-8' }), state.file.filename);
  }, [enabled, jobId, state]);

  return { ...visibleState, retry, download };
}