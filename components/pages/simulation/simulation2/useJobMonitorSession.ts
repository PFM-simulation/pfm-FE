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
  refreshVisualizationAvailability: (
    simulationId: string,
    opts?: {
      markChecking?: boolean;
      expectedJobId?: string | null;
      afterMutation?: boolean;
    },
  ) => Promise<string | null>;
  refreshSimulationStatus: (
    simulationId: string,
    expectedJobId?: string | null,
  ) => Promise<void>;
  refreshSimulationListForTerminalJob: (
    simulationId: string,
    jobId: string,
  ) => void;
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
  refreshVisualizationAvailability,
  refreshSimulationStatus,
  refreshSimulationListForTerminalJob,
}: UseJobMonitorSessionOptions): UseJobMonitorSessionResult {
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const jobPollingInFlightGenerationRef = useRef<number | null>(null);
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

    // The sync request refreshes the backend source of truth first. The following
    // cache-only detail read must stay ordered after it; the browser never invents status values.
    await fetchJobEvents(nextJobId, token);
    if (!isCurrentJobMonitorToken(token)) return null;
    const status = await pollJobStatus(nextJobId, token);
    if (!isCurrentJobMonitorToken(token) || status === null) return null;

    if (!isTerminalJobStatus(status)) {
      return { status, resultId: null };
    }

    const [resultId] = await Promise.all([
      refreshVisualizationAvailability(simulationId, {
        markChecking: false,
        expectedJobId: nextJobId,
        afterMutation: true,
      }),
      refreshSimulationStatus(simulationId, nextJobId),
    ]);
    if (!isCurrentJobMonitorToken(token)) return null;
    refreshSimulationListForTerminalJob(simulationId, nextJobId);

    return { status, resultId };
  }, [
    refreshVisualizationAvailability,
    fetchJobEvents,
    isCurrentJobMonitorToken,
    pollJobStatus,
    refreshSimulationListForTerminalJob,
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
      if (
        jobPollingInFlightGenerationRef.current !== null
        || !isCurrentJobMonitorToken(token)
      ) return;
      const pollingGeneration = token?.generation ?? jobMonitorTokenGenerationRef.current;
      jobPollingInFlightGenerationRef.current = pollingGeneration;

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
        if (jobPollingInFlightGenerationRef.current === pollingGeneration) {
          jobPollingInFlightGenerationRef.current = null;
        }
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
  };
}
