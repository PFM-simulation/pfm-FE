import { apiRequest, ApiError } from '../apiClient';
import { encodePathSegment } from './http';
import { JOB_STATUSES, type JobStatus } from './sharedTypes';

export type CheckpointStatus = JobStatus;
export interface JobCheckpoint {
  snapshot: string | null;
  step: number | null;
  time: string | null;
  operationId: string | null;
  outputHistory: string | null;
}
export interface JobCheckpointState {
  jobId: string;
  status: CheckpointStatus;
  checkpoint: JobCheckpoint | null;
  latest: JobCheckpoint | null;
  canPause: boolean;
  canResume: boolean;
  reason: string | null;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function checkpoint(value: unknown): value is JobCheckpoint | null {
  return value === null || (record(value)
    && (value.step === null || (typeof value.step === 'number' && Number.isSafeInteger(value.step) && value.step >= 0))
    && ['snapshot', 'time', 'operationId', 'outputHistory'].every(key => value[key] === null || typeof value[key] === 'string'));
}
export function parseJobCheckpointState(value: unknown, jobId: string): JobCheckpointState {
  if (!record(value) || value.jobId !== jobId
    || !JOB_STATUSES.includes(value.status as JobStatus)
    || !checkpoint(value.checkpoint) || !checkpoint(value.latest)
    || typeof value.canPause !== 'boolean' || typeof value.canResume !== 'boolean'
    || !(value.reason === null || typeof value.reason === 'string')) {
    throw new ApiError(502, { error: { code: 'INVALID_CHECKPOINT_RESPONSE', message: 'Invalid Job checkpoint response.' } });
  }
  return value as unknown as JobCheckpointState;
}
export async function requestJobCheckpoint(jobId: string, action: 'checkpoints' | 'pause' | 'resume', signal?: AbortSignal): Promise<JobCheckpointState> {
  const resource = { checkpoints: 'checkpoints', pause: 'pause-requests', resume: 'resume-requests' }[action];
  const value = await apiRequest<unknown>(`/api/v1/jobs/${encodePathSegment(jobId)}/${resource}`, {
    // Leave time for the API's default 300 s Lab call and response delivery.
    method: action === 'checkpoints' ? 'GET' : 'POST', cache: 'no-store',
    timeoutMs: action === 'checkpoints' ? 90_000 : 360_000, signal,
  });
  return parseJobCheckpointState(value, jobId);
}
