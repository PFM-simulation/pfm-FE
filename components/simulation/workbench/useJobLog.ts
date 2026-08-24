'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  getJobLog,
  type JobLogResponse,
} from '@/lib/api/jobs';

interface UseJobLogOptions {
  jobId: string | null;
  enabled: boolean;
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

type JobLogReadReason = 'initial' | 'poll' | 'manual';

/** Owns one cancellable, server-paced polling lifecycle for a Job log resource. */
export function useJobLog({
  jobId,
  enabled,
}: UseJobLogOptions) {
  const [state, setState] = useState<JobLogState>(INITIAL_JOB_LOG_STATE);
  const resourceGenerationRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const pollTimeoutRef = useRef<number | null>(null);
  const inFlightRequestRef = useRef<Promise<void> | null>(null);
  const readJobLogRef = useRef<(reason: JobLogReadReason) => Promise<void>>(
    async () => undefined,
  );

  const clearPollTimeout = useCallback(() => {
    if (pollTimeoutRef.current === null) return;
    window.clearTimeout(pollTimeoutRef.current);
    pollTimeoutRef.current = null;
  }, []);

  const readJobLog = useCallback((reason: JobLogReadReason): Promise<void> => {
    if (!enabled || !jobId) return Promise.resolve();

    clearPollTimeout();
    const existingRequest = inFlightRequestRef.current;
    if (existingRequest) return existingRequest;

    const resourceGeneration = resourceGenerationRef.current;
    const requestController = new AbortController();
    requestControllerRef.current = requestController;
    let nextPollDelay: number | null = null;

    setState(current => ({
      data: current.data,
      error: null,
      isLoading: current.data === null,
      isRefreshing: reason === 'manual' && current.data !== null,
    }));

    const request = (async () => {
      try {
        const data = await getJobLog(jobId, { signal: requestController.signal });
        if (
          requestController.signal.aborted
          || resourceGenerationRef.current !== resourceGeneration
        ) return;

        setState({
          data,
          error: null,
          isLoading: false,
          isRefreshing: false,
        });
        if (data.polling) nextPollDelay = data.pollAfterMilliseconds;
      } catch (error) {
        if (
          requestController.signal.aborted
          || resourceGenerationRef.current !== resourceGeneration
        ) return;

        setState(current => ({
          data: current.data,
          error,
          isLoading: false,
          isRefreshing: false,
        }));
      }
    })();

    inFlightRequestRef.current = request;
    const finalizeRequest = () => {
      if (requestControllerRef.current === requestController) {
        requestControllerRef.current = null;
      }
      if (inFlightRequestRef.current === request) {
        inFlightRequestRef.current = null;
      }
      if (
        nextPollDelay !== null
        && !requestController.signal.aborted
        && resourceGenerationRef.current === resourceGeneration
      ) {
        pollTimeoutRef.current = window.setTimeout(() => {
          pollTimeoutRef.current = null;
          void readJobLogRef.current('poll');
        }, nextPollDelay);
      }
    };
    void request.then(finalizeRequest, finalizeRequest);
    return request;
  }, [clearPollTimeout, enabled, jobId]);

  readJobLogRef.current = readJobLog;

  useEffect(() => {
    resourceGenerationRef.current += 1;
    clearPollTimeout();
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    inFlightRequestRef.current = null;
    setState(INITIAL_JOB_LOG_STATE);
    if (enabled && jobId) void readJobLogRef.current('initial');

    return () => {
      resourceGenerationRef.current += 1;
      clearPollTimeout();
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
      inFlightRequestRef.current = null;
    };
  }, [clearPollTimeout, enabled, jobId]);

  const refresh = useCallback(async () => {
    await readJobLogRef.current('manual');
  }, []);

  return { ...state, refresh };
}
