import type { JobStatus, JobSummary } from '@/lib/api/admin';
import type { TrameVisualizationRefreshStatus } from '@/lib/api/visualizations';
import {
  ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS,
  ADMIN_VISUALIZATION_READINESS_POLL_INTERVAL_MS,
} from './adminConstants';

const ACTIVE_JOB_STATUSES = new Set<JobStatus>(['submitted', 'pending', 'running']);
const TERMINAL_VISUALIZATION_READINESS_HTTP_STATUSES = new Set([400, 401, 403, 404, 409, 422]);
export {
  ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS,
  ADMIN_VISUALIZATION_READINESS_POLL_INTERVAL_MS,
} from './adminConstants';

export function isActiveJobStatus(status?: JobStatus | null) {
  return !!status && ACTIVE_JOB_STATUSES.has(status);
}

export function getAdminActiveJobRefetchInterval(
  statusOrJobs?: JobStatus | JobSummary[] | null,
): number | false {
  // Bootstrap reads must keep retrying until the first server snapshot arrives.
  // Once data exists, only the contract's active states continue polling.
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

/** Trame가 준비 또는 실패 상태를 반환할 때까지만 readiness를 polling한다. */
export function getAdminVisualizationReadinessRefetchInterval(
  status?: TrameVisualizationRefreshStatus | null,
): number | false {
  return status === 'ready' || status === 'error'
    ? false
    : ADMIN_VISUALIZATION_READINESS_POLL_INTERVAL_MS;
}

export function isAdminVisualizationReadinessTerminalHttpStatus(
  status?: number | null,
): boolean {
  return status !== undefined
    && status !== null
    && TERMINAL_VISUALIZATION_READINESS_HTTP_STATUSES.has(status);
}
