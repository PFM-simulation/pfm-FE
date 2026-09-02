'use client';

import { useCallback, useMemo } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  buildAdminQueryKeys,
  getSimulation,
  listAdminSimulations,
  listSimulationJobs,
} from '@/lib/api/admin';
import { isActiveJobStatus } from '@/lib/api/jobs';
import {
  buildFeedbackFormQueryKeys,
  listAllFeedbackFormRows,
  listAllFeedbackForms,
} from '@/lib/api/feedbackForms';
import type { AuthUser } from '@/lib/auth';
import { getCompleteCollectionQueryOptions } from '@/lib/queryPolicies';
import {
  buildAnnotationByJobId,
  EMPTY_EXPERIMENT_ANNOTATION,
  getLatestJob,
  summarizeExperimentDashboardRows,
  type ExperimentDashboardRow,
  type ExperimentEnrichmentStatus,
} from './experimentDashboardHelpers';
import { useExperimentSimulationEvents } from './useExperimentSimulationEvents';

export const EXPERIMENT_DASHBOARD_PAGE_SIZE = 20;

const EXPERIMENT_MUTABLE_QUERY_OPTIONS = {
  staleTime: 0,
  refetchOnWindowFocus: true,
} as const;

interface UseExperimentDashboardDataOptions {
  user: AuthUser;
  page: number;
}

/** Owns the dashboard's related server queries and row-enrichment projection. */
export function useExperimentDashboardData({
  user,
  page,
}: UseExperimentDashboardDataOptions) {
  const queryClient = useQueryClient();
  const isAdmin = user.role === 'admin';
  const simulationsQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulations({
      page,
      size: EXPERIMENT_DASHBOARD_PAGE_SIZE,
    }),
    queryFn: () => listAdminSimulations({
      page,
      size: EXPERIMENT_DASHBOARD_PAGE_SIZE,
    }),
    ...EXPERIMENT_MUTABLE_QUERY_OPTIONS,
    enabled: isAdmin,
  });
  const summaries = useMemo(
    () => simulationsQuery.data?.items ?? [],
    [simulationsQuery.data?.items],
  );

  const detailQueries = useQueries({
    queries: summaries.map(summary => ({
      queryKey: buildAdminQueryKeys.simulationDetail(summary.simulationId),
      queryFn: () => getSimulation(summary.simulationId),
      ...EXPERIMENT_MUTABLE_QUERY_OPTIONS,
      enabled: isAdmin,
    })),
  });
  const jobQueries = useQueries({
    queries: summaries.map(summary => ({
      queryKey: buildAdminQueryKeys.jobs(summary.simulationId),
      // HTTP owns initial, focus, and explicit refresh. Active changes are
      // projected into this cache by the page-scoped Simulation event streams.
      queryFn: () => listSimulationJobs(summary.simulationId, { sync: true }),
      ...EXPERIMENT_MUTABLE_QUERY_OPTIONS,
      enabled: isAdmin,
    })),
  });

  const liveSimulationIdsKey = JSON.stringify(summaries
    .filter((summary, index) => {
      const jobs = jobQueries[index]?.data?.items;
      return jobs === undefined || jobs.some(job => isActiveJobStatus(job.status));
    })
    .map(summary => summary.simulationId));
  const liveSimulationIds = useMemo(
    () => JSON.parse(liveSimulationIdsKey) as string[],
    [liveSimulationIdsKey],
  );
  const {
    errorsBySimulationId: simulationEventErrors,
    restartSubscriptions: restartSimulationEventSubscriptions,
  } = useExperimentSimulationEvents({
    enabled: isAdmin,
    simulationIds: liveSimulationIds,
  });

  // Annotation mapping requires the complete form/row collections.
  const formsQueryKey = buildFeedbackFormQueryKeys.allForms();
  const formsQuery = useQuery({
    queryKey: formsQueryKey,
    queryFn: () => listAllFeedbackForms(),
    ...getCompleteCollectionQueryOptions(queryClient.getQueryState(formsQueryKey)?.error),
    enabled: isAdmin,
  });
  const forms = useMemo(() => formsQuery.data ?? [], [formsQuery.data]);
  const feedbackRowQueries = useQueries({
    queries: forms.map((form) => {
      const queryKey = buildFeedbackFormQueryKeys.allRows(form.formId);
      return {
        queryKey,
        queryFn: () => listAllFeedbackFormRows(form.formId),
        ...getCompleteCollectionQueryOptions(queryClient.getQueryState(queryKey)?.error),
        enabled: isAdmin,
      };
    }),
  });

  const annotationEnrichmentStatus = useMemo<ExperimentEnrichmentStatus>(() => {
    if (formsQuery.isError || feedbackRowQueries.some(query => query.isError)) return 'error';
    if (
      formsQuery.data === undefined
      || feedbackRowQueries.some(query => query.data === undefined)
    ) return 'loading';
    return 'complete';
  }, [feedbackRowQueries, formsQuery.data, formsQuery.isError]);
  const annotationByJobId = useMemo(() => buildAnnotationByJobId(
    forms.map((form, index) => ({
      form,
      rows: feedbackRowQueries[index]?.data ?? [],
    })),
  ), [feedbackRowQueries, forms]);

  const rows = useMemo<ExperimentDashboardRow[]>(() => summaries.map((summary, index) => {
    const detailQuery = detailQueries[index];
    const jobQuery = jobQueries[index];
    const jobs = jobQuery?.data?.items;
    const latestJob = jobs ? getLatestJob(jobs) : undefined;

    return {
      summary,
      detail: detailQuery?.data,
      latestJob,
      annotation: latestJob
        ? annotationByJobId.get(latestJob.jobId) ?? EMPTY_EXPERIMENT_ANNOTATION
        : EMPTY_EXPERIMENT_ANNOTATION,
      enrichment: {
        detail: detailQuery?.isError
          ? 'error'
          : detailQuery?.data === undefined
            ? 'loading'
            : 'complete',
        jobs: simulationEventErrors[summary.simulationId] || jobQuery?.isError
          ? 'error'
          : jobQuery?.data === undefined
            ? 'loading'
            : 'complete',
        annotation: annotationEnrichmentStatus,
      },
    };
  }), [
    annotationByJobId,
    annotationEnrichmentStatus,
    detailQueries,
    jobQueries,
    simulationEventErrors,
    summaries,
  ]);

  const summary = useMemo(() => summarizeExperimentDashboardRows(rows), [rows]);
  const isDashboardRefreshing = simulationsQuery.isFetching
    || detailQueries.some(query => query.isFetching)
    || jobQueries.some(query => query.isFetching)
    || formsQuery.isFetching
    || feedbackRowQueries.some(query => query.isFetching);
  const refreshAll = useCallback(async () => {
    restartSimulationEventSubscriptions();
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.simulationsRoot() }),
      queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.jobsRoot() }),
      queryClient.invalidateQueries({ queryKey: buildFeedbackFormQueryKeys.root }),
    ]);
  }, [queryClient, restartSimulationEventSubscriptions]);

  return {
    simulationsQuery,
    simulationsHaveSnapshot: simulationsQuery.data !== undefined,
    summaries,
    rows,
    summary,
    isDashboardRefreshing,
    refreshAll,
  };
}
