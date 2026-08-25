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

export interface JobLogRecentLinesResponse {
  log: string;
  total_lines: number;
}

export interface JobLogSectionResponse {
  section_id: string;
  section: number;
  log: string;
  total_lines: number;
  complete: boolean;
  revision: number;
  cursor: string;
  has_more: boolean;
}

export interface JobLogEvent {
  type: 'append' | 'complete' | 'section';
  section_id: string;
  section?: number;
  content?: string;
  log?: string;
  total_lines?: number;
  complete?: boolean;
  revision: number;
}

export interface JobLogUpdatesResponse {
  events: JobLogEvent[];
  next_cursor: string | null;
  reset: boolean;
  has_more: boolean;
}

export interface JobLogSectionsResponse {
  total_sections: number;
}

export type JobReadRequestOptions = Partial<Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isSafeInteger(value)
    && value >= 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseJobLogRecentLinesResponse(payload: unknown): JobLogRecentLinesResponse {
  if (!isRecord(payload)) {
    throw new Error('Job log recent-lines response must be an object.');
  }

  if (typeof payload.log !== 'string' || !isNonNegativeInteger(payload.total_lines)) {
    throw new Error('Job log recent-lines response has an invalid shape.');
  }

  return { log: payload.log, total_lines: payload.total_lines };
}

function parseJobLogSectionResponse(payload: unknown): JobLogSectionResponse {
  if (!isRecord(payload)) {
    throw new Error('Job log section response must be an object.');
  }

  if (
    !isNonEmptyString(payload.section_id)
    || !isNonNegativeInteger(payload.section)
    || typeof payload.log !== 'string'
    || !isNonNegativeInteger(payload.total_lines)
    || typeof payload.complete !== 'boolean'
    || !isNonNegativeInteger(payload.revision)
    || !isNonEmptyString(payload.cursor)
    || typeof payload.has_more !== 'boolean'
  ) {
    throw new Error('Job log section response has an invalid shape.');
  }

  return {
    section_id: payload.section_id,
    section: payload.section,
    log: payload.log,
    total_lines: payload.total_lines,
    complete: payload.complete,
    revision: payload.revision,
    cursor: payload.cursor,
    has_more: payload.has_more,
  };
}

function parseJobLogEvent(payload: unknown): JobLogEvent {
  if (!isRecord(payload)) throw new Error('Job log event must be an object.');
  if (
    (payload.type !== 'append' && payload.type !== 'complete' && payload.type !== 'section')
    || !isNonEmptyString(payload.section_id)
    || !isNonNegativeInteger(payload.revision)
  ) {
    throw new Error('Job log event identity is invalid.');
  }

  if (
    payload.section !== undefined && !isNonNegativeInteger(payload.section)
    || payload.content !== undefined && typeof payload.content !== 'string'
    || payload.log !== undefined && typeof payload.log !== 'string'
    || payload.total_lines !== undefined && !isNonNegativeInteger(payload.total_lines)
    || payload.complete !== undefined && typeof payload.complete !== 'boolean'
  ) {
    throw new Error('Job log event fields are invalid.');
  }

  if (
    payload.type === 'append'
    && (typeof payload.content !== 'string' || !isNonNegativeInteger(payload.total_lines))
  ) {
    throw new Error('Job log append event is incomplete.');
  }
  if (
    payload.type === 'section'
    && (
      !isNonNegativeInteger(payload.section)
      || typeof payload.log !== 'string'
      || !isNonNegativeInteger(payload.total_lines)
      || typeof payload.complete !== 'boolean'
    )
  ) {
    throw new Error('Job log section event is incomplete.');
  }

  const event: JobLogEvent = {
    type: payload.type,
    section_id: payload.section_id,
    revision: payload.revision,
  };
  if (isNonNegativeInteger(payload.section)) event.section = payload.section;
  if (typeof payload.content === 'string') event.content = payload.content;
  if (typeof payload.log === 'string') event.log = payload.log;
  if (isNonNegativeInteger(payload.total_lines)) event.total_lines = payload.total_lines;
  if (typeof payload.complete === 'boolean') event.complete = payload.complete;
  return event;
}

function parseJobLogUpdatesResponse(payload: unknown): JobLogUpdatesResponse {
  if (!isRecord(payload)) {
    throw new Error('Job log update response must be an object.');
  }
  if (
    !Array.isArray(payload.events)
    || (payload.next_cursor !== null && !isNonEmptyString(payload.next_cursor))
    || typeof payload.reset !== 'boolean'
    || typeof payload.has_more !== 'boolean'
  ) {
    throw new Error('Job log update response has an invalid shape.');
  }

  return {
    events: payload.events.map(parseJobLogEvent),
    next_cursor: payload.next_cursor as string | null,
    reset: payload.reset,
    has_more: payload.has_more,
  };
}

function parseJobLogSectionsResponse(payload: unknown): JobLogSectionsResponse {
  if (!isRecord(payload) || !isNonNegativeInteger(payload.total_sections)) {
    throw new Error('Job log sections response has an invalid shape.');
  }
  return { total_sections: payload.total_sections };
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

/** Reads recent Lab log lines without creating a server-side polling snapshot. */
export function getJobLogRecentLines(
  jobId: string,
  lines?: number,
  requestOptions: JobReadRequestOptions = {},
): Promise<JobLogRecentLinesResponse> {
  return apiRequest<unknown>(
    withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/log`, { lines }),
    requestOptions,
  ).then(parseJobLogRecentLinesResponse);
}

/** Bootstraps one chronological Lab log section and its opaque cursor. */
export function getJobLogSection(
  jobId: string,
  section: number,
  requestOptions: JobReadRequestOptions = {},
): Promise<JobLogSectionResponse> {
  return apiRequest<unknown>(
    withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/log`, { section }),
    requestOptions,
  ).then(parseJobLogSectionResponse);
}

/** Reads the next ordered Lab log event batch for an opaque cursor. */
export function getJobLogUpdates(
  jobId: string,
  cursor: string,
  requestOptions: JobReadRequestOptions = {},
): Promise<JobLogUpdatesResponse> {
  return apiRequest<unknown>(
    withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/log`, { cursor }),
    requestOptions,
  ).then(parseJobLogUpdatesResponse);
}

/** Reads the number of completed chronological Lab log sections. */
export function getJobLogSections(
  jobId: string,
  requestOptions: JobReadRequestOptions = {},
): Promise<JobLogSectionsResponse> {
  return apiRequest<unknown>(
    `/api/v1/jobs/${encodePathSegment(jobId)}/log/sections`,
    requestOptions,
  ).then(parseJobLogSectionsResponse);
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
