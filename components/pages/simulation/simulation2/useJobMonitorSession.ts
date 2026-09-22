'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

import {
  getJob,
  isTerminalJobStatus,
  listJobEvents,
  type JobStatus,
} from '@/lib/api/jobs';
import {
  subscribeJobMonitor,
  type JobMonitorEvent,
} from '@/lib/api/jobMonitor';
import {
  WebSocketClientError,
  type WebSocketSubscription,
} from '@/lib/api/websocket';
import {
  isJobSubmissionUncertaintyError,
  RESULT_MATERIALIZATION_RECONCILIATION_INITIAL_DELAY_MS,
  RESULT_MATERIALIZATION_RECONCILIATION_MAX_ATTEMPTS,
  RESULT_MATERIALIZATION_RECONCILIATION_MAX_DELAY_MS,
  RESULT_MATERIALIZATION_RECONCILIATION_MAX_DURATION_MS,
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
import { useJobRefreshFeedback, type JobRefreshFeedback } from './useJobRefreshFeedback';

interface UseJobMonitorSessionOptions {
  userId?: string | null;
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
  clusterDirectory: string | null;
  refreshFeedback: JobRefreshFeedback;
  retryJobRefresh: () => void;
  startJobMonitoring: (jobId: string, simulationId: string) => void;
  refreshTerminalJob: (jobId: string, simulationId: string) => void;
  stopJobMonitoring: () => void;
  cleanupJobMonitorSession: () => void;
}

const JOB_DETAIL_CACHE_ONLY_SYNC = { sync: false } as const;
const JOB_EVENTS_EVENT_SYNC = { sync: true } as const;
const JOB_MONITOR_RECOVERY_REQUEST_TIMEOUT_MS = 10_000;
const JOB_MONITOR_STREAM_OPERATION = 'jobMonitorWebSocket';

function isJobSnapshotRefreshEvent(event: JobMonitorEvent): boolean {
  return event.type === 'status'
    || event.type === 'outputs_snapshot'
    || event.type === 'output_changed';
}

export function useJobMonitorSession({
  userId = null,
  jobId,
  jobStatus,
  statusLabels,
  setWorkflow,
  refreshVisualizationAvailability,
  refreshSimulationStatus,
  refreshSimulationListForTerminalJob,
}: UseJobMonitorSessionOptions): UseJobMonitorSessionResult {
  const [clusterJob, setClusterJob] = useState<{
    userId: string | null;
    jobId: string;
    labJobId: string | null;
  } | null>(null);
  const { state: refreshFeedback, begin: beginRefresh, fail: failRefresh, success: recordStatusSuccess,
    finish: finishRefresh, cancel: cancelRefresh, reset: resetRefresh, allowManual, defer: deferRefresh } = useJobRefreshFeedback();
  const jobMonitorSubscriptionRef = useRef<WebSocketSubscription | null>(null);
  const terminalAvailabilityAttemptRef = useRef(0);
  const terminalAvailabilityStartedAtRef = useRef<number | null>(null);
  const terminalAvailabilityTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jobRefreshInFlightGenerationRef = useRef<number | null>(null);
  const jobRefreshPendingGenerationRef = useRef<number | null>(null);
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

  const stopJobMonitorConnection = useCallback(() => {
    cancelRefresh();
    jobMonitorSubscriptionRef.current?.cleanup();
    jobMonitorSubscriptionRef.current = null;
    jobRefreshInFlightGenerationRef.current = null;
    jobRefreshPendingGenerationRef.current = null;
  }, [cancelRefresh]);

  const stopTerminalAvailabilityReconciliation = useCallback(() => {
    if (terminalAvailabilityTimeoutRef.current) {
      clearTimeout(terminalAvailabilityTimeoutRef.current);
      terminalAvailabilityTimeoutRef.current = null;
    }
    terminalAvailabilityAttemptRef.current = 0;
    terminalAvailabilityStartedAtRef.current = null;
  }, []);

  const stopJobMonitoring = useCallback(() => {
    stopJobMonitorConnection();
    stopTerminalAvailabilityReconciliation();
    invalidateJobMonitorToken();
  }, [
    invalidateJobMonitorToken,
    stopJobMonitorConnection,
    stopTerminalAvailabilityReconciliation,
  ]);

  const cleanupJobMonitorSession = useCallback(() => {
    stopJobMonitoring();
    resetRefresh();
  }, [stopJobMonitoring, resetRefresh]);

  const refreshJobStatusSnapshot = useCallback(async (
    nextJobId: string,
    token?: JobMonitorToken | null,
    signal?: AbortSignal,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    try {
      const data = await getJob(nextJobId, JOB_DETAIL_CACHE_ONLY_SYNC, {
        timeoutMs: JOB_MONITOR_RECOVERY_REQUEST_TIMEOUT_MS,
        signal,
      });
      signal?.throwIfAborted();
      if (!isCurrentJobMonitorToken(token)) return null;

      setClusterJob({ userId, jobId: nextJobId, labJobId: data.labJobId });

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
        const shouldClearMonitorFailure = (
          prev.errorDetails?.details?.operation === JOB_MONITOR_STREAM_OPERATION
        );
        const shouldClearSubmissionUncertainty = (
          isJobSubmissionUncertaintyError(prev.errorDetails)
          && data.status !== 'submitted'
        );
        const shouldClearTransientError = (
          isNewJob
          || shouldClearMonitorFailure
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
    } catch (error) {
      if (signal && isCurrentJobMonitorToken(token)) failRefresh(error, signal);
      return null;
    }
  }, [isCurrentJobMonitorToken, setWorkflow, statusLabels, failRefresh, userId]);

  const fetchJobEvents = useCallback(async (
    nextJobId: string,
    token?: JobMonitorToken | null,
    signal?: AbortSignal,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return false;

    try {
      const data = await listJobEvents(
        nextJobId,
        JOB_EVENTS_EVENT_SYNC,
        {
          timeoutMs: JOB_MONITOR_RECOVERY_REQUEST_TIMEOUT_MS,
          signal,
        },
      );
      signal?.throwIfAborted();
      if (!isCurrentJobMonitorToken(token)) return false;
      setWorkflow(prev => {
        if (!isCurrentJobMonitorToken(token)) return prev;
        if (token && prev.simulationId !== token.simulationId) return prev;
        return { ...prev, events: data.items || [] };
      });
      return true;
    } catch (error) {
      if (signal && isCurrentJobMonitorToken(token)) failRefresh(error, signal);
      // Job detail remains the status source when event synchronization is temporarily unavailable.
      return false;
    }
  }, [isCurrentJobMonitorToken, setWorkflow, failRefresh]);

  const refreshJobMonitorSnapshot = useCallback(async (
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return null;
    const signal = beginRefresh(nextJobId);
    if (!signal) return null;
    try {

      // WebSocket events are change signals. The ordered HTTP sync converts raw
      // Lab states into canonical Job/Event DTOs without a recurring browser timer.
      const eventsSynced = await fetchJobEvents(nextJobId, token, signal);
      if (!isCurrentJobMonitorToken(token)) return null;
      const status = await refreshJobStatusSnapshot(nextJobId, token, signal);
      if (!isCurrentJobMonitorToken(token) || status === null) return null;
      recordStatusSuccess(signal);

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
      const statusAfterResult = await refreshJobStatusSnapshot(nextJobId, token, signal);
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
    } catch (error) {
      if (isCurrentJobMonitorToken(token)) failRefresh(error, signal);
      return null;
    } finally { finishRefresh(signal); }
  }, [
    beginRefresh, failRefresh, finishRefresh, recordStatusSuccess,
    refreshVisualizationAvailability,
    fetchJobEvents,
    isCurrentJobMonitorToken,
    refreshJobStatusSnapshot,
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
    if (terminalAvailabilityTimeoutRef.current) return;

    const now = Date.now();
    const startedAt = terminalAvailabilityStartedAtRef.current ?? now;
    terminalAvailabilityStartedAtRef.current = startedAt;
    const attempt = terminalAvailabilityAttemptRef.current;
    if (
      attempt >= RESULT_MATERIALIZATION_RECONCILIATION_MAX_ATTEMPTS
      || now - startedAt >= RESULT_MATERIALIZATION_RECONCILIATION_MAX_DURATION_MS
    ) {
      stopTerminalAvailabilityReconciliation();
      stopJobMonitorConnection();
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
    const delay = Math.min(
      RESULT_MATERIALIZATION_RECONCILIATION_INITIAL_DELAY_MS * (2 ** Math.min(attempt, 4)),
      RESULT_MATERIALIZATION_RECONCILIATION_MAX_DELAY_MS,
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
    stopJobMonitorConnection,
    stopTerminalAvailabilityReconciliation,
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
        if (snapshot.converged) {
          stopJobMonitorConnection();
          stopTerminalAvailabilityReconciliation();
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
    stopJobMonitorConnection,
    stopTerminalAvailabilityReconciliation,
  ]);
  refreshTerminalAvailabilityRef.current = refreshTerminalAvailability;

  const refreshMonitoredJob = useCallback(async (
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ): Promise<void> => {
    const refreshGeneration = token?.generation ?? jobMonitorTokenGenerationRef.current;
    if (!isCurrentJobMonitorToken(token)) return;
    if (deferRefresh(nextJobId, () => void refreshMonitoredJobRef.current(nextJobId, simulationId, token))) return;
    if (jobRefreshInFlightGenerationRef.current !== null) {
      if (jobRefreshInFlightGenerationRef.current === refreshGeneration) {
        jobRefreshPendingGenerationRef.current = refreshGeneration;
      }
      return;
    }

    jobRefreshInFlightGenerationRef.current = refreshGeneration;

    try {
      const snapshot = await refreshJobMonitorSnapshot(nextJobId, simulationId, token);
      if (!snapshot || !isCurrentJobMonitorToken(token)) return;

      if (isTerminalJobStatus(snapshot.status)) {
        if (!snapshot.converged && token) {
          scheduleTerminalAvailabilityRefresh(nextJobId, simulationId, token);
          return;
        }
        stopJobMonitorConnection();
        stopTerminalAvailabilityReconciliation();
        invalidateJobMonitorToken(token);
      }
    } finally {
      const shouldRunTrailingRefresh = (
        jobRefreshInFlightGenerationRef.current === refreshGeneration
        && jobRefreshPendingGenerationRef.current === refreshGeneration
        && isCurrentJobMonitorToken(token)
      );
      if (jobRefreshInFlightGenerationRef.current === refreshGeneration) {
        jobRefreshInFlightGenerationRef.current = null;
      }
      if (jobRefreshPendingGenerationRef.current === refreshGeneration) {
        jobRefreshPendingGenerationRef.current = null;
      }
      if (shouldRunTrailingRefresh) {
        void refreshMonitoredJobRef.current(nextJobId, simulationId, token);
      }
    }
  }, [
    deferRefresh,
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    refreshJobMonitorSnapshot,
    scheduleTerminalAvailabilityRefresh,
    stopJobMonitorConnection,
    stopTerminalAvailabilityReconciliation,
  ]);
  refreshMonitoredJobRef.current = refreshMonitoredJob;

  const reportJobMonitorStreamError = useCallback((
    code: string,
    message: string,
    retryable: boolean,
    token: JobMonitorToken,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return;

    setWorkflow(prev => {
      if (!isCurrentJobMonitorToken(token)) return prev;
      if (prev.simulationId !== token.simulationId || prev.jobId !== token.jobId) return prev;

      return {
        ...prev,
        error: message,
        errorDetails: {
          code,
          message,
          details: {
            operation: JOB_MONITOR_STREAM_OPERATION,
            retryable,
          },
        },
      };
    });
  }, [isCurrentJobMonitorToken, setWorkflow]);

  const startJobMonitorConnection = useCallback((
    nextJobId: string,
    simulationId: string,
    token: JobMonitorToken,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return;

    try {
      const subscription = subscribeJobMonitor(nextJobId, {
        simulationId,
        sync: true,
        channels: ['status', 'outputs'],
        onEvent: event => {
          if (!isCurrentJobMonitorToken(token)) return;

          if (event.type === 'error') {
            reportJobMonitorStreamError(event.code, event.message, true, token);
            void refreshMonitoredJobRef.current(nextJobId, simulationId, token);
            return;
          }
          if (isJobSnapshotRefreshEvent(event)) {
            void refreshMonitoredJobRef.current(nextJobId, simulationId, token);
          }
        },
        onConnectionStateChange: snapshot => {
          if (!isCurrentJobMonitorToken(token) || snapshot.state !== 'open') return;

          setWorkflow(prev => {
            if (prev.simulationId !== simulationId || prev.jobId !== nextJobId) return prev;
            if (prev.errorDetails?.details?.operation !== JOB_MONITOR_STREAM_OPERATION) return prev;

            return {
              ...prev,
              error: null,
              errorDetails: null,
            };
          });
          void refreshMonitoredJobRef.current(nextJobId, simulationId, token);
        },
        onError: error => {
          if (!isCurrentJobMonitorToken(token)) return;

          reportJobMonitorStreamError(error.code, error.message, error.retryable, token);
          void refreshMonitoredJobRef.current(nextJobId, simulationId, token);
        },
      });

      if (!isCurrentJobMonitorToken(token)) {
        subscription.cleanup();
        return;
      }
      jobMonitorSubscriptionRef.current = subscription;
    } catch (error) {
      const monitorError = error instanceof WebSocketClientError
        ? error
        : new WebSocketClientError(
          'WEBSOCKET_CONNECTION_ERROR',
          'The Job monitor connection could not be started.',
          true,
        );
      reportJobMonitorStreamError(
        monitorError.code,
        monitorError.message,
        monitorError.retryable,
        token,
      );
    }

    // The initial cache read keeps restoration usable even when the socket is
    // still connecting. Subsequent reads are driven only by WebSocket signals.
    void refreshMonitoredJob(nextJobId, simulationId, token);
  }, [
    isCurrentJobMonitorToken,
    refreshMonitoredJob,
    reportJobMonitorStreamError,
    setWorkflow,
  ]);

  const startJobMonitoring = useCallback((nextJobId: string, simulationId: string) => {
    const currentToken = jobMonitorTokenRef.current;
    const connectionState = jobMonitorSubscriptionRef.current
      ?.getConnectionSnapshot().state;
    const isConnectionActive = connectionState === 'connecting'
      || connectionState === 'open'
      || connectionState === 'reconnecting';
    if (
      currentToken?.jobId === nextJobId
      && currentToken.simulationId === simulationId
      && isCurrentJobMonitorToken(currentToken)
      && isConnectionActive
    ) return;
    stopJobMonitorConnection();
    stopTerminalAvailabilityReconciliation();
    if (workflowJobSnapshotRef.current.jobId !== nextJobId) {
      workflowJobSnapshotRef.current = { jobId: nextJobId, status: null };
    }
    const token = createJobMonitorToken(nextJobId, simulationId);
    startJobMonitorConnection(nextJobId, simulationId, token);
  }, [
    createJobMonitorToken,
    isCurrentJobMonitorToken,
    startJobMonitorConnection,
    stopJobMonitorConnection,
    stopTerminalAvailabilityReconciliation,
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

  const retryJobRefresh = useCallback(() => {
    const token = jobMonitorTokenRef.current;
    if (!token || !isCurrentJobMonitorToken(token) || !allowManual()) return;
    void refreshMonitoredJobRef.current(token.jobId, token.simulationId, token);
  }, [allowManual, isCurrentJobMonitorToken]);

  return {
    // This workbench owns the authenticated user's sessions; never reuse another Job's Lab identity.
    clusterDirectory: userId && clusterJob?.userId === userId
      && clusterJob.jobId === jobId && clusterJob.labJobId
      ? `/home1/intelligent4/server/DB/jobs/${userId}/${clusterJob.labJobId}`
      : null,
    refreshFeedback,
    retryJobRefresh,
    startJobMonitoring,
    refreshTerminalJob,
    stopJobMonitoring,
    cleanupJobMonitorSession,
  };
}
