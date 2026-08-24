import { apiRequest, type ApiRequestOptions } from '../apiClient';
import {
  encodePathSegment,
  withQuery,
} from './http';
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
  title: string;
  description?: string | null;
  autoVisualization: boolean;
  mpiNodes?: string[];
  tdbFile?: string | null;
}

export interface UpdateJobTitleBody {
  title: string;
}

export interface UpdateJobResponse {
  jobId: string;
  title: string;
  description: string | null;
}

export interface SubmitSimulationJobResponse {
  jobId: string;
  simulationId: string;
  title: string;
  description: string | null;
  status: JobStatus;
  submittedAt: string;
  labJobId: string | null;
  warnings: Array<Record<string, unknown>>;
  expectedProcessCount: number | null;
}

export interface HistoricalJobInputSummary {
  jobId: string;
  title: string;
}

export interface HistoricalJobInputListParams {
  page?: number;
  pageSize?: number;
  title?: string;
}

export interface HistoricalJobInputListResponse {
  items: HistoricalJobInputSummary[];
  page: number;
  pageSize: number;
  total: number;
}

export interface HistoricalJobInputFile {
  jobId: string;
  title: string;
  description: string | null;
  filename: string;
  content: string;
  contentEncoding: 'utf-8';
  mediaType: 'text/plain';
  sizeBytes: number;
}

export interface HistoricalJobInputPayload {
  jobId: string;
  title: string;
  description: string | null;
  /** Lab returns the case name as originally stored; it may not be in the current approved catalog. */
  inputTemplate: string;
  /** Lab returns the alloy family as originally stored; it may not be in the current approved catalog. */
  alloyType: string;
  dictionaryVersion: string;
  /** Always `null` — the lab server no longer reads template files to build this response. */
  inputTemplateVersion: string | null;
  /** Exact TDB filename used by the historical job, or its recorded default. */
  tdbFile: string;
  parameterCount: number;
  requestPayload: {
    simulationName: null;
    alloyType: string;
    inputTemplate: string;
    inputTemplateVersion: string | null;
    tdbFile: string;
    parameterDictionaryVersion: string;
    parameters: Array<{
      inputName: string;
      actualInputName: string;
      parameterLabel: string | null;
      value: string | null;
    }>;
    mpiNodes: [];
  };
  unmappedInputNames: string[];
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

export const DEFAULT_JOB_LOG_LINES = 100;

export interface JobLogParams {
  lines?: number;
}

export interface JobLogResponse {
  jobId: string;
  log: string;
  totalLines: number | null;
  message: string | null;
  error: string | null;
}

export type JobReadRequestOptions = Partial<Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>>;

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
  const title = body.title.trim();
  // description 은 null 허용 계약이다 — null 이 들어오면 trim 없이 null 그대로 전송한다.
  const normalizedDescription = typeof body.description === 'string'
    ? body.description.trim()
    : body.description;

  return apiRequest<SubmitSimulationJobResponse>(`/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`, {
    method: 'POST',
    body: JSON.stringify({
      title,
      ...(body.description !== undefined
        ? { description: normalizedDescription === '' ? null : normalizedDescription }
        : {}),
      autoVisualization: body.autoVisualization,
      ...(body.mpiNodes !== undefined ? { mpiNodes: body.mpiNodes } : {}),
      ...(body.tdbFile != null && body.tdbFile.trim() !== '' ? { tdbFile: body.tdbFile.trim() } : {}),
    }),
  });
}

export function updateJobTitle(
  jobId: string,
  body: UpdateJobTitleBody,
): Promise<UpdateJobResponse> {
  return apiRequest<UpdateJobResponse>(`/api/v1/jobs/${encodePathSegment(jobId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      title: body.title.trim(),
    }),
  });
}

export function listHistoricalJobInputs(
  params: HistoricalJobInputListParams = {},
): Promise<HistoricalJobInputListResponse> {
  return apiRequest<HistoricalJobInputListResponse>(
    withQuery('/api/v1/job-inputs', params),
  );
}

export function getHistoricalJobInputPayload(
  jobId: string,
): Promise<HistoricalJobInputPayload> {
  return apiRequest<HistoricalJobInputPayload>(
    `/api/v1/jobs/${encodePathSegment(jobId)}/input-payload`,
  );
}

export function getHistoricalJobInputFile(
  jobId: string,
): Promise<HistoricalJobInputFile> {
  return apiRequest<HistoricalJobInputFile>(
    `/api/v1/jobs/${encodePathSegment(jobId)}/input`,
  );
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

/**
 * Reads the recent Lab log tail mapped by the public API Job UUID.
 * Lab owner/simulation identifiers remain behind the backend adapter boundary.
 */
export function getJobLog(
  jobId: string,
  params: JobLogParams = {},
  requestOptions?: JobReadRequestOptions,
): Promise<JobLogResponse> {
  const path = withQuery(
    `/api/v1/jobs/${encodePathSegment(jobId)}/log`,
    params,
  );

  return requestOptions
    ? apiRequest<JobLogResponse>(path, requestOptions)
    : apiRequest<JobLogResponse>(path);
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
