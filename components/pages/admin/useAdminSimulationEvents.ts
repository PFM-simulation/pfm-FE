'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';

import {
  buildAdminQueryKeys,
  getJob,
  listJobEvents,
  listSimulationJobs,
  type JobDetail,
  type ResultSummary,
} from '@/lib/api/admin';
import { subscribeSimulationEvents } from '@/lib/api/resourceEvents';
import { projectSimulationEventToQueryCache } from '@/lib/simulationEventQueryCache';
import type {
  WebSocketConnectionState,
  WebSocketSubscription,
} from '@/lib/api/websocket';

const CACHE_ONLY_SYNC = { sync: false } as const;
const LAB_SYNC = { sync: true } as const;
const ADMIN_SIMULATION_EVENT_INTERVAL_SECONDS = 10;

type AdminSimulationEventConnectionState = WebSocketConnectionState | 'idle';

interface UseAdminSimulationEventsOptions {
  enabled: boolean;
  jobId: string;
  shouldSubscribe: boolean;
  simulationId: string;
}

interface UseAdminSimulationEventsResult {
  connectionError: string | null;
  connectionState: AdminSimulationEventConnectionState;
  refreshNow: () => Promise<void>;
}

interface AdminJobRefreshRun {
  controller: AbortController;
  promise: Promise<void>;
  simulationId: string;
}

function hasJobStateChanged(previous: JobDetail | undefined, next: JobDetail): boolean {
  if (!previous) return false;

  return previous.status !== next.status
    || previous.progress !== next.progress
    || previous.currentStep !== next.currentStep
    || previous.resultId !== next.resultId
    || previous.errorMessage !== next.errorMessage
    || previous.startedAt !== next.startedAt
    || previous.finishedAt !== next.finishedAt
    || previous.mpiProcesses !== next.mpiProcesses
    || previous.mpiNodes.join('\u0000') !== next.mpiNodes.join('\u0000');
}

function getConnectionErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Simulation WebSocket connection failed.';
}

async function refreshAdminJobQueries(
  queryClient: QueryClient,
  simulationId: string,
  selectedJobId: string,
  signal: AbortSignal,
): Promise<void> {
  await queryClient.fetchQuery({
    queryKey: buildAdminQueryKeys.jobs(simulationId, LAB_SYNC),
    queryFn: () => listSimulationJobs(simulationId, LAB_SYNC, { signal }),
    staleTime: 0,
  });

  if (!selectedJobId) return;

  const selectedJob = await queryClient.fetchQuery({
    queryKey: buildAdminQueryKeys.jobDetail(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: () => getJob(selectedJobId, CACHE_ONLY_SYNC, { signal }),
    staleTime: 0,
  });
  if (selectedJob.simulationId !== simulationId) return;

  await queryClient.fetchQuery({
    queryKey: buildAdminQueryKeys.jobEvents(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: () => listJobEvents(selectedJobId, CACHE_ONLY_SYNC, { signal }),
    staleTime: 0,
  });
}

/**
 * Owns the selected Admin Simulation event stream. HTTP remains responsible for
 * initial/focus/explicit refresh, persisted Job events, and Result recovery.
 */
export function useAdminSimulationEvents({
  enabled,
  jobId,
  shouldSubscribe,
  simulationId,
}: UseAdminSimulationEventsOptions): UseAdminSimulationEventsResult {
  const queryClient = useQueryClient();
  const selectedJobIdRef = useRef(jobId);
  const refreshRunRef = useRef<AdminJobRefreshRun | null>(null);
  const [connectionState, setConnectionState] = useState<AdminSimulationEventConnectionState>('idle');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [subscriptionGeneration, setSubscriptionGeneration] = useState(0);

  selectedJobIdRef.current = jobId;

  const refreshNow = useCallback(async () => {
    if (!enabled || !simulationId) return;
    if (connectionState === 'closed' || connectionState === 'failed') {
      setSubscriptionGeneration(current => current + 1);
    }

    const activeRun = refreshRunRef.current;
    if (activeRun?.simulationId === simulationId) return activeRun.promise;
    activeRun?.controller.abort();

    const controller = new AbortController();
    const targetSimulationId = simulationId;
    const targetJobId = selectedJobIdRef.current;

    const refreshPromise = refreshAdminJobQueries(
      queryClient,
      targetSimulationId,
      targetJobId,
      controller.signal,
    ).catch(() => {
      // Each Query retains its own error state; background refresh callers must
      // not produce an unhandled promise rejection.
    }).finally(() => {
      if (refreshRunRef.current?.promise === refreshPromise) {
        refreshRunRef.current = null;
      }
    });

    refreshRunRef.current = {
      controller,
      promise: refreshPromise,
      simulationId: targetSimulationId,
    };
    return refreshPromise;
  }, [connectionState, enabled, queryClient, simulationId]);

  useEffect(() => () => {
    const activeRun = refreshRunRef.current;
    if (activeRun?.simulationId === simulationId) {
      activeRun.controller.abort();
      refreshRunRef.current = null;
    }
  }, [enabled, simulationId]);

  useEffect(() => {
    if (!enabled || !simulationId) return undefined;

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshNow();
      }
    };

    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [enabled, refreshNow, simulationId]);

  useEffect(() => {
    if (!enabled || !shouldSubscribe || !simulationId) {
      setConnectionState('idle');
      setConnectionError(null);
      return undefined;
    }

    let disposed = false;
    let subscription: WebSocketSubscription | null = null;
    let latestSimulationSummaryIdentity: string | null = null;
    const seenResultReadyJobIds = new Set<string>();
    setConnectionState('connecting');
    setConnectionError(null);

    try {
      subscription = subscribeSimulationEvents(simulationId, {
        pollIntervalSeconds: ADMIN_SIMULATION_EVENT_INTERVAL_SECONDS,
        onConnectionStateChange: snapshot => {
          if (disposed) return;
          setConnectionState(snapshot.state);
          if (snapshot.state === 'open') setConnectionError(null);
        },
        onEvent: event => {
          if (disposed || event.type === 'heartbeat') return;
          if (event.type === 'error') {
            setConnectionError(event.data.message);
            return;
          }

          setConnectionError(null);
          const selectedJobId = selectedJobIdRef.current;
          const projection = projectSimulationEventToQueryCache(
            queryClient,
            simulationId,
            event.data,
            selectedJobId || undefined,
          );
          const nextSimulationSummaryIdentity = JSON.stringify([
            event.data.simulation.title,
            event.data.simulation.status,
          ]);
          const shouldInvalidateSimulationLists = latestSimulationSummaryIdentity === null
            ? projection.shouldInvalidateSimulationLists
            : latestSimulationSummaryIdentity !== nextSimulationSummaryIdentity;
          latestSimulationSummaryIdentity = nextSimulationSummaryIdentity;
          if (shouldInvalidateSimulationLists) {
            void queryClient.invalidateQueries({
              queryKey: buildAdminQueryKeys.simulationsListRoot(),
            });
          }
          if (
            selectedJobId
            && projection.selectedJob
            && hasJobStateChanged(
              projection.previousSelectedJob,
              projection.selectedJob,
            )
          ) {
            void queryClient.invalidateQueries({
              queryKey: buildAdminQueryKeys.jobEvents(selectedJobId, CACHE_ONLY_SYNC),
              exact: true,
            });
          }

          const newlyReadyJobIds = event.data.resultReadyJobIds.filter(readyJobId => {
            if (seenResultReadyJobIds.has(readyJobId)) return false;
            seenResultReadyJobIds.add(readyJobId);
            return true;
          });
          if (newlyReadyJobIds.length > 0) {
            const resultsKey = buildAdminQueryKeys.simulationResults(simulationId);
            const results = queryClient.getQueryData<{ items: ResultSummary[] }>(resultsKey);
            const materializedJobIds = new Set(results?.items.map(result => result.jobId) ?? []);
            if (newlyReadyJobIds.some(readyJobId => !materializedJobIds.has(readyJobId))) {
              void queryClient.invalidateQueries({ queryKey: resultsKey, exact: true });
            }
          }
        },
        onError: error => {
          if (!disposed && !error.retryable) {
            setConnectionError(error.message);
          }
        },
      });
    } catch (error) {
      setConnectionState('failed');
      setConnectionError(getConnectionErrorMessage(error));
    }

    return () => {
      disposed = true;
      subscription?.cleanup();
    };
  }, [enabled, queryClient, shouldSubscribe, simulationId, subscriptionGeneration]);

  return {
    connectionError,
    connectionState,
    refreshNow,
  };
}
