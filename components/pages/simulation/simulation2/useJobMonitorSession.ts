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
  refreshJobEvents: (jobId: string) => Promise<void>;
}

const JOB_DETAIL_CACHE_ONLY_SYNC = { sync: false } as const;
const JOB_EVENTS_MANUAL_SYNC = { sync: true } as const;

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
  const jobEventsRefreshInFlightRef = useRef(new Set<string>());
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

  const stopJobMonitoring = useCallback(() => {
    stopJobPolling();
    invalidateJobMonitorToken();
  }, [invalidateJobMonitorToken, stopJobPolling]);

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

  const refreshJobEvents = useCallback(async (nextJobId: string) => {
    if (jobEventsRefreshInFlightRef.current.has(nextJobId)) return;
    jobEventsRefreshInFlightRef.current.add(nextJobId);

    try {
      const data = await listJobEvents(nextJobId, JOB_EVENTS_MANUAL_SYNC, { timeoutMs: JOB_POLL_REQUEST_TIMEOUT_MS });
      setWorkflow(prev => prev.jobId === nextJobId
        ? { ...prev, events: data.items || [] }
        : prev);
    } catch {
      // A manual refresh can be retried by the user. Job detail remains the status source.
    } finally {
      jobEventsRefreshInFlightRef.current.delete(nextJobId);
    }
  }, [setWorkflow]);

  const refreshJobMonitorSnapshot = useCallback(async (
    nextJobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    // Automatic monitoring is cache-only. Lab log synchronization is intentionally
    // reserved for the explicit refresh button to avoid repeatedly loading the Lab server.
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
    isCurrentJobMonitorToken,
    pollJobStatus,
    refreshSimulationStatus,
  ]);

  const startJobPolling = useCallback((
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
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    refreshJobMonitorSnapshot,
    setIsLoading,
    stopJobPolling,
  ]);

  const startJobMonitoring = useCallback((nextJobId: string, simulationId: string) => {
    if (workflowJobSnapshotRef.current.jobId !== nextJobId) {
      workflowJobSnapshotRef.current = { jobId: nextJobId, status: null };
    }
    const token = createJobMonitorToken(nextJobId, simulationId);
    startJobPolling(nextJobId, simulationId, token);
  }, [createJobMonitorToken, startJobPolling]);

  useEffect(() => cleanupJobMonitorSession, [cleanupJobMonitorSession]);

  return {
    startJobMonitoring,
    stopJobMonitoring,
    cleanupJobMonitorSession,
    refreshJobEvents,
  };
}
