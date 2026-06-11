import { apiRequest } from '../apiClient';
import { createBackendWebSocketUrl, encodePathSegment, withQuery } from './http';

export type JobStatus =
  | 'submitted'
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface SyncOption {
  sync?: boolean;
}

export interface JobSummary {
  jobId: string;
  status: JobStatus;
  mpiNodes: string[];
  mpiProcesses: number | null;
  submittedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface JobDetail extends JobSummary {
  simulationId: string;
  resultId: string | null;
  labJobId: string | null;
  progress: number | null;
  currentStep: string | null;
  errorMessage: string | null;
}

export interface JobEvent {
  eventId: string;
  type: string;
  message: string;
  createdAt: string;
}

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

export interface CancelJobResponse {
  jobId: string;
  status: 'cancelled';
  cancelledAt: string;
}

export interface JobMonitorWebSocketParams {
  accessToken: string;
  sync?: boolean;
}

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
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function listSimulationJobs(
  simulationId: string,
  params: SyncOption = {},
): Promise<{ items: JobSummary[] }> {
  return apiRequest(
    withQuery(`/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`, params),
  );
}

export function getJob(jobId: string, params: SyncOption = {}): Promise<JobDetail> {
  return apiRequest(withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}`, params));
}

export function cancelJob(jobId: string): Promise<CancelJobResponse> {
  return apiRequest(`/api/v1/jobs/${encodePathSegment(jobId)}/cancel`, {
    method: 'POST',
  });
}

export function listJobEvents(
  jobId: string,
  params: SyncOption = {},
): Promise<{ items: JobEvent[] }> {
  return apiRequest(withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/events`, params));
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
