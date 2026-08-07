import type { JobStatus } from '@/lib/api/sharedTypes';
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
  submitted: 'queued',
  pending: 'queued',
  running: 'running',
  completed: 'completed',
  failed: 'failed',
  cancelled: 'cancelled',
} satisfies Record<JobStatus, WorkflowStage>;

const terminalJobStatusSet = new Set<JobStatus>(['completed', 'failed', 'cancelled']);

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
  if (previous && terminalJobStatusSet.has(previous)) {
    return previous;
  }

  return incoming ?? previous ?? null;
}
