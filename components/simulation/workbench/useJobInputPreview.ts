'use client';

import { useCallback, useEffect, useState } from 'react';
import { getHistoricalJobInputFile } from '@/lib/api/jobs';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

interface JobInputPreviewFile {
  title: string;
  filename: string;
  content: string;
}

interface JobInputPreviewState {
  jobId: string | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  file: JobInputPreviewFile | null;
  error: unknown;
}

export interface JobInputPreviewModel extends JobInputPreviewState {
  retry: () => void;
}

/** Reads only the selected Job's stored solver file; selection changes cancel and discard old reads. */
export function useJobInputPreview(jobId: string | null): JobInputPreviewModel {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<JobInputPreviewState>({ jobId: null, status: 'idle', file: null, error: null });
  const retry = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    if (!jobId) {
      setState({ jobId: null, status: 'idle', file: null, error: null });
      return;
    }
    const controller = new AbortController();
    const unsubscribe = subscribeAuthSessionChanged(() => {
      controller.abort();
      setState({ jobId, status: 'idle', file: null, error: null });
    });
    setState({ jobId, status: 'loading', file: null, error: null });
    void getHistoricalJobInputFile(jobId, { signal: controller.signal, timeoutMs: 45_000 })
      .then(response => {
        if (controller.signal.aborted) return;
        setState({ jobId, status: 'ready', file: {
          title: response.title, filename: response.filename, content: response.content,
        }, error: null });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ jobId, status: 'error', file: null, error });
      });
    return () => { controller.abort(); unsubscribe(); };
  }, [jobId, revision]);

  // The effect runs after render: mask the previous file during that intervening render too.
  return {
    ...(state.jobId === jobId ? state : { jobId, status: jobId ? 'loading' as const : 'idle' as const, file: null, error: null }),
    retry,
  };
}
