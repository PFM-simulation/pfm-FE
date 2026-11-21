import { ApiError, apiRequest, type ApiRequestOptions } from '../apiClient';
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
  /** Required only for the server-prepared runtime input path. */
  executionPreparationId?: string;
  /** Required for manual submit and omitted for server-generated automatic titles. */
  title?: string | null;
  description?: string | null;
  mpiNodes?: string[];
  tdbFile?: string | null;
}

export interface SubmitSimulationJobOptions {
  /** Generates the Job title from the canonical submit parameters before Job creation. */
  autoSubmit?: boolean;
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

const HISTORICAL_INPUT_PAYLOAD_FIELDS: ReadonlySet<string> = new Set([
  'jobId',
  'title',
  'description',
  'inputTemplate',
  'alloyType',
  'dictionaryVersion',
  'inputTemplateVersion',
  'tdbFile',
  'parameterCount',
  'requestPayload',
  'unmappedInputNames',
]);

const HISTORICAL_INPUT_REQUEST_FIELDS: ReadonlySet<string> = new Set([
  'simulationName',
  'alloyType',
  'inputTemplate',
  'inputTemplateVersion',
  'tdbFile',
  'parameterDictionaryVersion',
  'parameters',
  'mpiNodes',
]);

const HISTORICAL_INPUT_PARAMETER_FIELDS: ReadonlySet<string> = new Set([
  'inputName',
  'actualInputName',
  'parameterLabel',
  'value',
]);

const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;
const CANONICAL_INPUT_NAME_PATTERN = /^[A-Z_][A-Z0-9_]*$/;
const ACTUAL_INPUT_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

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

/** Exact snake_case DTO returned by `GET /jobs/{jobId}/log?lines=N`. */
export interface JobLogRecentLinesResponse {
  log: string;
  total_lines: number;
}

/** Exact snake_case DTO returned by `GET /jobs/{jobId}/log?section=N`. */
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

/** Exact append payload documented for `GET /jobs/{jobId}/log?cursor=...`. */
export interface JobLogAppendEvent {
  type: 'append';
  section_id: string;
  content: string;
  total_lines: number;
  complete: boolean;
  revision: number;
}

/**
 * Control-only normalization for cursor events whose complete field contract
 * is not published. Callers must recover through a validated section snapshot.
 */
export interface JobLogResyncEvent {
  type: 'complete' | 'section';
}

export type JobLogUpdateEvent = JobLogAppendEvent | JobLogResyncEvent;

/** Validated cursor batch with non-append events reduced to resync signals. */
export interface JobLogUpdateResponse {
  events: JobLogUpdateEvent[];
  next_cursor: string | null;
  reset: boolean;
  has_more: boolean;
}

/** Exact snake_case DTO returned by `GET /jobs/{jobId}/log/sections`. */
export interface JobLogSectionCountResponse {
  total_sections: number;
}

const JOB_LOG_RECENT_LINES_RESPONSE_FIELDS: ReadonlySet<string> = new Set([
  'log',
  'total_lines',
]);

const JOB_LOG_SECTION_RESPONSE_FIELDS: ReadonlySet<string> = new Set([
  'section_id',
  'section',
  'log',
  'total_lines',
  'complete',
  'revision',
  'cursor',
  'has_more',
]);

const JOB_LOG_UPDATE_RESPONSE_FIELDS: ReadonlySet<string> = new Set([
  'events',
  'next_cursor',
  'reset',
  'has_more',
]);

const JOB_LOG_APPEND_EVENT_FIELDS: ReadonlySet<string> = new Set([
  'type',
  'section_id',
  'content',
  'total_lines',
  'complete',
  'revision',
]);

const JOB_LOG_SECTION_COUNT_RESPONSE_FIELDS: ReadonlySet<string> = new Set([
  'total_sections',
]);

const MAX_JOB_LOG_CURSOR_LENGTH = 256;

export type JobReadRequestOptions = Partial<Pick<ApiRequestOptions, 'signal' | 'timeoutMs' | 'cache'>>;

export function isTerminalJobStatus(status: JobStatus | null | undefined): boolean {
  return status === 'completed' || status === 'failed' || status === 'cancelled' || status === 'imported';
}

export function isCancellableJobStatus(status: JobStatus | null | undefined): boolean {
  return status === 'submitted' || status === 'pending' || status === 'running';
}

export function isActiveJobStatus(status: JobStatus | null | undefined): boolean {
  return isCancellableJobStatus(status) || status === 'pausing' || status === 'paused' || status === 'resuming';
}

/** Identifies log endpoint responses that mean the Lab log resource is not available yet. */
export function isJobLogUnavailableError(error: unknown): boolean {
  return error instanceof ApiError && (
    error.status === 404
    || (
      error.status === 409
      && error.code === 'LAB_JOB_ID_REQUIRED'
    )
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isSafeInteger(value)
    && value >= 0;
}

function hasExactFields(
  payload: Record<string, unknown>,
  expectedFields: ReadonlySet<string>,
): boolean {
  const fields = Object.keys(payload);
  return fields.length === expectedFields.size
    && fields.every(field => expectedFields.has(field));
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function invalidHistoricalInputPayloadResponse(): ApiError {
  return new ApiError(502, { error: {
    code: 'INVALID_HISTORICAL_INPUT_RESPONSE',
    message: 'The historical Job input payload does not match the requested Job or parameter contract.',
  } });
}

/** Validates the current-dictionary projection of one historical Job input. */
function parseHistoricalJobInputPayload(
  payload: unknown,
  expectedJobId: string,
): HistoricalJobInputPayload {
  if (
    !isRecord(payload)
    || !hasExactFields(payload, HISTORICAL_INPUT_PAYLOAD_FIELDS)
    || payload.jobId !== expectedJobId
    || !isNonEmptyString(payload.title)
    || !(payload.description === null || typeof payload.description === 'string')
    || !isNonEmptyString(payload.inputTemplate)
    || !isNonEmptyString(payload.alloyType)
    || typeof payload.dictionaryVersion !== 'string'
    || !SHA256_HEX_PATTERN.test(payload.dictionaryVersion)
    || payload.inputTemplateVersion !== null
    || !isNonEmptyString(payload.tdbFile)
    || !isNonNegativeSafeInteger(payload.parameterCount)
    || !isRecord(payload.requestPayload)
    || !hasExactFields(payload.requestPayload, HISTORICAL_INPUT_REQUEST_FIELDS)
    || !Array.isArray(payload.unmappedInputNames)
    || payload.unmappedInputNames.some(inputName => !isNonEmptyString(inputName))
  ) {
    throw invalidHistoricalInputPayloadResponse();
  }

  const requestPayload = payload.requestPayload;
  if (
    requestPayload.simulationName !== null
    || requestPayload.alloyType !== payload.alloyType
    || requestPayload.inputTemplate !== payload.inputTemplate
    || requestPayload.inputTemplateVersion !== null
    || requestPayload.tdbFile !== payload.tdbFile
    || requestPayload.parameterDictionaryVersion !== payload.dictionaryVersion
    || !Array.isArray(requestPayload.parameters)
    || requestPayload.parameters.length !== payload.parameterCount
    || !Array.isArray(requestPayload.mpiNodes)
    || requestPayload.mpiNodes.length !== 0
  ) {
    throw invalidHistoricalInputPayloadResponse();
  }

  const seenInputNames = new Set<string>();
  for (const parameter of requestPayload.parameters) {
    if (
      !isRecord(parameter)
      || !hasExactFields(parameter, HISTORICAL_INPUT_PARAMETER_FIELDS)
      || typeof parameter.inputName !== 'string'
      || !CANONICAL_INPUT_NAME_PATTERN.test(parameter.inputName)
      || seenInputNames.has(parameter.inputName)
      || typeof parameter.actualInputName !== 'string'
      || !ACTUAL_INPUT_NAME_PATTERN.test(parameter.actualInputName)
      || parameter.actualInputName.toUpperCase() !== parameter.inputName
      || !(parameter.parameterLabel === null || typeof parameter.parameterLabel === 'string')
      || !(parameter.value === null || typeof parameter.value === 'string')
    ) {
      throw invalidHistoricalInputPayloadResponse();
    }

    seenInputNames.add(parameter.inputName);
  }

  return payload as unknown as HistoricalJobInputPayload;
}

function parseJobLogRecentLinesResponse(
  payload: unknown,
): JobLogRecentLinesResponse {
  if (
    !isRecord(payload)
    || !hasExactFields(payload, JOB_LOG_RECENT_LINES_RESPONSE_FIELDS)
    || typeof payload.log !== 'string'
    || !isNonNegativeSafeInteger(payload.total_lines)
  ) {
    throw new Error('job log recent-lines response does not match the documented contract.');
  }

  return payload as unknown as JobLogRecentLinesResponse;
}

function parseJobLogSectionResponse(
  payload: unknown,
  expectedSection: number,
): JobLogSectionResponse {
  if (
    !isRecord(payload)
    || !hasExactFields(payload, JOB_LOG_SECTION_RESPONSE_FIELDS)
  ) {
    throw new Error('job log section response must contain the documented fields only.');
  }

  const {
    section_id: sectionId,
    section,
    log,
    total_lines: totalLines,
    complete,
    revision,
    cursor,
    has_more: hasMore,
  } = payload;
  if (
    !isNonEmptyString(sectionId)
    || section !== expectedSection
    || typeof log !== 'string'
    || !isNonNegativeSafeInteger(totalLines)
    || typeof complete !== 'boolean'
    || !isNonNegativeSafeInteger(revision)
    || !isNonEmptyString(cursor)
    || cursor.length > MAX_JOB_LOG_CURSOR_LENGTH
    || typeof hasMore !== 'boolean'
  ) {
    throw new Error('job log section response does not match the documented contract.');
  }

  return payload as unknown as JobLogSectionResponse;
}

function parseJobLogSectionCountResponse(
  payload: unknown,
): JobLogSectionCountResponse {
  if (
    !isRecord(payload)
    || !hasExactFields(payload, JOB_LOG_SECTION_COUNT_RESPONSE_FIELDS)
    || !isNonNegativeSafeInteger(payload.total_sections)
  ) {
    throw new Error('job log section count response does not match the documented contract.');
  }

  return payload as unknown as JobLogSectionCountResponse;
}

function parseJobLogUpdateEvent(payload: unknown): JobLogUpdateEvent {
  if (!isRecord(payload)) {
    throw new Error('job log update event must be an object.');
  }

  if (payload.type === 'complete' || payload.type === 'section') {
    // The public contract names these event types but does not publish their
    // complete field sets. Treat them only as a signal for a strict snapshot
    // resync instead of guessing at an upstream schema.
    return { type: payload.type };
  }

  if (
    payload.type !== 'append'
    || !hasExactFields(payload, JOB_LOG_APPEND_EVENT_FIELDS)
    || !isNonEmptyString(payload.section_id)
    || typeof payload.content !== 'string'
    || !isNonNegativeSafeInteger(payload.total_lines)
    || typeof payload.complete !== 'boolean'
    || !isNonNegativeSafeInteger(payload.revision)
  ) {
    throw new Error('job log update event does not match the documented contract.');
  }

  return payload as unknown as JobLogAppendEvent;
}

function parseJobLogUpdateResponse(payload: unknown): JobLogUpdateResponse {
  if (
    !isRecord(payload)
    || !hasExactFields(payload, JOB_LOG_UPDATE_RESPONSE_FIELDS)
  ) {
    throw new Error('job log update response does not match the documented contract.');
  }

  const {
    events,
    next_cursor: nextCursor,
    reset,
    has_more: hasMore,
  } = payload;
  const normalizedNextCursor = nextCursor === null
    ? null
    : isNonEmptyString(nextCursor) && nextCursor.length <= MAX_JOB_LOG_CURSOR_LENGTH
      ? nextCursor
      : undefined;
  if (
    !Array.isArray(events)
    || normalizedNextCursor === undefined
    || typeof reset !== 'boolean'
    || typeof hasMore !== 'boolean'
  ) {
    throw new Error('job log update response does not match the documented contract.');
  }

  return {
    events: events.map(parseJobLogUpdateEvent),
    next_cursor: normalizedNextCursor,
    reset,
    has_more: hasMore,
  };
}

export function submitSimulationJob(
  simulationId: string,
  body: SubmitSimulationJobBody,
  options: SubmitSimulationJobOptions = {},
): Promise<SubmitSimulationJobResponse> {
  const autoSubmit = options.autoSubmit === true;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!autoSubmit && title.length === 0) {
    throw new RangeError('Manual Job submission requires a non-empty title.');
  }
  // description 은 null 허용 계약이다 — null 이 들어오면 trim 없이 null 그대로 전송한다.
  const normalizedDescription = typeof body.description === 'string'
    ? body.description.trim()
    : body.description;

  const path = withQuery(
    `/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`,
    { autoSubmit: autoSubmit ? true : undefined },
  );

  return apiRequest<SubmitSimulationJobResponse>(path, {
    method: 'POST',
    body: JSON.stringify({
      ...(!autoSubmit ? { title } : {}),
      ...(body.executionPreparationId !== undefined ? { executionPreparationId: body.executionPreparationId } : {}),
      ...(body.description !== undefined
        ? { description: normalizedDescription === '' ? null : normalizedDescription }
        : {}),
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

export async function getHistoricalJobInputPayload(
  jobId: string,
  requestOptions?: JobReadRequestOptions,
): Promise<HistoricalJobInputPayload> {
  const payload = await apiRequest<unknown>(
    `/api/v1/jobs/${encodePathSegment(jobId)}/input-payload`,
    { cache: 'no-store', ...requestOptions },
  );

  return parseHistoricalJobInputPayload(payload, jobId);
}

export async function getHistoricalJobInputFile(
  jobId: string,
  requestOptions?: JobReadRequestOptions,
): Promise<HistoricalJobInputFile> {
  const path = `/api/v1/jobs/${encodePathSegment(jobId)}/input`;
  const payload = await apiRequest<unknown>(path, { cache: 'no-store', ...requestOptions });
  // Never display a submission snapshot or another Job's file as solver input.
  if (
    !isRecord(payload)
    || payload.jobId !== jobId
    || typeof payload.title !== 'string'
    || !(payload.description === null || typeof payload.description === 'string')
    || typeof payload.filename !== 'string'
    || typeof payload.content !== 'string'
    || payload.contentEncoding !== 'utf-8'
    || payload.mediaType !== 'text/plain'
    || !isNonNegativeSafeInteger(payload.sizeBytes)
  ) {
    throw new ApiError(502, { error: {
      code: 'INVALID_HISTORICAL_INPUT_RESPONSE',
      message: 'The Job input file response does not match the requested Job or file contract.',
    } });
  }
  return payload as unknown as HistoricalJobInputFile;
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

/** Reads the latest Lab log lines when no completed section is addressable yet. */
export async function getJobLogRecentLines(
  jobId: string,
  lines?: number,
  requestOptions?: JobReadRequestOptions,
): Promise<JobLogRecentLinesResponse> {
  if (
    lines !== undefined
    && (!Number.isSafeInteger(lines) || lines < 1 || lines > 1_000)
  ) {
    throw new RangeError('job log lines must be a safe integer from 1 to 1000.');
  }

  const payload = await apiRequest<unknown>(
    withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/log`, { lines }),
    {
      cache: 'no-store',
      ...requestOptions,
    },
  );

  return parseJobLogRecentLinesResponse(payload);
}

/** Reads one stable Lab log section (`0` is the oldest; larger is newer). */
export async function getJobLogSection(
  jobId: string,
  section: number,
  requestOptions?: JobReadRequestOptions,
): Promise<JobLogSectionResponse> {
  if (!Number.isSafeInteger(section) || section < 0) {
    throw new RangeError('job log section must be a non-negative safe integer.');
  }

  const payload = await apiRequest<unknown>(
    withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/log`, { section }),
    {
      cache: 'no-store',
      ...requestOptions,
    },
  );

  return parseJobLogSectionResponse(payload, section);
}

/** Reads and validates one opaque-cursor update batch for a live Job log. */
export async function getJobLogUpdates(
  jobId: string,
  cursor: string,
  requestOptions?: JobReadRequestOptions,
): Promise<JobLogUpdateResponse> {
  if (!isNonEmptyString(cursor) || cursor.length > MAX_JOB_LOG_CURSOR_LENGTH) {
    throw new RangeError(
      `job log cursor must contain from 1 to ${MAX_JOB_LOG_CURSOR_LENGTH} characters.`,
    );
  }

  const payload = await apiRequest<unknown>(
    withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/log`, { cursor }),
    {
      cache: 'no-store',
      ...requestOptions,
    },
  );

  return parseJobLogUpdateResponse(payload);
}

/** Reads the current number of addressable Lab log sections. */
export async function getJobLogSectionCount(
  jobId: string,
  requestOptions?: JobReadRequestOptions,
): Promise<JobLogSectionCountResponse> {
  const payload = await apiRequest<unknown>(
    `/api/v1/jobs/${encodePathSegment(jobId)}/log/sections`,
    {
      cache: 'no-store',
      ...requestOptions,
    },
  );

  return parseJobLogSectionCountResponse(payload);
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
