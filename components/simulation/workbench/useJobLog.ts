'use client';

import { useEffect, useRef, useState } from 'react';

import {
  DEFAULT_JOB_LOG_LINES,
  getJobLog,
  type JobLogResponse,
} from '@/lib/api/jobs';

interface UseJobLogOptions {
  jobId: string | null;
  enabled: boolean;
  lines?: number;
  pollIntervalMs?: number;
}

interface JobLogState {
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

export const JOB_LOG_POLL_INTERVAL_MS = 5_000;

/** Owns sequential polling and cancellation for one Job log resource. */
export function useJobLog({
  jobId,
  enabled,
  lines = DEFAULT_JOB_LOG_LINES,
  pollIntervalMs = JOB_LOG_POLL_INTERVAL_MS,
}: UseJobLogOptions) {
  const [state, setState] = useState<JobLogState>(INITIAL_JOB_LOG_STATE);
  const requestSequenceRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let isDisposed = false;
    let pollTimer: number | null = null;

    requestSequenceRef.current += 1;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    setState(INITIAL_JOB_LOG_STATE);

    if (!enabled || !jobId) return undefined;

    const poll = async (isInitialRequest: boolean) => {
      const requestSequence = requestSequenceRef.current + 1;
      requestSequenceRef.current = requestSequence;
      requestControllerRef.current?.abort();

      const requestController = new AbortController();
      requestControllerRef.current = requestController;
      setState(current => ({
        data: isInitialRequest ? null : current.data,
        error: null,
        isLoading: isInitialRequest,
        isRefreshing: !isInitialRequest,
      }));

      try {
        const data = await getJobLog(
          jobId,
          { lines },
          { signal: requestController.signal },
        );
        if (isDisposed || requestSequenceRef.current !== requestSequence) return;

        setState({
          data,
          error: null,
          isLoading: false,
          isRefreshing: false,
        });
      } catch (error) {
        if (
          isDisposed
          || requestController.signal.aborted
          || requestSequenceRef.current !== requestSequence
        ) return;

        setState(current => ({
          data: isInitialRequest ? null : current.data,
          error,
          isLoading: false,
          isRefreshing: false,
        }));
      } finally {
        if (!isDisposed && requestSequenceRef.current === requestSequence) {
          pollTimer = window.setTimeout(() => void poll(false), pollIntervalMs);
        }
      }
    };

    void poll(true);

    return () => {
      isDisposed = true;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      requestSequenceRef.current += 1;
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
    };
  }, [enabled, jobId, lines, pollIntervalMs]);

  return state;
}
