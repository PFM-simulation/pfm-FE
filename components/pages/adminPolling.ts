import type { JobStatus, JobSummary } from '@/lib/api/admin';

const ACTIVE_JOB_STATUSES = new Set<JobStatus>(['submitted', 'pending', 'running']);
export const ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS = 10_000;

export function isActiveJobStatus(status?: JobStatus | null) {
  return !!status && ACTIVE_JOB_STATUSES.has(status);
}

export function getAdminActiveJobRefetchInterval(
  statusOrJobs?: JobStatus | JobSummary[] | null,
): number | false {
  if (Array.isArray(statusOrJobs)) {
    return statusOrJobs.some(job => isActiveJobStatus(job.status))
      ? ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS
      : false;
  }

  return isActiveJobStatus(statusOrJobs)
    ? ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS
    : false;
}
