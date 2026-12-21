import { ApiError, apiRequest, type ApiRequestOptions } from '../apiClient';
import { encodePathSegment, withQuery } from './http';
import { requestAutomaticInputPreview } from './simulationInputPreviewRequests';
import {
  listSimulationJobs as listSimulationJobsApi,
  submitSimulationJob as submitSimulationJobApi,
  type SubmitSimulationJobBody,
  type SubmitSimulationJobOptions,
  type SubmitSimulationJobResponse,
  type SyncOption,
} from './jobs';
import {
  listSimulationResults as listSimulationResultsApi,
} from './results';
import type {
  JobSummary,
  ResultSummary,
  SimulationCompositionDto,
  SimulationParametersDto,
  SimulationStatus,
  SimulationWarning,
} from './sharedTypes';

export type {
  SimulationParametersDto,
  SimulationStatus,
  SimulationWarning,
} from './sharedTypes';

export interface SimulationSummary {
  simulationId: string;
  title: string;
  status: SimulationStatus;
  createdAt: string;
  updatedAt: string;
  lastExecutedAt: string | null;
}

export interface SimulationDetail {
  simulationId: string;
  title: string;
  status: SimulationStatus;
  chatSessionId: string | null;
  simulationType: string | null;
  alloySystem: string | null;
  composition: SimulationCompositionDto | null;
  parameters: SimulationParametersDto;
  isExecutable: boolean;
  missingFields: string[];
  warnings?: SimulationWarning[];
  createdAt: string;
  updatedAt: string;
  /** Absent/null on older API versions; preparation is independent of value review. */
  executionPreparation?: SimulationExecutionPreparation | null;
}

export interface SimulationExecutionPreparation {
  snapshotFingerprint: string | null;
  state: 'not_required' | 'unprepared' | 'prepared' | 'stale';
  requiredReviewInputNames: string[];
  preparationId: string | null;
  tdbFile: string | null;
  mpiNodes: string[];
}

export interface PrepareSimulationExecutionBody {
  expectedSnapshotFingerprint: string;
  reviewedInputNames: string[];
  tdbFile: string | null;
  mpiNodes: string[];
}

export interface ListSimulationsParams {
  status?: SimulationStatus;
  page?: number;
  size?: number;
}

export interface ListSimulationsResponse {
  items: SimulationSummary[];
  page: number;
  size: number;
  total: number;
}

export interface CreateSimulationBody {
  title: string;
  chatSessionId?: string | null;
  sourceJobId?: string;
}

export const LAB_SIMULATION_PREVIEW_FILENAME = 'lab-simulation-request.json';
export const AA_PFM_INPUT_FILENAME = 'AA_PFM_input.TXT';

export type ManualSimulationAlloyType = 'aluminum' | 'ndfeb';

export const SIMULATION_PARAMETER_GENERATION_STATUSES = [
  'REVIEW_REQUIRED',
  'AI_GENERATED',
  'UNCHANGED',
  'USER_CREATED',
] as const;

export type SimulationParameterGenerationStatus =
  (typeof SIMULATION_PARAMETER_GENERATION_STATUSES)[number];

/** Compatibility alias for consumers of the earlier public type name. */
export type ParameterGenerationStatus = SimulationParameterGenerationStatus;

export interface ManualSimulationParameterValue {
  /** Uppercase canonical identity returned by the current Lab dictionary. */
  inputName: string;
  /** Exact runtime spelling returned by the current Lab dictionary. */
  actualInputName: string;
  /** Nullable display metadata. Never use this field as an identity. */
  parameterLabel: string | null;
  value: string | null;
}

export interface ConvertedSimulationParameterValue {
  /** Uppercase canonical identity returned by the input conversion endpoint. */
  inputName: string;
  /** Exact runtime spelling returned by the current Lab dictionary. */
  actualInputName: string;
  /** Nullable display metadata. Never use this field as an identity. */
  parameterLabel: string | null;
  value: string | null;
}

export interface SimulationParameterDictionaryEntry {
  inputName: string;
  actualInputName: string;
  parameterLabel: string | null;
  readerContract: Record<string, unknown>;
  observations: Array<Record<string, unknown>>;
}

export interface SimulationParameterDictionary {
  dictionaryVersion: string;
  sourceFile: string;
  schemaVersion: string;
  generatedBy: {
    name: string;
    version: string;
  };
  runtimeContract: Record<string, unknown>;
  sources: Array<Record<string, unknown>>;
  parameters: SimulationParameterDictionaryEntry[];
  arrayGroups: Array<Record<string, unknown>>;
  unresolvedLabels: string[];
  summary: {
    parameter_count: number;
  };
  requestPayload: {
    parameterDictionaryVersion: string;
    parameters: ManualSimulationParameterValue[];
  };
}

export interface SimulationInputTemplateSummary {
  inputTemplate: string;
  alloyType: ManualSimulationAlloyType;
}

export interface SimulationInputTemplateList {
  templateCount: number;
  templates: SimulationInputTemplateSummary[];
}

/**
 * Current-dictionary parameter payload converted from a complete
 * AA_PFM_input.TXT document by the PFM API server.
 */
export interface SimulationInputPayloadConversion {
  dictionaryVersion: string;
  parameterCount: number;
  requestPayload: {
    parameterDictionaryVersion: string;
    parameters: ConvertedSimulationParameterValue[];
  };
  unmappedInputNames: string[];
}

export interface SimulationInputPreviewBody {
  thermalProfile?: import('@/lib/thermalProfile').ThermalProfile | null;
  /** The server resolves ownership and stored runtime provenance for this snapshot. */
  simulationId?: string | null;
  simulationName: string;
  alloyType: ManualSimulationAlloyType;
  inputTemplate: string;
  inputTemplateVersion: string | null;
  tdbFile: string | null;
  parameterDictionaryVersion: string;
  parameters: ManualSimulationParameterValue[];
  mpiNodes: string[];
}

export interface SimulationInputPreviewResponse {
  preview: string;
}

export interface ThermodynamicDatabaseListResponse {
  databaseCount: number;
  tdbFiles: string[];
}

export interface ThermodynamicDatabasePhaseCapability {
  phase: string;
  elementCount: number;
  elements: string[];
}

export interface ThermodynamicDatabaseCapabilitiesResponse {
  tdbFile: string;
  elementCount: number;
  elements: string[];
  phaseCount: number;
  phases: string[];
  phaseCapabilities: ThermodynamicDatabasePhaseCapability[];
}

export interface ThermodynamicDatabasePreviewResponse {
  tdbFile: string;
  content: string;
  contentEncoding: string;
  mediaType: string;
  sizeBytes: number;
}

export interface SimulationInputTemplateDetail {
  inputTemplate: string;
  alloyType: ManualSimulationAlloyType;
  dictionaryVersion: string;
  inputTemplateVersion: string;
  /** Template-provided default TDB. User overrides are sent only at job creation. */
  tdbFile: string;
  parameterCount: number;
  requestPayload: {
    simulationName: null;
    alloyType: ManualSimulationAlloyType;
    inputTemplate: string;
    // 명세 불변식: requestPayload.inputTemplateVersion 은 최상위 inputTemplateVersion 과
    // 항상 같은 값(SHA-256 문자열)이며 null 이 될 수 없다.
    inputTemplateVersion: string;
    tdbFile: string;
    parameterDictionaryVersion: string;
    parameters: ManualSimulationParameterValue[];
    mpiNodes: string[];
  };
  unmappedInputNames: string[];
}

export interface ReplaceManualSimulationParametersBody {
  expectedSnapshotFingerprint?: string;
  thermalProfile?: import('@/lib/thermalProfile').ThermalProfile | null;
  alloyType: ManualSimulationAlloyType;
  inputTemplate: string;
  inputTemplateVersion?: string | null;
  parameterDictionaryVersion: string;
  parameters: ManualSimulationParameterValue[];
}

/**
 * Canonical Lab parameter snapshot accepted by job submission regardless of
 * whether it was persisted by manual PUT or a validated LLM response.
 */
export interface CanonicalSimulationParametersSnapshot {
  thermalProfile?: import('@/lib/thermalProfile').ThermalProfile | null;
  contract: 'lab_parameter_dictionary_v2';
  alloyType: ManualSimulationAlloyType;
  inputTemplate: string;
  inputTemplateVersion: string | null;
  parameterDictionaryVersion: string;
  parameters: ManualSimulationParameterValue[];
}

/** @deprecated Use CanonicalSimulationParametersSnapshot. */
export type ManualSimulationParametersSnapshot = CanonicalSimulationParametersSnapshot;

type SimulationDetailResponseDto = Omit<SimulationDetail, 'parameters'> & {
  parameters?: unknown;
  [key: string]: unknown;
};

export interface InputPreview {
  simulationId: string;
  filename: string;
  content: string;
  summary: string;
  generatedAt: string;
}

export type {
  JobSummary,
  ResultSummary,
  SubmitSimulationJobBody,
  SubmitSimulationJobOptions,
  SubmitSimulationJobResponse,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;
const CANONICAL_INPUT_NAME_PATTERN = /^[A-Z_][A-Z0-9_]*$/;
const ACTUAL_INPUT_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const INPUT_PAYLOAD_CONVERSION_FIELDS = [
  'dictionaryVersion',
  'parameterCount',
  'requestPayload',
  'unmappedInputNames',
] as const;
const INPUT_PAYLOAD_REQUEST_FIELDS = [
  'parameterDictionaryVersion',
  'parameters',
] as const;
const CONVERTED_PARAMETER_FIELDS = [
  'inputName',
  'actualInputName',
  'parameterLabel',
  'value',
] as const;

function hasExactFields(
  value: Record<string, unknown>,
  expectedFields: readonly string[],
): boolean {
  const actualFields = Object.keys(value);
  return actualFields.length === expectedFields.length
    && expectedFields.every(field => Object.prototype.hasOwnProperty.call(value, field));
}

/**
 * Validates the strict public conversion DTO before it enters editable state.
 * Runtime spelling is authoritative upstream data and must never be rebuilt
 * from the canonical identity or display label.
 */
function parseSimulationInputPayloadConversion(
  response: unknown,
): SimulationInputPayloadConversion {
  if (!isRecord(response) || !hasExactFields(response, INPUT_PAYLOAD_CONVERSION_FIELDS)) {
    throw new Error('simulation input payload conversion response has an invalid root shape.');
  }

  const {
    dictionaryVersion,
    parameterCount,
    requestPayload,
    unmappedInputNames,
  } = response;
  if (
    typeof dictionaryVersion !== 'string'
    || !SHA256_HEX_PATTERN.test(dictionaryVersion)
    || typeof parameterCount !== 'number'
    || !Number.isSafeInteger(parameterCount)
    || parameterCount <= 0
    || !isRecord(requestPayload)
    || !hasExactFields(requestPayload, INPUT_PAYLOAD_REQUEST_FIELDS)
    || requestPayload.parameterDictionaryVersion !== dictionaryVersion
    || !Array.isArray(requestPayload.parameters)
    || requestPayload.parameters.length !== parameterCount
    || !Array.isArray(unmappedInputNames)
    || unmappedInputNames.some(inputName => typeof inputName !== 'string')
  ) {
    throw new Error('simulation input payload conversion response violates its documented contract.');
  }

  const seenInputNames = new Set<string>();
  const parameters = requestPayload.parameters.map((parameter, index) => {
    if (!isRecord(parameter) || !hasExactFields(parameter, CONVERTED_PARAMETER_FIELDS)) {
      throw new Error(`converted parameter at index ${index} has an invalid shape.`);
    }

    const {
      inputName,
      actualInputName,
      parameterLabel,
      value,
    } = parameter;
    if (
      typeof inputName !== 'string'
      || !CANONICAL_INPUT_NAME_PATTERN.test(inputName)
      || seenInputNames.has(inputName)
      || typeof actualInputName !== 'string'
      || !ACTUAL_INPUT_NAME_PATTERN.test(actualInputName)
      || actualInputName.toUpperCase() !== inputName
      || (parameterLabel !== null && typeof parameterLabel !== 'string')
      || (value !== null && typeof value !== 'string')
    ) {
      throw new Error(`converted parameter at index ${index} violates its documented contract.`);
    }

    seenInputNames.add(inputName);
    return {
      inputName,
      actualInputName,
      parameterLabel: parameterLabel as string | null,
      value: value as string | null,
    };
  });

  return {
    dictionaryVersion,
    parameterCount,
    requestPayload: {
      parameterDictionaryVersion: dictionaryVersion,
      parameters,
    },
    unmappedInputNames: [...unmappedInputNames] as string[],
  };
}

function normalizeSimulationDetail(
  response: SimulationDetailResponseDto,
): SimulationDetail {
  const preparation = response.executionPreparation;
  if (preparation != null && (
    !isRecord(preparation)
    || !['not_required', 'unprepared', 'prepared', 'stale'].includes(preparation.state)
    || (preparation.snapshotFingerprint !== null && !SHA256_HEX_PATTERN.test(preparation.snapshotFingerprint))
    || !Array.isArray(preparation.requiredReviewInputNames)
    || preparation.requiredReviewInputNames.some(name => typeof name !== 'string' || !name)
    || new Set(preparation.requiredReviewInputNames).size !== preparation.requiredReviewInputNames.length
    || (preparation.preparationId !== null && typeof preparation.preparationId !== 'string')
    || (preparation.tdbFile !== null && typeof preparation.tdbFile !== 'string')
    || !Array.isArray(preparation.mpiNodes)
    || preparation.mpiNodes.some(node => typeof node !== 'string' || !node)
    || (preparation.state === 'prepared' && (!preparation.preparationId || !preparation.snapshotFingerprint || !preparation.tdbFile))
  )) throw new Error('Invalid simulation execution preparation response.');
  return {
    ...response,
    parameters: isRecord(response.parameters) ? response.parameters : {},
  };
}

/** Validate a simulation returned by another explicit mutation using the same preparation contract. */
export function parseSimulationDetail(value: unknown): SimulationDetail {
  if (!isRecord(value) || typeof value.simulationId !== 'string' || !value.simulationId
    || typeof value.title !== 'string' || !(value.chatSessionId === null || typeof value.chatSessionId === 'string')
    || !['draft', 'ready', 'queued', 'running', 'completed', 'failed'].includes(String(value.status))
    || !isRecord(value.parameters) || typeof value.isExecutable !== 'boolean'
    || !Array.isArray(value.missingFields) || value.missingFields.some(field => typeof field !== 'string')
    || typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') throw new Error('Invalid simulation response.');
  return normalizeSimulationDetail(value as unknown as SimulationDetailResponseDto);
}

export function listSimulations(
  params: ListSimulationsParams = {},
  options: Partial<Pick<ApiRequestOptions, 'signal'>> = {},
): Promise<ListSimulationsResponse> {
  return apiRequest<ListSimulationsResponse>(
    withQuery('/api/v1/simulations', params),
    options,
  );
}

export async function createSimulation(body: CreateSimulationBody): Promise<SimulationDetail> {
  const response = await apiRequest<SimulationDetailResponseDto>('/api/v1/simulations', {
    method: 'POST',
    body: JSON.stringify({
      title: body.title,
      ...(body.chatSessionId != null ? { chatSessionId: body.chatSessionId } : {}),
      ...(body.sourceJobId !== undefined ? { sourceJobId: body.sourceJobId } : {}),
    }),
  });

  return normalizeSimulationDetail(response);
}

export async function getSimulation(simulationId: string, options: Pick<ApiRequestOptions, 'signal'> = {}): Promise<SimulationDetail> {
  const response = await apiRequest<SimulationDetailResponseDto>(
    `/api/v1/simulations/${encodePathSegment(simulationId)}`,
    options,
  );

  return normalizeSimulationDetail(response);
}

/** Explicit technical preparation and displayed value approval; never submits a Job. */
export async function prepareSimulationExecution(
  simulationId: string,
  body: PrepareSimulationExecutionBody,
  options: Pick<ApiRequestOptions, 'signal'> = {},
): Promise<SimulationDetail> {
  if (!SHA256_HEX_PATTERN.test(body.expectedSnapshotFingerprint)) {
    throw new Error('A current saved snapshot is required for execution preparation.');
  }
  return normalizeSimulationDetail(await apiRequest<SimulationDetailResponseDto>(
    `/api/v1/simulations/${encodePathSegment(simulationId)}/execution-preparations`,
    { ...options, method: 'POST', body: JSON.stringify(body) },
  ));
}

export function getSimulationParameterDictionary(simulationId?: string | null): Promise<SimulationParameterDictionary> {
  const query = simulationId ? `?${new URLSearchParams({ simulationId })}` : '';
  return apiRequest<SimulationParameterDictionary>(`/api/v1/simulation-parameter-dictionary${query}`, { cache: 'no-store' });
}

export function listSimulationInputTemplates(): Promise<SimulationInputTemplateList> {
  return apiRequest<SimulationInputTemplateList>('/api/v1/simulation-input-templates', { cache: 'no-store' });
}

/**
 * Converts an AA_PFM_input.TXT document into the current public parameter
 * dictionary without inferring a template, alloy family, TDB, or MPI option.
 */
export async function convertSimulationInputPayload(
  content: string,
  simulationId?: string | null,
): Promise<SimulationInputPayloadConversion> {
  const response = await apiRequest<unknown>('/api/v1/simulation-input-payloads', {
    method: 'POST',
    body: JSON.stringify({ content, ...(simulationId ? { simulationId } : {}) }),
  });

  return parseSimulationInputPayloadConversion(response);
}

/**
 * Renders the exact UTF-8 AA_PFM_input.TXT that the Lab request would
 * materialize without creating a Job, staging directory, or input file.
 */
function rejectsPreviewSimulationId(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 422 || error.code !== 'VALIDATION_ERROR') return false;
  const validationErrors = error.details?.validationErrors;
  return Array.isArray(validationErrors) && validationErrors.length === 1
    && validationErrors[0]?.sourceField === 'body.simulationId'
    && validationErrors[0]?.reason === 'extra_forbidden';
}

let previewSimulationIdUnsupportedUntil = 0;

export async function previewSimulationInput(
  body: SimulationInputPreviewBody,
  options?: { refreshRevision: number },
): Promise<SimulationInputPreviewResponse> {
  if (options) {
    return requestAutomaticInputPreview(body, options.refreshRevision, () => sendSimulationInputPreview(body));
  }
  return sendSimulationInputPreview(body);
}

/** Send one preview, retaining the exact optional-field fallback for older APIs. */
async function sendSimulationInputPreview(
  body: SimulationInputPreviewBody,
): Promise<SimulationInputPreviewResponse> {
  const requestBody = {
    simulationName: body.simulationName,
    alloyType: body.alloyType,
    inputTemplate: body.inputTemplate,
    inputTemplateVersion: body.inputTemplateVersion,
    ...(body.thermalProfile ? { thermalProfile: body.thermalProfile } : {}),
    tdbFile: body.tdbFile,
    parameterDictionaryVersion: body.parameterDictionaryVersion,
    parameters: body.parameters.map(parameter => ({
      inputName: parameter.inputName,
      actualInputName: parameter.actualInputName,
      parameterLabel: parameter.parameterLabel,
      value: parameter.value,
    })),
    mpiNodes: body.mpiNodes,
  };
  const send = (simulationId?: string) => apiRequest<SimulationInputPreviewResponse>(
    '/api/v1/simulation-input-previews', {
      method: 'POST',
      body: JSON.stringify(simulationId ? { simulationId, ...requestBody } : requestBody),
    },
  );

  if (body.simulationId && Date.now() < previewSimulationIdUnsupportedUntil) return send();
  try {
    return await send(body.simulationId);
  } catch (error) {
    // Older API revisions forbid this optional field. Retry only that exact
    // schema error; briefly remember it to avoid repeating 422 on each refresh.
    if (!body.simulationId || !rejectsPreviewSimulationId(error)) throw error;
    previewSimulationIdUnsupportedUntil = Date.now() + 60_000;
    return send();
  }
}

export function getThermodynamicDatabases(): Promise<ThermodynamicDatabaseListResponse> {
  return apiRequest<ThermodynamicDatabaseListResponse>('/api/v1/thermodynamic-databases');
}

export function getThermodynamicDatabaseCapabilities(
  tdbFile: string,
): Promise<ThermodynamicDatabaseCapabilitiesResponse> {
  return apiRequest<ThermodynamicDatabaseCapabilitiesResponse>(
    `/api/v1/thermodynamic-databases/${encodePathSegment(tdbFile)}/capabilities`,
  );
}

export function getThermodynamicDatabasePreview(
  tdbFile: string,
): Promise<ThermodynamicDatabasePreviewResponse> {
  return apiRequest<ThermodynamicDatabasePreviewResponse>(
    `/api/v1/thermodynamic-databases/${encodePathSegment(tdbFile)}/preview`,
  );
}

export function getSimulationInputTemplate(
  inputTemplate: string,
  simulationId?: string | null,
): Promise<SimulationInputTemplateDetail> {
  const query = simulationId ? `?simulationId=${encodeURIComponent(simulationId)}` : '';
  return apiRequest<SimulationInputTemplateDetail>(
    `/api/v1/simulation-input-templates/${encodePathSegment(inputTemplate)}${query}`,
    { cache: 'no-store' },
  );
}

export async function replaceManualSimulationParameters(
  simulationId: string,
  body: ReplaceManualSimulationParametersBody,
): Promise<SimulationDetail> {
  const response = await apiRequest<SimulationDetailResponseDto>(
    `/api/v1/simulations/${encodePathSegment(simulationId)}/parameters`,
    {
      method: 'PUT',
      body: JSON.stringify({
        alloyType: body.alloyType,
        inputTemplate: body.inputTemplate,
        ...(body.expectedSnapshotFingerprint ? { expectedSnapshotFingerprint: body.expectedSnapshotFingerprint } : {}),
        ...(body.thermalProfile === undefined ? {} : { thermalProfile: body.thermalProfile }),
        ...(body.inputTemplateVersion !== undefined
          ? { inputTemplateVersion: body.inputTemplateVersion }
          : {}),
        parameterDictionaryVersion: body.parameterDictionaryVersion,
        parameters: body.parameters.map((parameter) => ({
          inputName: parameter.inputName,
          actualInputName: parameter.actualInputName,
          parameterLabel: parameter.parameterLabel,
          value: parameter.value,
        })),
      }),
    },
  );

  return normalizeSimulationDetail(response);
}

export interface ConfirmSimulationParameterReviewBody {
  inputNames: string[];
}

/** Confirms exact canonical identities atomically; individual review uses one item. */
export async function confirmSimulationParameterReview(
  simulationId: string,
  inputNames: string[],
): Promise<SimulationDetail> {
  const body: ConfirmSimulationParameterReviewBody = { inputNames: [...new Set(inputNames)] };
  const response = await apiRequest<SimulationDetailResponseDto>(
    `/api/v1/simulations/${encodePathSegment(simulationId)}/parameters/review-confirmation`,
    { method: 'PUT', body: JSON.stringify(body) },
  );

  return normalizeSimulationDetail(response);
}

export function submitSimulationJob(
  simulationId: string,
  body: SubmitSimulationJobBody,
  options: SubmitSimulationJobOptions = {},
): Promise<SubmitSimulationJobResponse> {
  return submitSimulationJobApi(simulationId, body, options);
}

export function listSimulationJobs(
  simulationId: string,
  params: SyncOption = {},
): Promise<{ items: JobSummary[] }> {
  return listSimulationJobsApi(simulationId, params);
}

export function listSimulationResults(
  simulationId: string,
): Promise<{ items: ResultSummary[] }> {
  return listSimulationResultsApi(simulationId);
}
