import { apiRequest, type ApiRequestOptions } from '../apiClient';
import { createBackendWebSocketUrl, encodePathSegment, withQuery } from './http';
import type {
  JobDetail,
  JobEvent,
  JobStatus,
  JobSummary,
  SyncOption,
} from './sharedTypes';

export type {
  JobDetail,
  JobEvent,
  JobStatus,
  JobSummary,
  SyncOption,
} from './sharedTypes';

export interface SubmitSimulationJobBody {
  autoVisualization: boolean;
}

export interface SubmitSimulationJobResponse {
  jobId: string;
  simulationId: string;
  status: JobStatus;
  submittedAt: string;
  labJobId: string | null;
  warnings: Array<Record<string, unknown>>;
  expectedProcessCount: number | null;
}

export interface CancelledJobResponse {
  jobId: string;
  status: 'cancelled';
  cancelledAt: string;
}

export interface StopPendingJobResponse {
  jobId: string;
  status: 'stop_pending';
  cancelledAt: null;
}

export type CancelJobResponse = CancelledJobResponse | StopPendingJobResponse;

export interface JobMonitorWebSocketParams {
  accessToken: string;
  sync?: boolean;
}

export type JobReadRequestOptions = Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>;

export function isTerminalJobStatus(status: JobStatus | null | undefined): boolean {
  return status === 'completed' || status === 'failed' || status === 'cancelled';
}

export function isCancellableJobStatus(status: JobStatus | null | undefined): boolean {
  return status === 'submitted' || status === 'pending' || status === 'running';
}

export function isActiveJobStatus(status: JobStatus | null | undefined): boolean {
  return isCancellableJobStatus(status);
}

export function submitSimulationJob(
  simulationId: string,
  body: SubmitSimulationJobBody,
): Promise<SubmitSimulationJobResponse> {
  return apiRequest<SubmitSimulationJobResponse>(`/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`, {
    method: 'POST',
    body: JSON.stringify({
      autoVisualization: body.autoVisualization,
    }),
  });
}

export function listSimulationJobs(
  simulationId: string,
  params: SyncOption = {},
): Promise<{ items: JobSummary[] }> {
  return apiRequest<{ items: JobSummary[] }>(
    withQuery(`/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`, params),
  );
}

export function getJob(
  jobId: string,
  params: SyncOption = {},
  requestOptions?: JobReadRequestOptions,
): Promise<JobDetail> {
  const path = withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}`, params);
  return requestOptions
    ? apiRequest<JobDetail>(path, requestOptions)
    : apiRequest<JobDetail>(path);
}

export function cancelJob(jobId: string): Promise<CancelJobResponse> {
  return apiRequest<CancelJobResponse>(`/api/v1/jobs/${encodePathSegment(jobId)}/cancel`, {
    method: 'POST',
  });
}

export function listJobEvents(
  jobId: string,
  params: SyncOption = {},
  requestOptions?: JobReadRequestOptions,
): Promise<{ items: JobEvent[] }> {
  const path = withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/events`, params);
  return requestOptions
    ? apiRequest<{ items: JobEvent[] }>(path, requestOptions)
    : apiRequest<{ items: JobEvent[] }>(path);
}

export function createJobMonitorWebSocketUrl(
  jobId: string,
  params: JobMonitorWebSocketParams,
) {
  return createBackendWebSocketUrl(
    `/api/v1/jobs/${encodePathSegment(jobId)}/monitor/ws`,
    params,
  );
}
