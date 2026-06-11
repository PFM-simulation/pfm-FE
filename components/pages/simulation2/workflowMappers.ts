import type { JobStatus } from '@/lib/api/jobs';
import type {
  JobMonitorStatusHint,
  SimulationStatus,
  WorkflowStage,
} from './workflowTypes';

export function mapSimulationStageToWorkflowStage(status: SimulationStatus): WorkflowStage {
  switch (status) {
    case 'draft':
    case 'ready':
      return 'draft';
    case 'queued':
      return 'queued';
    case 'running':
      return 'running';
    case 'completed':
      return 'completed';
    case 'failed':
      return 'failed';
    default:
      return 'idle';
  }
}

export function mapJobStatusToWorkflowStage(
  status: JobStatus,
  previous: WorkflowStage,
): WorkflowStage {
  if (status === 'running') return 'running';
  if (status === 'completed') return 'completed';
  if (status === 'failed') return 'failed';
  if (status === 'cancelled') return 'cancelled';
  if (status === 'pending' || status === 'submitted') return 'queued';
  return previous;
}

export function getJobStatusHint(value: unknown): JobStatus | null {
  if (
    value === 'submitted'
    || value === 'pending'
    || value === 'running'
    || value === 'completed'
    || value === 'failed'
    || value === 'cancelled'
  ) {
    return value;
  }

  return null;
}

export function getJobMonitorStatusHint(raw: unknown): JobMonitorStatusHint {
  if (!raw || typeof raw !== 'object') {
    return {
      status: null,
      currentStep: null,
      progress: null,
      errorMessage: null,
    };
  }

  const message = raw as Record<string, unknown>;
  const status = getJobStatusHint(message.status) || getJobStatusHint(message.state);
  const currentStep =
    (typeof message.currentStep === 'string' && message.currentStep) ||
    (typeof message.current_step === 'string' && message.current_step) ||
    (typeof message.message === 'string' && message.message) ||
    null;
  const rawProgress = typeof message.progress === 'number'
    ? message.progress
    : typeof message.progress_percent === 'number'
      ? message.progress_percent
      : null;
  const progress = rawProgress === null ? null : Math.max(0, Math.min(100, rawProgress));
  const errorMessage =
    (typeof message.errorMessage === 'string' && message.errorMessage) ||
    (typeof message.error_message === 'string' && message.error_message) ||
    (typeof message.error === 'string' && message.error) ||
    null;

  return {
    status,
    currentStep,
    progress,
    errorMessage,
  };
}
