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
  jobId: string | null;
  jobStatus: JobStatus | null;
  statusLabels: Record<string, string>;
  setWorkflow: Dispatch<SetStateAction<WorkflowState>>;
  setIsLoading: (loading: boolean) => void;
  checkVisualizationAvailability: (
    simulationId: string,
    opts?: { markChecking?: boolean },
  ) => Promise<string | null>;
  refreshSimulationStatus: (simulationId: string) => Promise<void>;
}

interface UseJobMonitorSessionResult {
  startJobMonitoring: (jobId: string, simulationId: string) => void;
  stopJobMonitoring: () => void;
  cleanupJobMonitorSession: () => void;
}

const JOB_DETAIL_CACHE_ONLY_SYNC = { sync: false } as const;
const JOB_EVENTS_REALTIME_SYNC = { sync: true } as const;

export function useJobMonitorSession({
  jobId,
  jobStatus,
  statusLabels,
  setWorkflow,
  setIsLoading,
  checkVisualizationAvailability,
  refreshSimulationStatus,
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
  const workflowJobSnapshotRef = useRef<{
    jobId: string | null;
    status: JobStatus | null;
  }>({ jobId, status: jobStatus });

  const jobMonitorTokenRefs = useMemo(() => ({
    generationRef: jobMonitorTokenGenerationRef,
    tokenRef: jobMonitorTokenRef,
  }), []);

  useEffect(() => {
    workflowJobSnapshotRef.current = { jobId, status: jobStatus };
  }, [jobId, jobStatus]);

  const createJobMonitorToken = useCallback((nextJobId: string, simulationId: string): JobMonitorToken => (
    createJobMonitorTokenModel(jobMonitorTokenRefs, nextJobId, simulationId)
  ), [jobMonitorTokenRefs]);

  const isCurrentJobMonitorToken = useCallback((token?: JobMonitorToken | null) => (
    isCurrentJobMonitorTokenModel(jobMonitorTokenRefs, token)
  ), [jobMonitorTokenRefs]);

  const invalidateJobMonitorToken = useCallback((token?: JobMonitorToken | null) => {
    invalidateJobMonitorTokenModel(jobMonitorTokenRefs, token);
  }, [jobMonitorTokenRefs]);

  const stopJobPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    jobPollingInFlightRef.current = false;
    jobPollingFailureCountRef.current = 0;
  }, []);

  const closeJobMonitorWebSocket = useCallback(() => {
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

  const stopJobMonitoring = useCallback(() => {
    stopJobPolling();
    closeJobMonitorWebSocket();
    invalidateJobMonitorToken();
  }, [closeJobMonitorWebSocket, invalidateJobMonitorToken, stopJobPolling]);

  const cleanupJobMonitorSession = useCallback(() => {
    stopJobMonitoring();
  }, [stopJobMonitoring]);

  const pollJobStatus = useCallback(async (nextJobId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    try {
      const data = await getJob(nextJobId, JOB_DETAIL_CACHE_ONLY_SYNC, { timeoutMs: JOB_POLL_REQUEST_TIMEOUT_MS });
      if (!isCurrentJobMonitorToken(token)) return null;

      jobPollingFailureCountRef.current = 0;
      const previousObservedStatus = workflowJobSnapshotRef.current.jobId === nextJobId
        ? workflowJobSnapshotRef.current.status
        : null;
      const observedStatus = getStableJobStatus(previousObservedStatus, data.status);
      workflowJobSnapshotRef.current = { jobId: nextJobId, status: observedStatus };

      setWorkflow(prev => {
        if (!isCurrentJobMonitorToken(token)) return prev;
        const isNewJob = prev.jobId !== nextJobId;
        const previousJobStatus = isNewJob ? null : prev.jobStatus;
        const newJobStatus = getStableJobStatus(previousJobStatus, data.status);
        const isStaleTerminalRegression =
          isTerminalJobStatus(previousJobStatus)
          && data.status !== previousJobStatus;
        const newStage = mapJobStatusToWorkflowStage(newJobStatus, prev.stage);
        const shouldClearPollingFailure = isJobPollingFailureError(prev.errorDetails);
        const shouldClearSubmissionUncertainty = (
          isJobSubmissionUncertaintyError(prev.errorDetails)
          && data.status !== 'submitted'
        );
        const shouldClearTransientError = (
          isNewJob
          || shouldClearPollingFailure
          || shouldClearSubmissionUncertainty
        );
        workflowJobSnapshotRef.current = { jobId: nextJobId, status: newJobStatus };

        return {
          ...prev,
          jobId: data.jobId || nextJobId,
          jobStatus: newJobStatus,
          cancelRequested: isTerminalJobStatus(newJobStatus)
            ? false
            : prev.cancelRequested,
          stage: newStage,
          progress: isNewJob
            ? data.progress ?? 0
            : isStaleTerminalRegression
            ? prev.progress
            : data.progress ?? prev.progress,
          resultId: isNewJob
            ? data.resultId
            : data.resultId ?? prev.resultId,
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

  const fetchJobEvents = useCallback(async (nextJobId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return;

    try {
      const data = await listJobEvents(nextJobId, JOB_EVENTS_REALTIME_SYNC, { timeoutMs: JOB_POLL_REQUEST_TIMEOUT_MS });
      if (!isCurrentJobMonitorToken(token)) return;
      setWorkflow(prev => (
        isCurrentJobMonitorToken(token)
          ? { ...prev, events: data.items || [] }
          : prev
      ));
    } catch {
      // Job detail remains the status source when event synchronization is temporarily unavailable.
    }
  }, [isCurrentJobMonitorToken, setWorkflow]);

  const refreshJobMonitorSnapshot = useCallback(async (
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    await fetchJobEvents(nextJobId, token);
    if (!isCurrentJobMonitorToken(token)) return null;
    const status = await pollJobStatus(nextJobId, token);
    if (!isCurrentJobMonitorToken(token) || status === null) return null;

    if (!isTerminalJobStatus(status)) {
      return { status, resultId: null };
    }

    const [resultId] = await Promise.all([
      checkVisualizationAvailability(simulationId, { markChecking: false }),
      refreshSimulationStatus(simulationId),
    ]);
    if (!isCurrentJobMonitorToken(token)) return null;

    return { status, resultId };
  }, [
    checkVisualizationAvailability,
    fetchJobEvents,
    isCurrentJobMonitorToken,
    pollJobStatus,
    refreshSimulationStatus,
  ]);

  const startJobPollingFallback = useCallback((
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return;

    stopJobPolling();
    let terminalAvailabilityChecks = 0;

    const poll = async () => {
      if (jobPollingInFlightRef.current || !isCurrentJobMonitorToken(token)) return;
      jobPollingInFlightRef.current = true;

      try {
        const snapshot = await refreshJobMonitorSnapshot(nextJobId, simulationId, token);
        if (!snapshot || !isCurrentJobMonitorToken(token)) return;

        if (isTerminalJobStatus(snapshot.status)) {
          closeJobMonitorWebSocket();
          if ((snapshot.status === 'completed' || snapshot.status === 'cancelled') && !snapshot.resultId) {
            terminalAvailabilityChecks += 1;
            setIsLoading(false);
            if (terminalAvailabilityChecks < 5) return;
          }

          stopJobPolling();
          setIsLoading(false);
          invalidateJobMonitorToken(token);
        }
      } finally {
        jobPollingInFlightRef.current = false;
      }
    };

    void poll();
    pollIntervalRef.current = setInterval(() => {
      void poll();
    }, JOB_POLL_INTERVAL_MS);
  }, [
    closeJobMonitorWebSocket,
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    refreshJobMonitorSnapshot,
    setIsLoading,
    stopJobPolling,
  ]);

  const handleWebSocketSnapshot = useCallback(async (
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ) => {
    const snapshot = await refreshJobMonitorSnapshot(nextJobId, simulationId, token);
    if (!snapshot || !isCurrentJobMonitorToken(token) || !isTerminalJobStatus(snapshot.status)) return;

    closeJobMonitorWebSocket();
    if ((snapshot.status === 'completed' || snapshot.status === 'cancelled') && !snapshot.resultId) {
      startJobPollingFallback(nextJobId, simulationId, token);
      return;
    }

    stopJobPolling();
    setIsLoading(false);
    invalidateJobMonitorToken(token);
  }, [
    closeJobMonitorWebSocket,
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    refreshJobMonitorSnapshot,
    setIsLoading,
    startJobPollingFallback,
    stopJobPolling,
  ]);

  const connectJobMonitorWebSocket = useCallback((
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ) => {
    if (typeof WebSocket === 'undefined' || !isCurrentJobMonitorToken(token)) return;

    const existingSocket = jobMonitorWsRef.current;
    if (
      existingSocket
      && jobMonitorJobIdRef.current === nextJobId
      && (
        existingSocket.readyState === WebSocket.OPEN
        || existingSocket.readyState === WebSocket.CONNECTING
      )
    ) {
      return;
    }

    if (jobMonitorReconnectTimerRef.current) {
      clearTimeout(jobMonitorReconnectTimerRef.current);
      jobMonitorReconnectTimerRef.current = null;
    }

    if (existingSocket) {
      jobMonitorManualCloseRef.current = true;
      existingSocket.close();
      jobMonitorWsRef.current = null;
    }

    const accessToken = getAccessToken();
    if (!accessToken) return;

    let socketUrl: string;
    try {
      socketUrl = createJobMonitorWebSocketUrl(nextJobId, {
        accessToken,
        sync: false,
      });
    } catch {
      startJobPollingFallback(nextJobId, simulationId, token);
      return;
    }

    jobMonitorManualCloseRef.current = false;
    jobMonitorJobIdRef.current = nextJobId;

    try {
      const socket = new WebSocket(socketUrl);
      jobMonitorWsRef.current = socket;

      socket.onopen = () => {
        if (!isCurrentJobMonitorToken(token)) {
          socket.close();
          return;
        }

        try {
          socket.send(JSON.stringify(createJobMonitorSubscribeMessage()));
        } catch {
          startJobPollingFallback(nextJobId, simulationId, token);
          socket.close();
          return;
        }

        jobMonitorRetryRef.current = 0;
        stopJobPolling();
        jobMonitorLastDetailFetchRef.current = Date.now();
        void handleWebSocketSnapshot(nextJobId, simulationId, token);
      };

      socket.onmessage = event => {
        if (!isCurrentJobMonitorToken(token)) return;

        let parsed: unknown;
        try {
          parsed = JSON.parse(event.data);
        } catch {
          return;
        }

        const monitorMessage = parseJobMonitorMessage(parsed, {
          jobId: nextJobId,
          simulationId,
        });
        if (!monitorMessage.ok) return;

        if (monitorMessage.message.kind === 'ping') {
          try {
            socket.send(JSON.stringify(createJobMonitorPongMessage()));
          } catch {
            startJobPollingFallback(nextJobId, simulationId, token);
          }
          return;
        }

        const hint = monitorMessage.message;
        if (hint.status || hint.currentStep || hint.progress !== null || hint.errorMessage) {
          setWorkflow(prev => {
            if (!isCurrentJobMonitorToken(token)) return prev;
            const isNewJob = prev.jobId !== nextJobId;
            const previousStatus = isNewJob ? null : prev.jobStatus;
            const nextStatus = getStableJobStatus(previousStatus, hint.status);
            const isStaleTerminalRegression =
              isTerminalJobStatus(previousStatus)
              && hint.status !== null
              && hint.status !== previousStatus;
            const nextStage = nextStatus
              ? mapJobStatusToWorkflowStage(nextStatus, prev.stage)
              : prev.stage;
            workflowJobSnapshotRef.current = { jobId: nextJobId, status: nextStatus };

            return {
              ...prev,
              jobId: nextJobId,
              jobStatus: nextStatus,
              cancelRequested: nextStatus && isTerminalJobStatus(nextStatus)
                ? false
                : prev.cancelRequested,
              stage: nextStage,
              progress: isNewJob
                ? hint.progress ?? 0
                : isStaleTerminalRegression
                ? prev.progress
                : hint.progress ?? prev.progress,
              resultId: isNewJob ? null : prev.resultId,
              currentStep: isStaleTerminalRegression
                ? prev.currentStep
                : hint.currentStep || statusLabels[nextStage] || prev.currentStep,
              error: isStaleTerminalRegression
                ? prev.error
                : hint.errorMessage || (isNewJob ? null : prev.error),
              errorDetails: isNewJob ? null : prev.errorDetails,
            };
          });
        }

        const previousObservedStatus = workflowJobSnapshotRef.current.jobId === nextJobId
          ? workflowJobSnapshotRef.current.status
          : null;
        const observedStatus = getStableJobStatus(previousObservedStatus, hint.status);
        workflowJobSnapshotRef.current = { jobId: nextJobId, status: observedStatus };
        const shouldFetchNow = hint.status !== null && isTerminalJobStatus(observedStatus);
        const now = Date.now();
        if (
          shouldFetchNow
          || now - jobMonitorLastDetailFetchRef.current >= JOB_WS_DETAIL_THROTTLE_MS
        ) {
          jobMonitorLastDetailFetchRef.current = now;
          void handleWebSocketSnapshot(nextJobId, simulationId, token);
        }
      };

      socket.onclose = event => {
        if (jobMonitorWsRef.current !== socket) return;
        jobMonitorWsRef.current = null;
        jobMonitorJobIdRef.current = null;

        if (jobMonitorManualCloseRef.current) {
          jobMonitorManualCloseRef.current = false;
          return;
        }
        if (!isCurrentJobMonitorToken(token)) return;

        const observedStatus = workflowJobSnapshotRef.current.jobId === nextJobId
          ? workflowJobSnapshotRef.current.status
          : null;
        if (isTerminalJobStatus(observedStatus)) return;

        startJobPollingFallback(nextJobId, simulationId, token);

        if (event.code === 1008 && jobMonitorRetryRef.current < JOB_WS_RECONNECT_DELAYS.length) {
          const delay = JOB_WS_RECONNECT_DELAYS[jobMonitorRetryRef.current];
          jobMonitorRetryRef.current += 1;
          jobMonitorReconnectTimerRef.current = setTimeout(async () => {
            jobMonitorReconnectTimerRef.current = null;
            if (!isCurrentJobMonitorToken(token)) return;
            try {
              await refreshAccessToken();
              if (!isCurrentJobMonitorToken(token)) return;
              connectJobMonitorWebSocket(nextJobId, simulationId, token);
            } catch {
              startJobPollingFallback(nextJobId, simulationId, token);
            }
          }, delay);
        }
      };

      socket.onerror = () => {
        if (jobMonitorWsRef.current !== socket || !isCurrentJobMonitorToken(token)) return;
        startJobPollingFallback(nextJobId, simulationId, token);
      };
    } catch {
      startJobPollingFallback(nextJobId, simulationId, token);
    }
  }, [
    handleWebSocketSnapshot,
    isCurrentJobMonitorToken,
    setWorkflow,
    startJobPollingFallback,
    statusLabels,
    stopJobPolling,
  ]);

  const startJobMonitoring = useCallback((nextJobId: string, simulationId: string) => {
    if (workflowJobSnapshotRef.current.jobId !== nextJobId) {
      workflowJobSnapshotRef.current = { jobId: nextJobId, status: null };
    }
    const token = createJobMonitorToken(nextJobId, simulationId);
    startJobPollingFallback(nextJobId, simulationId, token);
    connectJobMonitorWebSocket(nextJobId, simulationId, token);
  }, [connectJobMonitorWebSocket, createJobMonitorToken, startJobPollingFallback]);

  useEffect(() => cleanupJobMonitorSession, [cleanupJobMonitorSession]);

  return {
    startJobMonitoring,
    stopJobMonitoring,
    cleanupJobMonitorSession,
  };
}
