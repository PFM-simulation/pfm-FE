import type { QueryClient } from '@tanstack/react-query';

import {
  buildAdminQueryKeys,
  type AdminSimulationSummary,
  type JobDetail,
} from '@/lib/api/admin';
import type { SimulationJobsEventData } from '@/lib/api/resourceEvents';

export interface SimulationEventQueryCacheProjection {
  previousSelectedJob: JobDetail | undefined;
  selectedJob: JobDetail | undefined;
  shouldInvalidateSimulationLists: boolean;
}

/**
 * Projects one validated Simulation event snapshot into exact detail/Job caches.
 * Filtered summary lists are not mutated because a status transition can change
 * list membership; callers receive an invalidation signal instead.
 */
export function projectSimulationEventToQueryCache(
  queryClient: QueryClient,
  simulationId: string,
  data: SimulationJobsEventData,
  selectedJobId?: string,
): SimulationEventQueryCacheProjection {
  const shouldInvalidateSimulationLists = queryClient
    .getQueriesData<{ items: AdminSimulationSummary[] }>({
      queryKey: buildAdminQueryKeys.simulationsListRoot(),
    })
    .some(([, current]) => current?.items.some(item => (
      item.simulationId === simulationId
      && (
        item.title !== data.simulation.title
        || item.status !== data.simulation.status
      )
    )));

  queryClient.setQueryData(
    buildAdminQueryKeys.simulationDetail(simulationId),
    data.simulation,
  );
  queryClient.setQueryData(
    buildAdminQueryKeys.jobs(simulationId),
    { items: data.jobs },
  );

  const selectedJob = selectedJobId
    ? data.jobs.find(job => job.jobId === selectedJobId)
    : undefined;
  const selectedJobKey = selectedJob
    ? buildAdminQueryKeys.jobDetail(selectedJob.jobId)
    : null;
  const previousSelectedJob = selectedJobKey
    ? queryClient.getQueryData<JobDetail>(selectedJobKey)
    : undefined;

  if (selectedJobKey && selectedJob) {
    queryClient.setQueryData(selectedJobKey, selectedJob);
  }

  return {
    previousSelectedJob,
    selectedJob,
    shouldInvalidateSimulationLists,
  };
}
