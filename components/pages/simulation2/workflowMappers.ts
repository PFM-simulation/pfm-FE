import { JOB_STATUSES, type JobStatus } from '@/lib/api/sharedTypes';
import type {
  JobMonitorStatusHint,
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

const jobStatusSet = new Set<string>(JOB_STATUSES);

const emptyJobMonitorStatusHint = {
  status: null,
  currentStep: null,
  progress: null,
  errorMessage: null,
} satisfies JobMonitorStatusHint;

export type JobMonitorMessageDto =
  | (JobMonitorStatusHint & { kind: 'status' })
  | (JobMonitorStatusHint & { kind: 'progress' })
  | (JobMonitorStatusHint & { kind: 'error' })
  | (JobMonitorStatusHint & { kind: 'unknown' });

export type ParseJobMonitorMessageResult =
  | { ok: true; message: JobMonitorMessageDto }
  | { ok: false; message: null; reason: 'not_object' };

export function mapSimulationStageToWorkflowStage(status: SimulationStatus): WorkflowStage {
  return simulationStatusToWorkflowStage[status] ?? 'idle';
}

export function mapJobStatusToWorkflowStage(
  status: JobStatus,
  previous: WorkflowStage,
): WorkflowStage {
  return jobStatusToWorkflowStage[status] ?? previous;
}

export function getJobStatusHint(value: unknown): JobStatus | null {
  if (typeof value === 'string' && jobStatusSet.has(value)) {
    return value as JobStatus;
  }

  return null;
}

function toNonEmptyString(value: unknown) {
  return typeof value === 'string' && value ? value : null;
}

function clampProgress(value: number | null) {
  return value === null ? null : Math.max(0, Math.min(100, value));
}

function getJobMonitorMessageKind(hint: JobMonitorStatusHint): JobMonitorMessageDto['kind'] {
  if (hint.errorMessage) return 'error';
  if (hint.status) return 'status';
  if (hint.currentStep || hint.progress !== null) return 'progress';
  return 'unknown';
}

export function parseJobMonitorMessage(raw: unknown): ParseJobMonitorMessageResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, message: null, reason: 'not_object' };
  }

  const message = raw as Record<string, unknown>;
  const status = getJobStatusHint(message.status) || getJobStatusHint(message.state);
  const currentStep =
    toNonEmptyString(message.currentStep) ||
    toNonEmptyString(message.current_step) ||
    toNonEmptyString(message.message) ||
    null;
  const rawProgress = typeof message.progress === 'number'
    ? message.progress
    : typeof message.progress_percent === 'number'
      ? message.progress_percent
      : null;
  const progress = clampProgress(rawProgress);
  const errorMessage =
    toNonEmptyString(message.errorMessage) ||
    toNonEmptyString(message.error_message) ||
    toNonEmptyString(message.error) ||
    null;

  const hint = {
    status,
    currentStep,
    progress,
    errorMessage,
  } satisfies JobMonitorStatusHint;

  return {
    ok: true,
    message: {
      kind: getJobMonitorMessageKind(hint),
      ...hint,
    },
  };
}

export function getJobMonitorStatusHint(raw: unknown): JobMonitorStatusHint {
  const result = parseJobMonitorMessage(raw);
  if (!result.ok) return emptyJobMonitorStatusHint;

  return {
    status: result.message.status,
    currentStep: result.message.currentStep,
    progress: result.message.progress,
    errorMessage: result.message.errorMessage,
  };
}
