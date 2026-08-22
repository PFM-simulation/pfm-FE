'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  DEFAULT_JOB_LOG_LINES,
  getJobLog,
  type JobLogResponse,
} from '@/lib/api/jobs';

interface UseJobLogOptions {
  jobId: string | null;
  enabled: boolean;
  lines?: number;
}

export interface JobLogState {
  data: JobLogResponse | null;
  error: unknown | null;
  isLoading: boolean;
  isRefreshing: boolean;
}

const INITIAL_JOB_LOG_STATE: JobLogState = {
  data: null,
  error: null,
  isLoading: false,
  isRefreshing: false,
};

/** Owns an explicitly requested, cancellable read for one Job log resource. */
export function useJobLog({
  jobId,
  enabled,
  lines = DEFAULT_JOB_LOG_LINES,
}: UseJobLogOptions) {
  const [state, setState] = useState<JobLogState>(INITIAL_JOB_LOG_STATE);
  const requestSequenceRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    requestSequenceRef.current += 1;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    setState(INITIAL_JOB_LOG_STATE);

    return () => {
      requestSequenceRef.current += 1;
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
    };
  }, [enabled, jobId, lines]);

  const refresh = useCallback(async () => {
    if (!enabled || !jobId) return;

    const requestSequence = requestSequenceRef.current + 1;
    requestSequenceRef.current = requestSequence;
    requestControllerRef.current?.abort();

    const requestController = new AbortController();
    requestControllerRef.current = requestController;
    setState(current => ({
      data: current.data,
      error: null,
      isLoading: current.data === null,
      isRefreshing: current.data !== null,
    }));

    try {
      const data = await getJobLog(
        jobId,
        { lines },
        { signal: requestController.signal },
      );
      if (requestSequenceRef.current !== requestSequence) return;

      setState({
        data,
        error: null,
        isLoading: false,
        isRefreshing: false,
      });
    } catch (error) {
      if (
        requestController.signal.aborted
        || requestSequenceRef.current !== requestSequence
      ) return;

      setState(current => ({
        data: current.data,
        error,
        isLoading: false,
        isRefreshing: false,
      }));
    } finally {
      if (requestControllerRef.current === requestController) {
        requestControllerRef.current = null;
      }
    }
  }, [enabled, jobId, lines]);

  return { ...state, refresh };
}
