'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type Dispatch,
  type SetStateAction,
} from 'react';

import {
  createJobMonitorSubscribeMessage,
  createJobMonitorWebSocketUrl,
  getJob,
  isTerminalJobStatus,
  listJobEvents,
  parseJobMonitorServerMessage,
  type JobStatus,
} from '@/lib/api/jobs';
import { refreshAccessToken } from '@/lib/auth';
import { authTokenStorage } from '@/lib/authTokenStorage';
import {
  createJobPollingFailureError,
  isJobPollingFailureError,
  isJobSubmissionUncertaintyError,
  JOB_MONITOR_WS_RECONNECT_BASE_DELAY_MS,
  JOB_MONITOR_WS_RECONNECT_MAX_DELAY_MS,
  JOB_MONITOR_WS_SAFETY_POLL_INTERVAL_MS,
  JOB_POLL_FAILURE_NOTICE_THRESHOLD,
  JOB_POLL_INTERVAL_MS,
  JOB_POLL_REQUEST_TIMEOUT_MS,
  RESULT_MATERIALIZATION_POLL_INITIAL_DELAY_MS,
  RESULT_MATERIALIZATION_POLL_MAX_ATTEMPTS,
  RESULT_MATERIALIZATION_POLL_MAX_DELAY_MS,
  RESULT_MATERIALIZATION_POLL_MAX_DURATION_MS,
} from './workflowHelpers';
import {
  getStableJobStatus,
  mapJobStatusToWorkflowStage,
} from './workflowMappers';
import {
  createJobMonitorToken as createJobMonitorTokenModel,
  invalidateJobMonitorToken as invalidateJobMonitorTokenModel,
  isCurrentJobMonitorToken as isCurrentJobMonitorTokenModel,
} from './jobMonitorSession';
import type {
  JobMonitorToken,
  ResultAvailabilityRefresh,
  WorkflowState,
} from './workflowTypes';

interface UseJobMonitorSessionOptions {
  jobId: string | null;
  jobStatus: JobStatus | null;
  statusLabels: Record<string, string>;
  setWorkflow: Dispatch<SetStateAction<WorkflowState>>;
  refreshVisualizationAvailability: (
    simulationId: string,
    opts?: {
      markChecking?: boolean;
      expectedJobId?: string | null;
      afterMutation?: boolean;
      keepCheckingIfMissing?: boolean;
    },
  ) => Promise<ResultAvailabilityRefresh>;
  refreshSimulationStatus: (
    simulationId: string,
    expectedJobId?: string | null,
  ) => Promise<boolean>;
  refreshSimulationListForTerminalJob: (
    simulationId: string,
    jobId: string,
    status: JobStatus,
  ) => Promise<boolean>;
}

interface UseJobMonitorSessionResult {
  startJobMonitoring: (jobId: string, simulationId: string) => void;
  refreshTerminalJob: (jobId: string, simulationId: string) => void;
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
  refreshVisualizationAvailability,
  refreshSimulationStatus,
  refreshSimulationListForTerminalJob,
}: UseJobMonitorSessionOptions): UseJobMonitorSessionResult {
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const jobMonitorWebSocketRef = useRef<WebSocket | null>(null);
  const jobMonitorWebSocketReconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jobMonitorWebSocketReconnectAttemptRef = useRef(0);
  const jobMonitorPolicyRefreshAttemptedRef = useRef(false);
  const terminalAvailabilityAttemptRef = useRef(0);
  const terminalAvailabilityStartedAtRef = useRef<number | null>(null);
  const terminalResultMaterializedRef = useRef(false);
  const terminalConvergenceStatusRef = useRef<JobStatus | null>(null);
  const terminalAvailabilityTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jobPollingInFlightGenerationRef = useRef<number | null>(null);
  const jobPollingPendingGenerationRef = useRef<number | null>(null);
  const jobPollingFailureCountRef = useRef(0);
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
    jobPollingInFlightGenerationRef.current = null;
    jobPollingPendingGenerationRef.current = null;
    jobPollingFailureCountRef.current = 0;
  }, []);

  const stopTerminalAvailabilityPolling = useCallback(() => {
    if (terminalAvailabilityTimeoutRef.current) {
      clearTimeout(terminalAvailabilityTimeoutRef.current);
      terminalAvailabilityTimeoutRef.current = null;
    }
    terminalAvailabilityAttemptRef.current = 0;
    terminalAvailabilityStartedAtRef.current = null;
    terminalResultMaterializedRef.current = false;
    terminalConvergenceStatusRef.current = null;
  }, []);

  const stopJobMonitorWebSocket = useCallback(() => {
    if (jobMonitorWebSocketReconnectTimeoutRef.current) {
      clearTimeout(jobMonitorWebSocketReconnectTimeoutRef.current);
      jobMonitorWebSocketReconnectTimeoutRef.current = null;
    }

    const socket = jobMonitorWebSocketRef.current;
    jobMonitorWebSocketRef.current = null;
    jobMonitorWebSocketReconnectAttemptRef.current = 0;
    jobMonitorPolicyRefreshAttemptedRef.current = false;
    if (!socket) return;

    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    if (socket.readyState === 0 || socket.readyState === 1) {
      socket.close(1000, 'job monitor stopped');
    }
  }, []);

  const stopJobMonitoring = useCallback(() => {
    stopJobPolling();
    stopTerminalAvailabilityPolling();
    stopJobMonitorWebSocket();
    invalidateJobMonitorToken();
  }, [
    invalidateJobMonitorToken,
    stopJobMonitorWebSocket,
    stopJobPolling,
    stopTerminalAvailabilityPolling,
  ]);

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
        if (token && prev.simulationId !== token.simulationId) return prev;
        const isNewJob = prev.jobId !== nextJobId;
        const previousJobStatus = isNewJob ? null : prev.jobStatus;
        const newJobStatus = getStableJobStatus(previousJobStatus, data.status);
        const isStaleTerminalRegression =
          isTerminalJobStatus(previousJobStatus)
          && !isTerminalJobStatus(data.status);
        const isTerminalCorrection =
          isTerminalJobStatus(previousJobStatus)
          && isTerminalJobStatus(data.status)
          && previousJobStatus !== data.status;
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
          || isTerminalCorrection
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
        setWorkflow(prev => {
          if (!isCurrentJobMonitorToken(token)) return prev;
          if (token && prev.simulationId !== token.simulationId) return prev;
          return {
            ...prev,
            error: pollingError.message,
            errorDetails: pollingError,
            currentStep: '작업 상태 확인 재시도 중',
          };
        });
      }

      return null;
    }
  }, [isCurrentJobMonitorToken, setWorkflow, statusLabels]);

  const fetchJobEvents = useCallback(async (nextJobId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return false;

    try {
      const data = await listJobEvents(nextJobId, JOB_EVENTS_REALTIME_SYNC, { timeoutMs: JOB_POLL_REQUEST_TIMEOUT_MS });
      if (!isCurrentJobMonitorToken(token)) return false;
      setWorkflow(prev => {
        if (!isCurrentJobMonitorToken(token)) return prev;
        if (token && prev.simulationId !== token.simulationId) return prev;
        return { ...prev, events: data.items || [] };
      });
      return true;
    } catch {
      // Job detail remains the status source when event synchronization is temporarily unavailable.
      return false;
    }
  }, [isCurrentJobMonitorToken, setWorkflow]);

  const refreshJobMonitorSnapshot = useCallback(async (
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    // The sync request refreshes the backend source of truth first. The following
    // cache-only detail read must stay ordered after it; the browser never invents status values.
    const eventsSynced = await fetchJobEvents(nextJobId, token);
    if (!isCurrentJobMonitorToken(token)) return null;
    const status = await pollJobStatus(nextJobId, token);
    if (!isCurrentJobMonitorToken(token) || status === null) return null;

    if (!isTerminalJobStatus(status)) {
      return {
        status,
        resultId: null,
        resultMaterialized: false,
        simulationRefreshed: false,
        statusConfirmedAfterResult: true,
        eventsSynced,
        resultDomainSynced: false,
        converged: false,
      };
    }

    const resultAvailability = await refreshVisualizationAvailability(simulationId, {
      markChecking: false,
      expectedJobId: nextJobId,
      afterMutation: true,
      keepCheckingIfMissing: status === 'completed',
    });
    if (!isCurrentJobMonitorToken(token)) return null;
    // Result-domain synchronization can correct the Job and parent Simulation.
    // Re-read both only after that synchronization has completed so monitor
    // shutdown cannot freeze a pre-materialization terminal snapshot.
    const statusAfterResult = await pollJobStatus(nextJobId, token);
    if (!isCurrentJobMonitorToken(token)) return null;
    const statusConfirmedAfterResult = statusAfterResult !== null
      && isTerminalJobStatus(statusAfterResult);
    const canonicalStatus = statusConfirmedAfterResult ? statusAfterResult : status;
    if (canonicalStatus !== 'completed' && !resultAvailability.visualizableResultId) {
      setWorkflow(prev => prev.simulationId === simulationId
        && prev.jobId === nextJobId
        && prev.visualizationAvailability === 'checking'
        ? { ...prev, visualizationAvailability: 'unavailable' }
        : prev);
    }
    const simulationRefreshed = await refreshSimulationStatus(simulationId, nextJobId);
    if (!isCurrentJobMonitorToken(token)) return null;
    const terminalListsRefreshed = await refreshSimulationListForTerminalJob(
      simulationId,
      nextJobId,
      canonicalStatus,
    );
    if (!isCurrentJobMonitorToken(token)) return null;
    const converged = eventsSynced
      && resultAvailability.succeeded
      && statusConfirmedAfterResult
      && simulationRefreshed
      && terminalListsRefreshed
      && (canonicalStatus !== 'completed' || resultAvailability.materialized);

    return {
      status: canonicalStatus,
      resultId: resultAvailability.visualizableResultId,
      resultMaterialized: resultAvailability.materialized,
      simulationRefreshed,
      statusConfirmedAfterResult,
      eventsSynced,
      resultDomainSynced: resultAvailability.succeeded,
      converged,
    };
  }, [
    refreshVisualizationAvailability,
    fetchJobEvents,
    isCurrentJobMonitorToken,
    pollJobStatus,
    refreshSimulationListForTerminalJob,
    refreshSimulationStatus,
    setWorkflow,
  ]);

  const refreshMonitoredJobRef = useRef<(
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ) => Promise<void>>(() => Promise.resolve());

  const refreshTerminalAvailabilityRef = useRef<(
    nextJobId: string,
    simulationId: string,
    token: JobMonitorToken,
  ) => Promise<void>>(() => Promise.resolve());

  const scheduleTerminalAvailabilityRefresh = useCallback((
    nextJobId: string,
    simulationId: string,
    token: JobMonitorToken,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return;
    const now = Date.now();
    const startedAt = terminalAvailabilityStartedAtRef.current ?? now;
    terminalAvailabilityStartedAtRef.current = startedAt;
    const attempt = terminalAvailabilityAttemptRef.current;
    if (
      attempt >= RESULT_MATERIALIZATION_POLL_MAX_ATTEMPTS
      || now - startedAt >= RESULT_MATERIALIZATION_POLL_MAX_DURATION_MS
    ) {
      stopTerminalAvailabilityPolling();
      invalidateJobMonitorToken(token);
      setWorkflow(prev => prev.simulationId === simulationId
        && prev.jobId === nextJobId
        ? {
            ...prev,
            visualizationAvailability: prev.jobStatus === 'completed'
              && !prev.visualizableResultId
              ? 'checking'
              : prev.visualizationAvailability,
            currentStep: prev.jobStatus === 'completed'
              && !prev.visualizableResultId
              ? '결과 동기화 대기 중입니다. 새로고침하거나 탭으로 다시 돌아오면 확인을 재개합니다.'
              : '최종 작업 상태 동기화를 일시 중단했습니다. 새로고침하거나 탭으로 다시 돌아오면 확인을 재개합니다.',
          }
        : prev);
      return;
    }
    if (terminalAvailabilityTimeoutRef.current) {
      clearTimeout(terminalAvailabilityTimeoutRef.current);
    }
    const delay = Math.min(
      RESULT_MATERIALIZATION_POLL_INITIAL_DELAY_MS * (2 ** Math.min(attempt, 4)),
      RESULT_MATERIALIZATION_POLL_MAX_DELAY_MS,
    );
    terminalAvailabilityAttemptRef.current = attempt + 1;
    terminalAvailabilityTimeoutRef.current = setTimeout(() => {
      terminalAvailabilityTimeoutRef.current = null;
      void refreshTerminalAvailabilityRef.current(nextJobId, simulationId, token);
    }, delay);
  }, [
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    setWorkflow,
    stopTerminalAvailabilityPolling,
  ]);

  const refreshTerminalAvailability = useCallback(async (
    nextJobId: string,
    simulationId: string,
    token: JobMonitorToken,
  ): Promise<void> => {
    if (!isCurrentJobMonitorToken(token)) return;

    try {
      const snapshot = await refreshJobMonitorSnapshot(nextJobId, simulationId, token);
      if (!isCurrentJobMonitorToken(token)) return;
      if (snapshot && isTerminalJobStatus(snapshot.status)) {
        terminalConvergenceStatusRef.current = snapshot.status;
        terminalResultMaterializedRef.current = snapshot.status !== 'completed'
          || snapshot.resultMaterialized;
        if (snapshot.converged) {
          stopTerminalAvailabilityPolling();
          invalidateJobMonitorToken(token);
          return;
        }
      }
    } catch {
      // Every ordered convergence stage is retryable within the bounded policy.
    }

    if (isCurrentJobMonitorToken(token)) {
      scheduleTerminalAvailabilityRefresh(nextJobId, simulationId, token);
    }
  }, [
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    refreshJobMonitorSnapshot,
    scheduleTerminalAvailabilityRefresh,
    stopTerminalAvailabilityPolling,
  ]);
  refreshTerminalAvailabilityRef.current = refreshTerminalAvailability;

  const refreshMonitoredJob = useCallback(async (
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ): Promise<void> => {
    const pollingGeneration = token?.generation ?? jobMonitorTokenGenerationRef.current;
    if (!isCurrentJobMonitorToken(token)) return;
    if (jobPollingInFlightGenerationRef.current !== null) {
      if (jobPollingInFlightGenerationRef.current === pollingGeneration) {
        jobPollingPendingGenerationRef.current = pollingGeneration;
      }
      return;
    }

    jobPollingInFlightGenerationRef.current = pollingGeneration;

    try {
      const snapshot = await refreshJobMonitorSnapshot(nextJobId, simulationId, token);
      if (!snapshot || !isCurrentJobMonitorToken(token)) return;

      if (isTerminalJobStatus(snapshot.status)) {
        stopJobPolling();
        stopJobMonitorWebSocket();
        terminalConvergenceStatusRef.current = snapshot.status;
        terminalResultMaterializedRef.current = snapshot.status !== 'completed'
          || snapshot.resultMaterialized;
        if (!snapshot.converged && token) {
          scheduleTerminalAvailabilityRefresh(nextJobId, simulationId, token);
          return;
        }
        stopTerminalAvailabilityPolling();
        invalidateJobMonitorToken(token);
      }
    } finally {
      const shouldRunTrailingRefresh = (
        jobPollingInFlightGenerationRef.current === pollingGeneration
        && jobPollingPendingGenerationRef.current === pollingGeneration
        && isCurrentJobMonitorToken(token)
      );
      if (jobPollingInFlightGenerationRef.current === pollingGeneration) {
        jobPollingInFlightGenerationRef.current = null;
      }
      if (jobPollingPendingGenerationRef.current === pollingGeneration) {
        jobPollingPendingGenerationRef.current = null;
      }
      if (shouldRunTrailingRefresh) {
        void refreshMonitoredJobRef.current(nextJobId, simulationId, token);
      }
    }
  }, [
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    refreshJobMonitorSnapshot,
    scheduleTerminalAvailabilityRefresh,
    stopJobMonitorWebSocket,
    stopJobPolling,
    stopTerminalAvailabilityPolling,
  ]);
  refreshMonitoredJobRef.current = refreshMonitoredJob;

  const startJobPolling = useCallback((
    nextJobId: string,
    simulationId: string,
    token: JobMonitorToken,
    intervalMs = JOB_POLL_INTERVAL_MS,
    immediately = true,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return;

    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (immediately) {
      void refreshMonitoredJob(nextJobId, simulationId, token);
    }
    pollIntervalRef.current = setInterval(() => {
      void refreshMonitoredJob(nextJobId, simulationId, token);
    }, intervalMs);
  }, [isCurrentJobMonitorToken, refreshMonitoredJob]);

  const connectJobMonitorWebSocketRef = useRef<(
    nextJobId: string,
    simulationId: string,
    token: JobMonitorToken,
  ) => void>(() => {});

  const connectJobMonitorWebSocket = useCallback((
    nextJobId: string,
    simulationId: string,
    token: JobMonitorToken,
  ) => {
    if (!isCurrentJobMonitorToken(token) || typeof WebSocket === 'undefined') return;

    const accessToken = authTokenStorage.readAccessToken();
    if (!accessToken) return;

    let socket: WebSocket;
    try {
      socket = new WebSocket(createJobMonitorWebSocketUrl(nextJobId, {
        accessToken,
        sync: true,
      }));
    } catch {
      return;
    }

    const previousSocket = jobMonitorWebSocketRef.current;
    if (previousSocket) {
      previousSocket.onclose = null;
      previousSocket.close(1000, 'job monitor replaced');
    }
    jobMonitorWebSocketRef.current = socket;

    socket.onopen = () => {
      if (
        jobMonitorWebSocketRef.current !== socket
        || !isCurrentJobMonitorToken(token)
      ) return;

      socket.send(JSON.stringify(createJobMonitorSubscribeMessage()));
      startJobPolling(
        nextJobId,
        simulationId,
        token,
        JOB_MONITOR_WS_SAFETY_POLL_INTERVAL_MS,
        false,
      );
    };

    socket.onmessage = (event) => {
      if (
        jobMonitorWebSocketRef.current !== socket
        || !isCurrentJobMonitorToken(token)
      ) return;

      const message = parseJobMonitorServerMessage(event.data);
      if (!message) return;
      if (message.jobId !== nextJobId) return;
      if (message.simulationId !== simulationId) return;

      // Only a validated non-error message proves that the accepted socket
      // reached a usable application session. Handshake failures can emit a
      // public error immediately before 1013, so those must retain backoff.
      if (message.type !== 'error') {
        jobMonitorWebSocketReconnectAttemptRef.current = 0;
        jobMonitorPolicyRefreshAttemptedRef.current = false;
      }

      if (message.type === 'ping') {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'pong' }));
        }
        return;
      }

      // WebSocket status values are upstream notifications. The ordered
      // events/detail HTTP snapshot remains the canonical frontend DTO source.
      if (message.type === 'status' || message.type === 'error') {
        void refreshMonitoredJob(nextJobId, simulationId, token);
      }
    };

    socket.onerror = () => {
      // `close` owns fallback polling and reconnect. Do not surface raw socket
      // errors because browser events may include sensitive URL query data.
    };

    socket.onclose = (event) => {
      if (jobMonitorWebSocketRef.current === socket) {
        jobMonitorWebSocketRef.current = null;
      }
      if (!isCurrentJobMonitorToken(token)) return;

      startJobPolling(nextJobId, simulationId, token, JOB_POLL_INTERVAL_MS, true);

      const reconnect = async () => {
        if (event.code === 4000) {
          // The upstream subscribe deadline/protocol contract was not met.
          // Retrying the same client payload would loop; canonical HTTP
          // fallback remains active for this monitor generation.
          return;
        }
        if (event.code === 1008) {
          if (jobMonitorPolicyRefreshAttemptedRef.current) {
            // 1008 also represents permanent access/resource failures. After
            // one refresh attempt without an intervening usable message, keep
            // canonical HTTP fallback and avoid a refresh/reconnect loop.
            return;
          }
          jobMonitorPolicyRefreshAttemptedRef.current = true;
          try {
            await refreshAccessToken();
          } catch {
            // HTTP polling retains its own reactive refresh/logout behavior.
            return;
          }
        }
        if (!isCurrentJobMonitorToken(token)) return;

        const attempt = jobMonitorWebSocketReconnectAttemptRef.current;
        const delay = Math.min(
          JOB_MONITOR_WS_RECONNECT_BASE_DELAY_MS * (2 ** attempt),
          JOB_MONITOR_WS_RECONNECT_MAX_DELAY_MS,
        );
        jobMonitorWebSocketReconnectAttemptRef.current = attempt + 1;
        jobMonitorWebSocketReconnectTimeoutRef.current = setTimeout(() => {
          jobMonitorWebSocketReconnectTimeoutRef.current = null;
          connectJobMonitorWebSocketRef.current(nextJobId, simulationId, token);
        }, delay);
      };

      void reconnect();
    };
  }, [
    isCurrentJobMonitorToken,
    refreshMonitoredJob,
    startJobPolling,
  ]);
  connectJobMonitorWebSocketRef.current = connectJobMonitorWebSocket;

  const startJobMonitoring = useCallback((nextJobId: string, simulationId: string) => {
    const currentToken = jobMonitorTokenRef.current;
    if (
      currentToken?.jobId === nextJobId
      && currentToken.simulationId === simulationId
      && isCurrentJobMonitorToken(currentToken)
    ) return;
    stopJobPolling();
    stopTerminalAvailabilityPolling();
    stopJobMonitorWebSocket();
    if (workflowJobSnapshotRef.current.jobId !== nextJobId) {
      workflowJobSnapshotRef.current = { jobId: nextJobId, status: null };
    }
    jobMonitorPolicyRefreshAttemptedRef.current = false;
    const token = createJobMonitorToken(nextJobId, simulationId);
    startJobPolling(nextJobId, simulationId, token);
    connectJobMonitorWebSocket(nextJobId, simulationId, token);
  }, [
    connectJobMonitorWebSocket,
    createJobMonitorToken,
    isCurrentJobMonitorToken,
    startJobPolling,
    stopJobMonitorWebSocket,
    stopJobPolling,
    stopTerminalAvailabilityPolling,
  ]);

  const refreshTerminalJob = useCallback((nextJobId: string, simulationId: string) => {
    const currentToken = jobMonitorTokenRef.current;
    if (
      currentToken?.jobId === nextJobId
      && currentToken.simulationId === simulationId
      && isCurrentJobMonitorToken(currentToken)
    ) return;
    stopJobMonitoring();
    if (workflowJobSnapshotRef.current.jobId !== nextJobId) {
      workflowJobSnapshotRef.current = { jobId: nextJobId, status: null };
    }
    const token = createJobMonitorToken(nextJobId, simulationId);
    void refreshTerminalAvailabilityRef.current(nextJobId, simulationId, token);
  }, [createJobMonitorToken, isCurrentJobMonitorToken, stopJobMonitoring]);

  useEffect(() => cleanupJobMonitorSession, [cleanupJobMonitorSession]);

  return {
    startJobMonitoring,
    refreshTerminalJob,
    stopJobMonitoring,
    cleanupJobMonitorSession,
  };
}
