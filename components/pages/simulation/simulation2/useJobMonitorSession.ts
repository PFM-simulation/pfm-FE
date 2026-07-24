'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type Dispatch,
  type SetStateAction,
} from 'react';

import { getAccessToken, refreshAccessToken } from '@/lib/auth';
import {
  createJobMonitorWebSocketUrl,
  getJob,
  isActiveJobStatus,
  isTerminalJobStatus,
  listJobEvents,
  type JobStatus,
} from '@/lib/api/jobs';
import {
  createJobPollingFailureError,
  isJobPollingFailureError,
  isJobSubmissionUncertaintyError,
  JOB_POLL_FAILURE_NOTICE_THRESHOLD,
  JOB_POLL_INTERVAL_MS,
  JOB_POLL_REQUEST_TIMEOUT_MS,
  JOB_WS_DETAIL_THROTTLE_MS,
  JOB_WS_RECONNECT_DELAYS,
} from './workflowHelpers';
import {
  createJobMonitorPongMessage,
  createJobMonitorSubscribeMessage,
  getStableJobStatus,
  mapJobStatusToWorkflowStage,
  parseJobMonitorMessage,
} from './workflowMappers';
import {
  createJobMonitorToken as createJobMonitorTokenModel,
  invalidateJobMonitorToken as invalidateJobMonitorTokenModel,
  isCurrentJobMonitorToken as isCurrentJobMonitorTokenModel,
} from './jobMonitorSession';
import type {
  JobMonitorToken,
  WorkflowState,
} from './workflowTypes';

interface UseJobMonitorSessionOptions {
  jobStatus: JobStatus | null;
  statusLabels: Record<string, string>;
  setWorkflow: Dispatch<SetStateAction<WorkflowState>>;
  setIsLoading: (loading: boolean) => void;
  checkVisualizationAvailability: (
    simulationId: string,
    opts?: { markChecking?: boolean },
  ) => Promise<string | null>;
}

interface UseJobMonitorSessionResult {
  startJobMonitoring: (jobId: string, simulationId: string) => void;
  stopJobPollingFallback: () => void;
  closeJobMonitorWS: () => void;
  cleanupJobMonitorSession: () => void;
  invalidateJobMonitorToken: (token?: JobMonitorToken | null) => void;
  isCurrentJobMonitorToken: (token?: JobMonitorToken | null) => boolean;
}

const JOB_DETAIL_CACHE_ONLY_SYNC = { sync: false } as const;
const JOB_EVENTS_REALTIME_SYNC = { sync: true } as const;

export function useJobMonitorSession({
  jobStatus,
  statusLabels,
  setWorkflow,
  setIsLoading,
  checkVisualizationAvailability,
}: UseJobMonitorSessionOptions): UseJobMonitorSessionResult {
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const jobPollingInFlightRef = useRef(false);
  const jobPollingFailureCountRef = useRef(0);
  const jobMonitorWsRef = useRef<WebSocket | null>(null);
  const jobMonitorJobIdRef = useRef<string | null>(null);
  const jobMonitorRetryRef = useRef(0);
  const jobMonitorReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jobMonitorManualCloseRef = useRef(false);
  const jobMonitorLastDetailFetchRef = useRef(0);
  const jobMonitorTokenGenerationRef = useRef(0);
  const jobMonitorTokenRef = useRef<JobMonitorToken | null>(null);
  const workflowJobStatusRef = useRef<JobStatus | null>(jobStatus);

  const jobMonitorTokenRefs = useMemo(() => ({
    generationRef: jobMonitorTokenGenerationRef,
    tokenRef: jobMonitorTokenRef,
  }), []);

  useEffect(() => {
    workflowJobStatusRef.current = jobStatus;
  }, [jobStatus]);

  const createJobMonitorToken = useCallback((jobId: string, simulationId: string): JobMonitorToken => (
    createJobMonitorTokenModel(jobMonitorTokenRefs, jobId, simulationId)
  ), [jobMonitorTokenRefs]);

  const isCurrentJobMonitorToken = useCallback((token?: JobMonitorToken | null) => (
    isCurrentJobMonitorTokenModel(jobMonitorTokenRefs, token)
  ), [jobMonitorTokenRefs]);

  const invalidateJobMonitorToken = useCallback((token?: JobMonitorToken | null) => {
    invalidateJobMonitorTokenModel(jobMonitorTokenRefs, token);
  }, [jobMonitorTokenRefs]);

  const stopJobPollingFallback = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    jobPollingInFlightRef.current = false;
    jobPollingFailureCountRef.current = 0;
  }, []);

  const closeJobMonitorWS = useCallback(() => {
    if (jobMonitorReconnectTimerRef.current) {
      clearTimeout(jobMonitorReconnectTimerRef.current);
      jobMonitorReconnectTimerRef.current = null;
    }
    if (jobMonitorWsRef.current) {
      jobMonitorManualCloseRef.current = true;
      jobMonitorWsRef.current.close();
      jobMonitorWsRef.current = null;
    }
    jobMonitorJobIdRef.current = null;
    jobMonitorRetryRef.current = 0;
    jobMonitorLastDetailFetchRef.current = 0;
  }, []);

  const cleanupJobMonitorSession = useCallback(() => {
    stopJobPollingFallback();
    closeJobMonitorWS();
    invalidateJobMonitorToken();
  }, [closeJobMonitorWS, invalidateJobMonitorToken, stopJobPollingFallback]);

  const pollJobStatus = useCallback(async (jobId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    try {
      const data = await getJob(jobId, JOB_DETAIL_CACHE_ONLY_SYNC, { timeoutMs: JOB_POLL_REQUEST_TIMEOUT_MS });
      if (!isCurrentJobMonitorToken(token)) return null;

      jobPollingFailureCountRef.current = 0;
      const observedStatus = getStableJobStatus(workflowJobStatusRef.current, data.status);
      workflowJobStatusRef.current = observedStatus;

      setWorkflow(prev => {
        if (!isCurrentJobMonitorToken(token)) return prev;
        const newJobStatus = getStableJobStatus(prev.jobStatus, data.status);
        const isStaleTerminalRegression =
          isTerminalJobStatus(prev.jobStatus)
          && data.status !== prev.jobStatus;
        const newStage = mapJobStatusToWorkflowStage(newJobStatus, prev.stage);
        const shouldClearPollingFailure = isJobPollingFailureError(prev.errorDetails);
        const shouldClearSubmissionUncertainty = (
          isJobSubmissionUncertaintyError(prev.errorDetails)
          && data.status !== 'submitted'
        );
        const shouldClearTransientError = (
          shouldClearPollingFailure
          || shouldClearSubmissionUncertainty
        );
        workflowJobStatusRef.current = newJobStatus;

        return {
          ...prev,
          jobId: data.jobId || prev.jobId,
          jobStatus: newJobStatus,
          stage: newStage,
          progress: isStaleTerminalRegression
            ? prev.progress
            : data.progress ?? prev.progress,
          resultId: data.resultId ?? prev.resultId,
          currentStep: isStaleTerminalRegression
            ? prev.currentStep
            : data.currentStep || statusLabels[newStage] || prev.currentStep,
          error: isStaleTerminalRegression
            ? prev.error
            : data.errorMessage || (shouldClearTransientError ? null : prev.error),
          errorDetails: isStaleTerminalRegression || !shouldClearTransientError
            ? prev.errorDetails
            : null,
        };
      });

      return observedStatus;
    } catch (err) {
      if (!isCurrentJobMonitorToken(token)) return null;

      const consecutiveFailures = jobPollingFailureCountRef.current + 1;
      jobPollingFailureCountRef.current = consecutiveFailures;

      if (consecutiveFailures >= JOB_POLL_FAILURE_NOTICE_THRESHOLD) {
        const pollingError = createJobPollingFailureError(err, consecutiveFailures);
        setWorkflow(prev => (
          isCurrentJobMonitorToken(token)
            ? {
                ...prev,
                error: pollingError.message,
                errorDetails: pollingError,
                currentStep: '작업 상태 확인 재시도 중',
              }
            : prev
        ));
      }

      return null;
    }
  }, [isCurrentJobMonitorToken, setWorkflow, statusLabels]);

  const fetchJobEvents = useCallback(async (jobId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return;

    try {
      const data = await listJobEvents(jobId, JOB_EVENTS_REALTIME_SYNC, { timeoutMs: JOB_POLL_REQUEST_TIMEOUT_MS });
      if (!isCurrentJobMonitorToken(token)) return;
      setWorkflow(prev => (
        isCurrentJobMonitorToken(token)
          ? { ...prev, events: data.items || [] }
          : prev
      ));
    } catch { /* ignore */ }
  }, [isCurrentJobMonitorToken, setWorkflow]);

  const startJobPollingFallback = useCallback((jobId: string, simulationId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return;

    stopJobPollingFallback();
    let terminalAvailabilityChecks = 0;

    pollIntervalRef.current = setInterval(async () => {
      if (jobPollingInFlightRef.current) return;
      jobPollingInFlightRef.current = true;

      try {
        if (!isCurrentJobMonitorToken(token)) {
          stopJobPollingFallback();
          return;
        }

        await fetchJobEvents(jobId, token);
        if (!isCurrentJobMonitorToken(token)) return;
        const status = await pollJobStatus(jobId, token);
        if (!isCurrentJobMonitorToken(token)) return;
        if (status === null) return;
        const resultId = await checkVisualizationAvailability(simulationId, { markChecking: false });
        if (!isCurrentJobMonitorToken(token)) return;

        if (isTerminalJobStatus(status)) {
          closeJobMonitorWS();
          if ((status === 'completed' || status === 'cancelled') && !resultId) {
            terminalAvailabilityChecks += 1;
            setIsLoading(false);
            if (terminalAvailabilityChecks < 5) return;
          }

          stopJobPollingFallback();
          setIsLoading(false);
          invalidateJobMonitorToken(token);
        }
      } finally {
        jobPollingInFlightRef.current = false;
      }
    }, JOB_POLL_INTERVAL_MS);
  }, [
    checkVisualizationAvailability,
    closeJobMonitorWS,
    fetchJobEvents,
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    pollJobStatus,
    setIsLoading,
    stopJobPollingFallback,
  ]);

  const refreshJobMonitorSnapshot = useCallback(async (jobId: string, simulationId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    await fetchJobEvents(jobId, token);
    if (!isCurrentJobMonitorToken(token)) return null;
    const status = await pollJobStatus(jobId, token);
    if (!isCurrentJobMonitorToken(token)) return null;
    if (status === null) return null;
    const resultId = await checkVisualizationAvailability(simulationId, { markChecking: false });
    if (!isCurrentJobMonitorToken(token)) return null;

    if (isTerminalJobStatus(status)) {
      closeJobMonitorWS();
      if ((status === 'completed' || status === 'cancelled') && !resultId) {
        startJobPollingFallback(jobId, simulationId, token);
      } else {
        stopJobPollingFallback();
        setIsLoading(false);
        invalidateJobMonitorToken(token);
      }
    }

    return status;
  }, [
    checkVisualizationAvailability,
    closeJobMonitorWS,
    fetchJobEvents,
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    pollJobStatus,
    setIsLoading,
    startJobPollingFallback,
    stopJobPollingFallback,
  ]);

  const connectJobMonitorWS = useCallback((jobId: string, simulationId: string, token?: JobMonitorToken | null) => {
    if (typeof WebSocket === 'undefined') return;
    if (!isCurrentJobMonitorToken(token)) return;

    const existingWs = jobMonitorWsRef.current;
    if (
      existingWs
      && jobMonitorJobIdRef.current === jobId
      && (existingWs.readyState === WebSocket.OPEN || existingWs.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (jobMonitorReconnectTimerRef.current) {
      clearTimeout(jobMonitorReconnectTimerRef.current);
      jobMonitorReconnectTimerRef.current = null;
    }

    if (existingWs) {
      jobMonitorManualCloseRef.current = true;
      existingWs.close();
      jobMonitorWsRef.current = null;
    }

    const accessToken = getAccessToken();
    if (!accessToken) return;

    const wsUrl = createJobMonitorWebSocketUrl(jobId, {
      accessToken,
      sync: false,
    });

    jobMonitorManualCloseRef.current = false;
    jobMonitorJobIdRef.current = jobId;

    try {
      const ws = new WebSocket(wsUrl);
      jobMonitorWsRef.current = ws;

      ws.onopen = () => {
        if (!isCurrentJobMonitorToken(token)) {
          ws.close();
          return;
        }
        try {
          ws.send(JSON.stringify(createJobMonitorSubscribeMessage()));
        } catch {
          startJobPollingFallback(jobId, simulationId, token);
          ws.close();
          return;
        }
        jobMonitorRetryRef.current = 0;
        stopJobPollingFallback();
        void refreshJobMonitorSnapshot(jobId, simulationId, token);
      };

      ws.onmessage = (event) => {
        if (!isCurrentJobMonitorToken(token)) return;

        let parsed: unknown = null;
        try {
          parsed = JSON.parse(event.data);
        } catch {
          return;
        }

        const monitorMessage = parseJobMonitorMessage(parsed, {
          jobId,
          simulationId,
        });
        if (!monitorMessage.ok) return;

        if (monitorMessage.message.kind === 'ping') {
          try {
            ws.send(JSON.stringify(createJobMonitorPongMessage()));
          } catch {
            startJobPollingFallback(jobId, simulationId, token);
          }
          return;
        }

        const hint = monitorMessage.message;
        if (hint.status || hint.currentStep || hint.progress !== null || hint.errorMessage) {
          setWorkflow(prev => {
            if (!isCurrentJobMonitorToken(token)) return prev;
            const nextStatus = getStableJobStatus(prev.jobStatus, hint.status);
            const isStaleTerminalRegression =
              isTerminalJobStatus(prev.jobStatus)
              && hint.status !== null
              && hint.status !== prev.jobStatus;
            const nextStage = nextStatus
              ? mapJobStatusToWorkflowStage(nextStatus, prev.stage)
              : prev.stage;
            workflowJobStatusRef.current = nextStatus;

            return {
              ...prev,
              jobStatus: nextStatus,
              stage: nextStage,
              progress: isStaleTerminalRegression
                ? prev.progress
                : hint.progress ?? prev.progress,
              currentStep: isStaleTerminalRegression
                ? prev.currentStep
                : hint.currentStep || statusLabels[nextStage] || prev.currentStep,
              error: isStaleTerminalRegression
                ? prev.error
                : hint.errorMessage || prev.error,
            };
          });
        }

        const observedStatus = getStableJobStatus(workflowJobStatusRef.current, hint.status);
        workflowJobStatusRef.current = observedStatus;
        const shouldFetchNow = hint.status != null && isTerminalJobStatus(observedStatus);
        const now = Date.now();
        if (
          shouldFetchNow
          || now - jobMonitorLastDetailFetchRef.current >= JOB_WS_DETAIL_THROTTLE_MS
        ) {
          jobMonitorLastDetailFetchRef.current = now;
          void refreshJobMonitorSnapshot(jobId, simulationId, token);
        }
      };

      ws.onclose = (event) => {
        if (jobMonitorWsRef.current !== ws) return;
        jobMonitorWsRef.current = null;
        jobMonitorJobIdRef.current = null;

        if (jobMonitorManualCloseRef.current) {
          jobMonitorManualCloseRef.current = false;
          return;
        }

        if (!isCurrentJobMonitorToken(token)) return;

        if (isTerminalJobStatus(workflowJobStatusRef.current)) return;

        if (event.code === 1008 && jobMonitorRetryRef.current < JOB_WS_RECONNECT_DELAYS.length) {
          const delay = JOB_WS_RECONNECT_DELAYS[jobMonitorRetryRef.current];
          jobMonitorRetryRef.current += 1;
          jobMonitorReconnectTimerRef.current = setTimeout(async () => {
            jobMonitorReconnectTimerRef.current = null;
            if (!isCurrentJobMonitorToken(token)) return;
            try {
              await refreshAccessToken();
              if (!isCurrentJobMonitorToken(token)) return;
              connectJobMonitorWS(jobId, simulationId, token);
            } catch {
              startJobPollingFallback(jobId, simulationId, token);
            }
          }, delay);
          return;
        }

        if (isActiveJobStatus(workflowJobStatusRef.current) || event.code === 1013 || event.code === 1000) {
          startJobPollingFallback(jobId, simulationId, token);
        }
      };

      ws.onerror = () => {
        if (jobMonitorWsRef.current !== ws) return;
        if (!isCurrentJobMonitorToken(token)) return;
        if (isActiveJobStatus(workflowJobStatusRef.current)) {
          startJobPollingFallback(jobId, simulationId, token);
        }
      };
    } catch {
      startJobPollingFallback(jobId, simulationId, token);
    }
  }, [
    isCurrentJobMonitorToken,
    refreshJobMonitorSnapshot,
    setWorkflow,
    startJobPollingFallback,
    statusLabels,
    stopJobPollingFallback,
  ]);

  const startJobMonitoring = useCallback((jobId: string, simulationId: string) => {
    const token = createJobMonitorToken(jobId, simulationId);
    startJobPollingFallback(jobId, simulationId, token);
    connectJobMonitorWS(jobId, simulationId, token);
  }, [connectJobMonitorWS, createJobMonitorToken, startJobPollingFallback]);

  useEffect(() => cleanupJobMonitorSession, [cleanupJobMonitorSession]);

  return {
    startJobMonitoring,
    stopJobPollingFallback,
    closeJobMonitorWS,
    cleanupJobMonitorSession,
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
  };
}
