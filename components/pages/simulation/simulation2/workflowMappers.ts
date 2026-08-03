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
const terminalJobStatusSet = new Set<JobStatus>(['completed', 'failed', 'cancelled']);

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
  | (JobMonitorStatusHint & { kind: 'ping' })
  | (JobMonitorStatusHint & { kind: 'unknown' });

export type ParseJobMonitorMessageResult =
  | { ok: true; message: JobMonitorMessageDto }
  | { ok: false; message: null; reason: 'not_object' | 'identity_mismatch' };

export interface JobMonitorMessageIdentity {
  jobId: string;
  simulationId: string;
}

export type JobMonitorChannel = 'status' | 'scalars' | 'images';

export interface JobMonitorSubscribeMessage {
  type: 'subscribe';
  /** 명세: 필요한 채널만 구독한다. 프론트는 현재 status 만 소비한다. */
  channels: JobMonitorChannel[];
  image_fields: [];
}

export interface JobMonitorPongMessage {
  type: 'pong';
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

export function getJobStatusHint(value: unknown): JobStatus | null {
  if (typeof value === 'string' && jobStatusSet.has(value)) {
    return value as JobStatus;
  }

  return null;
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

export function createJobMonitorSubscribeMessage(): JobMonitorSubscribeMessage {
  return {
    type: 'subscribe',
    // 프론트는 status 메시지만 소비한다. scalar_data 파서가 없으므로 scalars 채널은
    // 구독하지 않는다 (명세: 필요한 채널만 구독).
    channels: ['status'],
    image_fields: [],
  };
}

export function createJobMonitorPongMessage(): JobMonitorPongMessage {
  return { type: 'pong' };
}

function toNonEmptyString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : null;
}

function getJobMonitorMessageKind(
  type: string | null,
  hint: JobMonitorStatusHint,
): JobMonitorMessageDto['kind'] {
  if (type === 'ping') return 'ping';
  if (type === 'error') return 'error';
  if (hint.status) return 'status';
  if (hint.currentStep || hint.progress !== null) return 'progress';
  return 'unknown';
}

export function parseJobMonitorMessage(
  raw: unknown,
  expectedIdentity?: JobMonitorMessageIdentity,
): ParseJobMonitorMessageResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, message: null, reason: 'not_object' };
  }

  const message = raw as Record<string, unknown>;
  const type = toNonEmptyString(message.type);
  const isConnectionControlMessage = type === 'ping' || type === 'pong';
  const hasMismatchedIdentity =
    message.jobId !== expectedIdentity?.jobId
    || message.simulationId !== expectedIdentity?.simulationId;
  const hasMismatchedOptionalControlIdentity =
    (message.jobId !== undefined && message.jobId !== expectedIdentity?.jobId)
    || (
      message.simulationId !== undefined
      && message.simulationId !== expectedIdentity?.simulationId
    );

  if (
    expectedIdentity
    && (
      isConnectionControlMessage
        ? hasMismatchedOptionalControlIdentity
        : hasMismatchedIdentity
    )
  ) {
    return { ok: false, message: null, reason: 'identity_mismatch' };
  }

  const isStatusMessage = type === 'status';
  const isErrorMessage = type === 'error';
  const rawStatus = message.state;
  const status = isStatusMessage
    ? getJobStatusHint(rawStatus)
    : null;
  const hasUnknownStatus = isStatusMessage && rawStatus != null && status === null;
  const publicMessage = toNonEmptyString(message.message);
  const currentStep = (isStatusMessage && !hasUnknownStatus) || isErrorMessage
    ? publicMessage
    : null;
  const progress = null;
  const errorMessage = isErrorMessage
    ? publicMessage
    : null;

  const hint = {
    status,
    currentStep,
    progress,
    errorMessage,
  } satisfies JobMonitorStatusHint;

  return {
    ok: true,
    message: {
      kind: getJobMonitorMessageKind(type, hint),
      ...hint,
    },
  };
}

export function getJobMonitorStatusHint(
  raw: unknown,
  expectedIdentity?: JobMonitorMessageIdentity,
): JobMonitorStatusHint {
  const result = parseJobMonitorMessage(raw, expectedIdentity);
  if (!result.ok) return emptyJobMonitorStatusHint;

  return {
    status: result.message.status,
    currentStep: result.message.currentStep,
    progress: result.message.progress,
    errorMessage: result.message.errorMessage,
  };
}
