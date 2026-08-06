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
import { mapJobStatusToWorkflowStage, getStableJobStatus } from './workflowMappers';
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

  const createJobMonitorToken = useCallback((jobId: string, simulationId: string): JobMonitorToken => (
    createJobMonitorTokenModel(jobMonitorTokenRefs, jobId, simulationId)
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

  const pollJobStatus = useCallback(async (jobId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    try {
      const data = await getJob(jobId, JOB_DETAIL_CACHE_ONLY_SYNC, { timeoutMs: JOB_POLL_REQUEST_TIMEOUT_MS });
      if (!isCurrentJobMonitorToken(token)) return null;

      jobPollingFailureCountRef.current = 0;
      const previousObservedStatus = workflowJobSnapshotRef.current.jobId === jobId
        ? workflowJobSnapshotRef.current.status
        : null;
      const observedStatus = getStableJobStatus(previousObservedStatus, data.status);
      workflowJobSnapshotRef.current = { jobId, status: observedStatus };

      setWorkflow(prev => {
        if (!isCurrentJobMonitorToken(token)) return prev;
        const isNewJob = prev.jobId !== jobId;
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
        workflowJobSnapshotRef.current = { jobId, status: newJobStatus };

        return {
          ...prev,
          jobId: data.jobId || prev.jobId,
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
    } catch {
      // Job detail remains the status source when event synchronization is temporarily unavailable.
    }
  }, [isCurrentJobMonitorToken, setWorkflow]);

  const refreshJobMonitorSnapshot = useCallback(async (
    jobId: string,
    simulationId: string,
    token?: JobMonitorToken | null,
  ) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    await fetchJobEvents(jobId, token);
    if (!isCurrentJobMonitorToken(token)) return null;
    const status = await pollJobStatus(jobId, token);
    if (!isCurrentJobMonitorToken(token) || status === null) return null;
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

  const startJobPolling = useCallback((jobId: string, simulationId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return;

    stopJobPolling();
    let terminalAvailabilityChecks = 0;

    const poll = async () => {
      if (jobPollingInFlightRef.current || !isCurrentJobMonitorToken(token)) return;
      jobPollingInFlightRef.current = true;

      try {
        const snapshot = await refreshJobMonitorSnapshot(jobId, simulationId, token);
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

  const startJobMonitoring = useCallback((jobId: string, simulationId: string) => {
    if (workflowJobSnapshotRef.current.jobId !== jobId) {
      workflowJobSnapshotRef.current = { jobId, status: null };
    }
    const token = createJobMonitorToken(jobId, simulationId);
    startJobPolling(jobId, simulationId, token);
  }, [createJobMonitorToken, startJobPolling]);

  useEffect(() => cleanupJobMonitorSession, [cleanupJobMonitorSession]);

  return {
    startJobMonitoring,
    stopJobMonitoring,
    cleanupJobMonitorSession,
  };
}
