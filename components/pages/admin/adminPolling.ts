import type { JobStatus, JobSummary } from '@/lib/api/admin';
import { ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS } from './adminConstants';

const ACTIVE_JOB_STATUSES = new Set<JobStatus>(['submitted', 'pending', 'running']);
export { ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS } from './adminConstants';

export function isActiveJobStatus(status?: JobStatus | null) {
  return !!status && ACTIVE_JOB_STATUSES.has(status);
}

export function getAdminActiveJobRefetchInterval(
  statusOrJobs?: JobStatus | JobSummary[] | null,
): number | false {
  // Bootstrap reads must keep retrying until the first server snapshot arrives.
  // Once data exists, only the contract's active states continue scheduled refreshes.
  if (statusOrJobs === undefined || statusOrJobs === null) {
    return ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS;
  }

  if (Array.isArray(statusOrJobs)) {
    return statusOrJobs.some(job => isActiveJobStatus(job.status))
      ? ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS
      : false;
  }

  return isActiveJobStatus(statusOrJobs)
    ? ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS
    : false;
}
