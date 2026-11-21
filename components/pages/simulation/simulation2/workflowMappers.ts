import type { JobStatus, JobSummary } from '@/lib/api/sharedTypes';
import type {
  SimulationStatus,
  WorkflowStage,
} from './workflowTypes';

const simulationStatusToWorkflowStage = {
  draft: 'draft',
  ready: 'draft',
  queued: 'queued',
  running: 'running',
  completed: 'completed',
  failed: 'failed',
} satisfies Record<SimulationStatus, WorkflowStage>;

const jobStatusToWorkflowStage = {
  pausing: 'pausing',
  paused: 'paused',
  resuming: 'resuming',
  submitted: 'queued',
  pending: 'queued',
  running: 'running',
  completed: 'completed',
  failed: 'failed',
  cancelled: 'cancelled',
  imported: 'completed',
} satisfies Record<JobStatus, WorkflowStage>;

const terminalJobStatusSet = new Set<JobStatus>(['completed', 'failed', 'cancelled', 'imported']);

type SubmittedJobSnapshot = {
  status: JobStatus;
  submittedAt: string;
};

function sortJobsByNewestSubmission<T extends { submittedAt: string }>(jobs: T[]): T[] {
  return [...jobs].sort((left, right) => {
    const leftTime = Date.parse(left.submittedAt);
    const rightTime = Date.parse(right.submittedAt);
    return (Number.isFinite(rightTime) ? rightTime : 0)
      - (Number.isFinite(leftTime) ? leftTime : 0);
  });
}

export function pickLatestActiveJob<T extends SubmittedJobSnapshot>(jobs: T[]): T | undefined {
  return sortJobsByNewestSubmission(jobs).find(job => !terminalJobStatusSet.has(job.status));
}

export function pickLatestJob<T extends { submittedAt: string }>(jobs: T[]): T | undefined {
  return sortJobsByNewestSubmission(jobs)[0];
}

/** Projects confirmed Lab node names from running Jobs without slot counts. */
export function getRunningJobNodeNames(jobs: Pick<JobSummary, 'status' | 'mpiNodes'>[]): string[] {
  const names = jobs
    .filter(job => ['running', 'pausing', 'resuming'].includes(job.status))
    .flatMap(job => job.mpiNodes)
    .map(allocation => allocation.slice(0, allocation.lastIndexOf(':')))
    .filter(Boolean);
  return [...new Set(names)];
}

/** Prefer the newest in-progress Job, then fall back to the newest Job overall. */
export function pickLatestActiveOrLatestJob<T extends SubmittedJobSnapshot>(
  jobs: T[],
): T | undefined {
  return pickLatestActiveJob(jobs) ?? pickLatestJob(jobs);
}

/**
 * A stop request is transient. A confirmed terminal Job always wins over a
 * late stop_pending response or a stale persisted flag.
 */
export function isJobCancellationPending(
  status: JobStatus | null | undefined,
  cancelRequested: boolean,
): boolean {
  return cancelRequested && !(status && terminalJobStatusSet.has(status));
}

export function mapSimulationStageToWorkflowStage(status: SimulationStatus): WorkflowStage {
  return simulationStatusToWorkflowStage[status] ?? 'idle';
}

export function mapJobStatusToWorkflowStage(
  status: JobStatus,
  previous: WorkflowStage,
): WorkflowStage {
  return jobStatusToWorkflowStage[status] ?? previous;
}

export function getStableJobStatus(
  previous: JobStatus | null | undefined,
  incoming: JobStatus,
): JobStatus;
export function getStableJobStatus(
  previous: JobStatus | null | undefined,
  incoming: JobStatus | null | undefined,
): JobStatus | null;
export function getStableJobStatus(
  previous: JobStatus | null | undefined,
  incoming: JobStatus | null | undefined,
): JobStatus | null {
  // A canonical terminal snapshot may be corrected to another terminal state
  // by a later sync. Only reject a stale non-terminal response that arrives
  // after a terminal state has already been observed.
  if (
    previous
    && terminalJobStatusSet.has(previous)
    && incoming
    && !terminalJobStatusSet.has(incoming)
  ) {
    return previous;
  }

  return incoming ?? previous ?? null;
}
