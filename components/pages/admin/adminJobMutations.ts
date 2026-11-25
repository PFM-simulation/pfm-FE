import { useCallback, useState } from 'react';
import type { JobCheckpointState } from '@/lib/api/jobCheckpoints';
import { markResultCheckpointGeneration } from '@/components/simulation/viewer/vtkCheckpointGeneration';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useToast } from '@/hooks/use-toast';
import { formatApiError } from '@/lib/api/errors';
import {
  buildAdminQueryKeys,
  cancelJob,
  getJob,
  getSimulation,
  listJobEvents,
  listSimulationJobs,
  listSimulationResults,
  type JobDetail,
  type JobStatus,
  type ResultSummary,
} from '@/lib/api/admin';

const ADMIN_CACHE_ONLY_SYNC = { sync: false } as const;
const ADMIN_LAB_SYNC = { sync: true } as const;

type AdminSimulationResultsSnapshot = { items: ResultSummary[] };

export interface AdminRecoveryRequestOptions {
  signal?: AbortSignal;
}

const resultSnapshotReadTailsByClient = new WeakMap<
  QueryClient,
  Map<string, Promise<void>>
>();

async function fetchFreshAdminQuery<T>(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  queryFn: (signal?: AbortSignal) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  signal?.throwIfAborted();
  await queryClient.cancelQueries({ queryKey, exact: true });
  signal?.throwIfAborted();
  return queryClient.fetchQuery({
    queryKey,
    queryFn: () => queryFn(signal),
    staleTime: 0,
    retry: false,
  });
}

/** A simulation has one Result-list owner even when multiple terminal Jobs converge together. */
export function readAdminSimulationResultsSnapshot(
  queryClient: QueryClient,
  simulationId: string,
  { signal }: AdminRecoveryRequestOptions = {},
): Promise<AdminSimulationResultsSnapshot> {
  let clientTails = resultSnapshotReadTailsByClient.get(queryClient);
  if (!clientTails) {
    clientTails = new Map();
    resultSnapshotReadTailsByClient.set(queryClient, clientTails);
  }

  const previousTail = clientTails.get(simulationId);
  const queryKey = buildAdminQueryKeys.simulationResults(simulationId);
  // A terminal Job's events/detail synchronization is completed before this
  // function is called. Never reuse a Result request that started before that
  // boundary: wait for it, then issue a new read. Otherwise failed/cancelled
  // Jobs can stop reconciliation with a parent Simulation snapshot that only
  // an earlier Result-domain request observed.
  const read = (async () => {
    if (previousTail) await previousTail;
    signal?.throwIfAborted();
    return fetchFreshAdminQuery(
      queryClient,
      queryKey,
      requestSignal => listSimulationResults(simulationId, { signal: requestSignal }),
      signal,
    );
  })();
  const tail = read.then(() => undefined, () => undefined);
  clientTails.set(simulationId, tail);
  const cleanup = () => {
    if (clientTails?.get(simulationId) === tail) clientTails.delete(simulationId);
  };
  void tail.then(cleanup);
  return read;
}

export interface AdminTerminalReconciliationResult {
  status: JobStatus | null;
  resultMaterialized: boolean;
}

interface UseSyncAdminJobMutationOptions {
  selectedSimulationId: string;
}

interface InvalidateAdminJobResourcesOptions {
  jobId?: string;
  includeJobSnapshot?: boolean;
}

/** Keep every mounted consumer of a job transition on the same server snapshot. */
export async function invalidateAdminJobResources(
  queryClient: QueryClient,
  simulationId: string,
  {
    jobId,
    includeJobSnapshot = true,
  }: InvalidateAdminJobResourcesOptions = {},
) {
  const invalidations = [
    queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.simulationsRoot() }),
    queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.jobs(simulationId) }),
    queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.resultsRoot() }),
  ];

  if (jobId && includeJobSnapshot) {
    invalidations.push(
      queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.job(jobId) }),
    );
  }

  await Promise.all(invalidations);
}

/**
 * Result synchronization may correct both the Job and its parent Simulation.
 * Preserve the backend contract order: Lab-synced events, cache-only Job detail,
 * then the owning simulation/job/result snapshots.
 */
export async function reconcileAdminTerminalJob(
  queryClient: QueryClient,
  jobId: string,
  simulationId: string,
  { signal }: AdminRecoveryRequestOptions = {},
): Promise<AdminTerminalReconciliationResult> {
  const eventsKey = buildAdminQueryKeys.jobEvents(jobId);
  await fetchFreshAdminQuery(
    queryClient,
    eventsKey,
    requestSignal => listJobEvents(jobId, ADMIN_LAB_SYNC, { signal: requestSignal }),
    signal,
  );

  const jobDetailKey = buildAdminQueryKeys.jobDetail(jobId);
  const jobDetail = await fetchFreshAdminQuery(
    queryClient,
    jobDetailKey,
    requestSignal => getJob(jobId, ADMIN_CACHE_ONLY_SYNC, { signal: requestSignal }),
    signal,
  );
  const canonicalSimulationId = jobDetail.simulationId || simulationId;

  // The Result-domain read may materialize a Result and correct both the Job
  // and its parent Simulation. It must finish before either snapshot is read
  // again, otherwise a pre-correction Job/list response can become the final
  // cache value after terminal convergence has already stopped.
  const results = await readAdminSimulationResultsSnapshot(
    queryClient,
    canonicalSimulationId,
    { signal },
  );
  const canonicalJobDetail = await fetchFreshAdminQuery(
    queryClient,
    jobDetailKey,
    requestSignal => getJob(jobId, ADMIN_CACHE_ONLY_SYNC, { signal: requestSignal }),
    signal,
  );
  const correctedSimulationId = canonicalJobDetail.simulationId || canonicalSimulationId;

  await Promise.all([
    fetchFreshAdminQuery(
      queryClient,
      buildAdminQueryKeys.simulationDetail(correctedSimulationId),
      requestSignal => getSimulation(correctedSimulationId, { signal: requestSignal }),
      signal,
    ),
    fetchFreshAdminQuery(
      queryClient,
      buildAdminQueryKeys.jobs(correctedSimulationId),
      requestSignal => listSimulationJobs(
        correctedSimulationId,
        ADMIN_CACHE_ONLY_SYNC,
        { signal: requestSignal },
      ),
      signal,
    ),
  ]);
  signal?.throwIfAborted();
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: buildAdminQueryKeys.simulationsListRoot(),
    }),
    queryClient.invalidateQueries({
      queryKey: buildAdminQueryKeys.resultsRoot(),
      predicate: query => query.queryKey[3] !== 'bySimulation',
    }),
  ]);

  return {
    status: canonicalJobDetail.status,
    resultMaterialized: results.items.some(result => result.jobId === jobId),
  };
}

export function useSyncAdminJobMutation({
  selectedSimulationId,
}: UseSyncAdminJobMutationOptions) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (jobId: string) => {
      const [jobDetail, jobEvents] = await Promise.all([
        getJob(jobId, ADMIN_LAB_SYNC),
        listJobEvents(jobId, ADMIN_LAB_SYNC),
      ]);
      return { jobId, jobDetail, jobEvents };
    },
    onSuccess: async ({ jobId, jobDetail, jobEvents }) => {
      const simulationId = jobDetail.simulationId || selectedSimulationId;
      queryClient.setQueryData(buildAdminQueryKeys.jobDetail(jobId), jobDetail);
      queryClient.setQueryData(buildAdminQueryKeys.jobEvents(jobId), jobEvents);
      toast({ title: 'Job synchronized with Lab' });
      await invalidateAdminJobResources(queryClient, simulationId, {
        jobId,
        includeJobSnapshot: false,
      });
    },
    onError: (error) => {
      toast({
        title: 'Lab sync failed',
        description: formatApiError(error),
        variant: 'destructive',
      });
    },
  });
}

interface UseCancelAdminJobMutationOptions {
  selectedSimulationId: string;
  onCancelled: () => void;
}

export function useCancelAdminJobMutation({
  selectedSimulationId,
  onCancelled,
}: UseCancelAdminJobMutationOptions) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (jobId: string) => {
      const jobDetail = await fetchFreshAdminQuery<JobDetail>(
        queryClient,
        buildAdminQueryKeys.jobDetail(jobId, ADMIN_CACHE_ONLY_SYNC),
        () => getJob(jobId, ADMIN_CACHE_ONLY_SYNC),
      );
      if (jobDetail.simulationId !== selectedSimulationId) {
        throw new Error('The selected Job does not belong to the selected Simulation.');
      }

      return {
        data: await cancelJob(jobId),
        jobDetail,
        jobId,
      };
    },
    onSuccess: async ({ data, jobDetail, jobId }) => {
      // stop_pending 은 Lab 의 종료 확인을 기다리는 상태라 즉시 취소 완료와 구분해 안내한다.
      toast({
        title: data.status === 'stop_pending'
          ? 'Job stop requested (awaiting Lab confirmation)'
          : 'Job cancellation requested',
      });
      onCancelled();
      await invalidateAdminJobResources(queryClient, jobDetail.simulationId, { jobId });
    },
    onError: (error) => {
      toast({
        title: 'Job cancellation failed',
        description: formatApiError(error),
        variant: 'destructive',
      });
    },
  });
}

/** Reconcile confirmed checkpoint changes with every administrator view of this Job. */
export function useAdminCheckpointRefresh(
  simulationId: string,
  jobId: string,
  results: ResultSummary[] | undefined,
) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [viewerRevision, setViewerRevision] = useState('');
  const onChanged = useCallback((state: JobCheckpointState) => {
    if (state.jobId !== jobId) return;
    const generation = state.checkpoint?.operationId;
    if (state.status === 'running' && generation && state.checkpoint?.outputHistory) {
      let changed = false;
      results?.filter(result => result.jobId === jobId).forEach(result => {
        changed = markResultCheckpointGeneration(result.resultId, generation) || changed;
      });
      if (changed) setViewerRevision(`${jobId}:${generation}`);
    }
    void (async () => {
      await queryClient.cancelQueries({ queryKey: buildAdminQueryKeys.job(jobId) });
      queryClient.setQueryData<JobDetail>(
        buildAdminQueryKeys.jobDetail(jobId, ADMIN_CACHE_ONLY_SYNC),
        previous => previous?.simulationId === simulationId
          ? { ...previous, status: state.status } : previous,
      );
      await invalidateAdminJobResources(queryClient, simulationId, { jobId });
    })().catch(error => toast({
      title: 'Job state refresh failed', description: formatApiError(error), variant: 'destructive',
    }));
  }, [jobId, simulationId, results, queryClient, toast]);
  return { onChanged, viewerRevision };
}
