import { encodePathSegment } from './http';
import {
  createReconnectingWebSocket,
  WebSocketClientError,
  type WebSocketConnectionSnapshot,
  type WebSocketSubscription,
} from './websocket';
import { parseAppliedSimulationDraftReceipt, type ChatMessage } from './chatSessions';
import { parseChatImages } from './chatImages';
import { parseAnalysisEvidenceReceipt } from './analysisEvidence';
import { parseParameterEvidenceReceipt } from './parameterEvidence';
import { parseResearchEvidenceReceipt } from './researchEvidence';
import { parseResearchDraftReviewReceipt } from './researchDraftReview';
import type { NodeCountResponse, NodeCpuUsageResponse } from './nodeMonitoring';
import type { DohyenDerivedOutputState } from './resultDerivedOutputs';
import type {
  ResultDetail,
  ResultFieldFilesResponse,
  ResultFieldsResponse,
} from './results';
import { parseSimulationDetail as parseApiSimulationDetail, type SimulationDetail } from './simulations';
import {
  JOB_STATUSES,
  RESULT_FILE_TYPES,
  RESULT_STATUSES,
  SIMULATION_STATUSES,
  type JobDetail,
} from './sharedTypes';

export type ResourceEventType = 'snapshot' | 'updated' | 'heartbeat' | 'error';

export interface ResourceDataEvent<TData, TChannel extends string> {
  type: 'snapshot' | 'updated';
  channel: TChannel;
  resourceId: string;
  sequence: number;
  occurredAt: string;
  data: TData;
}

export interface ResourceHeartbeatEvent {
  type: 'heartbeat';
  channel: 'system';
  resourceId: string;
  sequence: number;
  occurredAt: string;
  data: null;
}

export interface ResourceErrorData {
  code: string;
  message: string;
  details: Record<string, unknown>;
}

export interface ResourceErrorEvent {
  type: 'error';
  channel: 'system';
  resourceId: string;
  sequence: number;
  occurredAt: string;
  data: ResourceErrorData;
}

export type ResourceEvent<TData, TChannel extends string> =
  | ResourceDataEvent<TData, TChannel>
  | ResourceHeartbeatEvent
  | ResourceErrorEvent;

export interface ResourceEventLifecycleOptions<TEvent> {
  onEvent: (event: TEvent) => void;
  onConnectionStateChange?: (snapshot: WebSocketConnectionSnapshot) => void;
  onError?: (error: WebSocketClientError) => void;
  maxReconnectAttempts?: number;
}

export type ChatEventMessage = Omit<ChatMessage, 'role'> & {
  role: 'user' | 'assistant';
};

export interface ChatMessagesEventData {
  items: ChatEventMessage[];
}

export type ChatSessionEvent = ResourceEvent<ChatMessagesEventData, 'messages'>;

export interface CatalogVersionSnapshotData {
  catalogVersion: string;
  checkedAt: string;
  previousVersion?: never;
}

export interface CatalogVersionUpdatedData {
  catalogVersion: string;
  checkedAt: string;
  previousVersion: string;
}

export type CatalogVersionEventData = CatalogVersionSnapshotData | CatalogVersionUpdatedData;
export type CatalogEvent = ResourceEvent<CatalogVersionEventData, 'catalogs'>;

export interface SimulationJobsEventData {
  simulation: SimulationDetail;
  jobs: JobDetail[];
  outputCounts: Record<string, number>;
  resultReadyJobIds: string[];
}

export type SimulationEvent = ResourceEvent<SimulationJobsEventData, 'jobs'>;

export interface ResultOutputsEventData {
  result: ResultDetail;
  fields: ResultFieldsResponse;
  filesByField: Record<string, ResultFieldFilesResponse>;
}

export interface ResultDerivedOutputsEventData {
  resultId: string;
  items: DohyenDerivedOutputState[];
}

export type ResultEvent =
  | ResourceDataEvent<ResultOutputsEventData, 'outputs'>
  | ResourceDataEvent<ResultDerivedOutputsEventData, 'derived_outputs'>
  | ResourceHeartbeatEvent
  | ResourceErrorEvent;

export interface NodeMonitorEventData {
  count: NodeCountResponse;
  cpuUsage: NodeCpuUsageResponse;
}

export type NodeMonitorEvent = ResourceEvent<NodeMonitorEventData, 'nodes'>;

export interface ChatSessionEventSubscriptionOptions
  extends ResourceEventLifecycleOptions<ChatSessionEvent> {
  pollIntervalSeconds?: number;
}

export interface SimulationEventSubscriptionOptions
  extends ResourceEventLifecycleOptions<SimulationEvent> {
  pollIntervalSeconds?: number;
}

export type ResultEventChannel = 'outputs' | 'derived_outputs';

export interface ResultEventSubscriptionOptions
  extends ResourceEventLifecycleOptions<ResultEvent> {
  channels?: ResultEventChannel[];
  fields?: string[];
  outputTimesteps?: number[];
  /** Accepted for compatibility by the API, but it does not schedule REST polling. */
  pollIntervalSeconds?: number;
}

const CHAT_MESSAGE_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'completed',
  'failed',
]);
const CHAT_MESSAGE_ROLES: ReadonlySet<string> = new Set(['user', 'assistant']);
const RESULT_EVENT_CHANNELS: ReadonlySet<ResultEventChannel> = new Set([
  'outputs',
  'derived_outputs',
]);
const DOHYEN_STATUSES: ReadonlySet<string> = new Set([
  'queued',
  'running',
  'completed',
  'failed',
]);

function contractError(message: string): WebSocketClientError {
  return new WebSocketClientError(
    'WEBSOCKET_MESSAGE_CONTRACT_ERROR',
    message,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireRecord(value: unknown, field: string): Record<string, unknown> {
  if (!isRecord(value)) throw contractError(`${field} must be an object.`);
  return value;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw contractError(`${field} must be a non-empty string.`);
  }

  return value;
}

function requireNullableString(value: unknown, field: string): string | null {
  if (value === null) return null;
  return requireString(value, field);
}

function requireTimestamp(value: unknown, field: string): string {
  const timestamp = requireString(value, field);
  if (!Number.isFinite(Date.parse(timestamp))) {
    throw contractError(`${field} must be a valid timestamp.`);
  }

  return timestamp;
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw contractError(`${field} must be a boolean.`);
  return value;
}

function requireFiniteNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw contractError(`${field} must be a finite number.`);
  }

  return value;
}

function requireNonNegativeInteger(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw contractError(`${field} must be a non-negative integer.`);
  }

  return value as number;
}

function requirePositiveInteger(value: unknown, field: string): number {
  const integer = requireNonNegativeInteger(value, field);
  if (integer === 0) throw contractError(`${field} must be positive.`);
  return integer;
}

function requireNullableFiniteNumber(value: unknown, field: string): number | null {
  if (value === null) return null;
  return requireFiniteNumber(value, field);
}

function requireNullableNonNegativeInteger(value: unknown, field: string): number | null {
  if (value === null) return null;
  return requireNonNegativeInteger(value, field);
}

function requireStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) throw contractError(`${field} must be an array.`);

  return value.map((item, index) => requireString(item, `${field}[${index}]`));
}

function requireUniqueStrings(value: unknown, field: string): string[] {
  const values = requireStringArray(value, field);
  if (new Set(values).size !== values.length) {
    throw contractError(`${field} must not contain duplicates.`);
  }

  return values;
}

function requireEnum<TValue extends string>(
  value: unknown,
  allowedValues: readonly TValue[] | ReadonlySet<string>,
  field: string,
): TValue {
  const text = requireString(value, field);
  const allowed = allowedValues instanceof Set
    ? allowedValues
    : new Set<string>(allowedValues);

  if (!allowed.has(text)) throw contractError(`${field} has an unsupported value.`);
  return text as TValue;
}

function requireResourceId(resourceId: string, field: string): string {
  if (!resourceId.trim()) {
    throw new WebSocketClientError(
      'INVALID_WEBSOCKET_SUBSCRIPTION',
      `${field} is required.`,
    );
  }

  return resourceId;
}

function validatePollInterval(
  value: number | undefined,
  minimum: number,
  field = 'pollIntervalSeconds',
): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isFinite(value) || value < minimum || value > 60) {
    throw new WebSocketClientError(
      'INVALID_WEBSOCKET_SUBSCRIPTION',
      `${field} is outside the supported range.`,
    );
  }

  return value;
}

function parseResourceErrorData(value: unknown): ResourceErrorData {
  const data = requireRecord(value, 'data');

  return {
    code: requireString(data.code, 'data.code'),
    message: requireString(data.message, 'data.message'),
    details: requireRecord(data.details, 'data.details'),
  };
}

function parseResourceEvent<TData, TChannel extends string>(
  payload: Record<string, unknown>,
  expectedResourceId: string,
  allowedChannels: ReadonlySet<TChannel>,
  parseData: (value: unknown, channel: TChannel, eventType: 'snapshot' | 'updated') => TData,
): ResourceEvent<TData, TChannel> {
  const eventType = requireEnum<ResourceEventType>(
    payload.type,
    ['snapshot', 'updated', 'heartbeat', 'error'],
    'type',
  );
  const resourceId = requireString(payload.resourceId, 'resourceId');
  if (resourceId !== expectedResourceId) {
    throw contractError('resourceId does not match the subscription resource.');
  }

  const sequence = requireNonNegativeInteger(payload.sequence, 'sequence');
  if (eventType !== 'error' && sequence < 1) {
    throw contractError('sequence must start at one.');
  }

  const occurredAt = requireTimestamp(payload.occurredAt, 'occurredAt');

  if (eventType === 'heartbeat') {
    if (payload.channel !== 'system' || payload.data !== null) {
      throw contractError('Heartbeat events must use the system channel and null data.');
    }

    return {
      type: 'heartbeat',
      channel: 'system',
      resourceId,
      sequence,
      occurredAt,
      data: null,
    };
  }

  if (eventType === 'error') {
    if (payload.channel !== 'system') {
      throw contractError('Error events must use the system channel.');
    }

    return {
      type: 'error',
      channel: 'system',
      resourceId,
      sequence,
      occurredAt,
      data: parseResourceErrorData(payload.data),
    };
  }

  const channel = requireString(payload.channel, 'channel') as TChannel;
  if (!allowedChannels.has(channel)) {
    throw contractError('channel does not match the subscription contract.');
  }

  return {
    type: eventType,
    channel,
    resourceId,
    sequence,
    occurredAt,
    data: parseData(payload.data, channel, eventType),
  };
}

function parseChatMessagesData(value: unknown): ChatMessagesEventData {
  const data = requireRecord(value, 'data');
  if (!Array.isArray(data.items)) throw contractError('data.items must be an array.');

  const items = data.items.map((item, index): ChatEventMessage => {
    const message = requireRecord(item, `data.items[${index}]`);

    return {
      messageId: requireString(message.messageId, `data.items[${index}].messageId`),
      role: requireEnum(
        message.role,
        CHAT_MESSAGE_ROLES,
        `data.items[${index}].role`,
      ),
      content: typeof message.content === 'string'
        ? message.content
        : (() => { throw contractError(`data.items[${index}].content must be a string.`); })(),
      status: requireEnum(
        message.status,
        CHAT_MESSAGE_STATUSES,
        `data.items[${index}].status`,
      ),
      createdAt: requireTimestamp(message.createdAt, `data.items[${index}].createdAt`),
      images: parseChatImages(message.images, `data.items[${index}].images`),
      ...(message.role === 'assistant' && message.status === 'completed' && parseAnalysisEvidenceReceipt(message.analysisEvidence)
        ? { analysisEvidence: parseAnalysisEvidenceReceipt(message.analysisEvidence) } : {}),
      ...(message.role === 'assistant' && message.status === 'completed' && parseParameterEvidenceReceipt(message.parameterEvidence)
        ? { parameterEvidence: parseParameterEvidenceReceipt(message.parameterEvidence) } : {}),
      ...(message.role === 'assistant' && message.status === 'completed' && parseResearchEvidenceReceipt(message.researchEvidence)
        ? { researchEvidence: parseResearchEvidenceReceipt(message.researchEvidence) } : {}),
      ...(message.role === 'assistant' && message.status === 'completed' && parseResearchDraftReviewReceipt(message.researchDraftReview)
        ? { researchDraftReview: parseResearchDraftReviewReceipt(message.researchDraftReview) } : {}),
      ...(message.simulationDraft === undefined ? {} : { simulationDraft: message.role === 'assistant' && message.status === 'completed'
        ? parseAppliedSimulationDraftReceipt(message.simulationDraft) : null }),
    };
  });

  const messageIds = items.map(item => item.messageId);
  if (new Set(messageIds).size !== messageIds.length) {
    throw contractError('data.items contains duplicate messageId values.');
  }

  return { items };
}

function parseCatalogData(
  value: unknown,
  eventType: 'snapshot' | 'updated',
): CatalogVersionEventData {
  const data = requireRecord(value, 'data');
  const catalogVersion = requireString(data.catalogVersion, 'data.catalogVersion');
  const checkedAt = requireTimestamp(data.checkedAt, 'data.checkedAt');

  if (eventType === 'updated') {
    const previousVersion = requireString(data.previousVersion, 'data.previousVersion');
    if (previousVersion === catalogVersion) {
      throw contractError('Catalog updated event must change the opaque version.');
    }

    return { catalogVersion, checkedAt, previousVersion };
  }

  if (data.previousVersion !== undefined) {
    throw contractError('Catalog snapshot must not contain previousVersion.');
  }

  return { catalogVersion, checkedAt };
}

function parseSimulationDetail(value: unknown, expectedSimulationId: string): SimulationDetail {
  const simulation = requireRecord(value, 'data.simulation');
  const simulationId = requireString(simulation.simulationId, 'data.simulation.simulationId');
  if (simulationId !== expectedSimulationId) {
    throw contractError('Simulation event contains a different simulationId.');
  }

  const title = requireString(simulation.title, 'data.simulation.title');
  const status = requireEnum(simulation.status, SIMULATION_STATUSES, 'data.simulation.status');
  const chatSessionId = requireNullableString(
    simulation.chatSessionId,
    'data.simulation.chatSessionId',
  );
  const simulationType = requireNullableString(
    simulation.simulationType,
    'data.simulation.simulationType',
  );
  const alloySystem = requireNullableString(
    simulation.alloySystem,
    'data.simulation.alloySystem',
  );
  const composition = simulation.composition === null
    ? null
    : { ...requireRecord(simulation.composition, 'data.simulation.composition') };
  const parameters = { ...requireRecord(simulation.parameters, 'data.simulation.parameters') };
  const isExecutable = requireBoolean(simulation.isExecutable, 'data.simulation.isExecutable');
  const missingFields = requireStringArray(
    simulation.missingFields,
    'data.simulation.missingFields',
  );
  let warnings: Array<Record<string, unknown>> | undefined;
  if (simulation.warnings !== undefined) {
    if (!Array.isArray(simulation.warnings)) {
      throw contractError('data.simulation.warnings must be an array.');
    }
    warnings = simulation.warnings.map((warning, index) => ({
      ...requireRecord(warning, `data.simulation.warnings[${index}]`),
    }));
  }
  const createdAt = requireTimestamp(simulation.createdAt, 'data.simulation.createdAt');
  const updatedAt = requireTimestamp(simulation.updatedAt, 'data.simulation.updatedAt');
  let executionPreparation: SimulationDetail['executionPreparation'];
  if (Object.prototype.hasOwnProperty.call(simulation, 'executionPreparation')) {
    try {
      executionPreparation = parseApiSimulationDetail(simulation).executionPreparation;
    } catch {
      throw contractError('data.simulation.executionPreparation is invalid.');
    }
  }

  return {
    simulationId,
    title,
    status,
    chatSessionId,
    simulationType,
    alloySystem,
    composition,
    parameters,
    isExecutable,
    missingFields,
    ...(warnings === undefined ? {} : { warnings }),
    ...(executionPreparation === undefined ? {} : { executionPreparation }),
    createdAt,
    updatedAt,
  };
}

function parseJobDetail(value: unknown, expectedSimulationId: string, index: number): JobDetail {
  const field = `data.jobs[${index}]`;
  const job = requireRecord(value, field);

  const jobId = requireString(job.jobId, `${field}.jobId`);
  const simulationId = requireString(job.simulationId, `${field}.simulationId`);
  if (simulationId !== expectedSimulationId) {
    throw contractError(`${field}.simulationId does not match the subscription.`);
  }
  const title = requireString(job.title, `${field}.title`);
  const description = requireNullableString(job.description, `${field}.description`);
  const resultId = requireNullableString(job.resultId, `${field}.resultId`);
  const labJobId = requireNullableString(job.labJobId, `${field}.labJobId`);
  const status = requireEnum(job.status, JOB_STATUSES, `${field}.status`);
  const progress = requireNullableFiniteNumber(job.progress, `${field}.progress`);
  if (progress !== null && (progress < 0 || progress > 100)) {
    throw contractError(`${field}.progress must be between zero and one hundred.`);
  }
  const currentStep = requireNullableString(job.currentStep, `${field}.currentStep`);
  const mpiNodes = requireStringArray(job.mpiNodes, `${field}.mpiNodes`);
  const mpiProcesses = requireNullableNonNegativeInteger(job.mpiProcesses, `${field}.mpiProcesses`);
  const parameterSnapshot = job.parameterSnapshot === null
    ? null
    : { ...requireRecord(job.parameterSnapshot, `${field}.parameterSnapshot`) };
  const finalParameterSnapshot = job.finalParameterSnapshot === null
    ? null
    : { ...requireRecord(job.finalParameterSnapshot, `${field}.finalParameterSnapshot`) };
  const inputFilePayload = job.inputFile === null
    ? null
    : requireRecord(job.inputFile, `${field}.inputFile`);
  const inputFile = inputFilePayload === null
    ? null
    : {
        filename: requireString(inputFilePayload.filename, `${field}.inputFile.filename`),
        path: requireNullableString(inputFilePayload.path, `${field}.inputFile.path`),
        content: inputFilePayload.content === null
          ? null
          : typeof inputFilePayload.content === 'string'
            ? inputFilePayload.content
            : (() => { throw contractError(`${field}.inputFile.content must be a string or null.`); })(),
        summary: inputFilePayload.summary === null
          ? null
          : typeof inputFilePayload.summary === 'string'
            ? inputFilePayload.summary
            : (() => { throw contractError(`${field}.inputFile.summary must be a string or null.`); })(),
      };
  const submittedAt = requireTimestamp(job.submittedAt, `${field}.submittedAt`);
  const startedAt = job.startedAt === null
    ? null
    : requireTimestamp(job.startedAt, `${field}.startedAt`);
  const finishedAt = job.finishedAt === null
    ? null
    : requireTimestamp(job.finishedAt, `${field}.finishedAt`);
  const errorMessage = requireNullableString(job.errorMessage, `${field}.errorMessage`);

  return {
    jobId,
    simulationId,
    title,
    description,
    resultId,
    labJobId,
    status,
    progress,
    currentStep,
    mpiNodes,
    mpiProcesses,
    parameterSnapshot,
    finalParameterSnapshot,
    inputFile,
    submittedAt,
    startedAt,
    finishedAt,
    errorMessage,
  };
}

function parseSimulationJobsData(
  value: unknown,
  expectedSimulationId: string,
): SimulationJobsEventData {
  const data = requireRecord(value, 'data');
  const simulation = parseSimulationDetail(data.simulation, expectedSimulationId);
  if (!Array.isArray(data.jobs)) throw contractError('data.jobs must be an array.');

  const jobs = data.jobs.map((job, index) => parseJobDetail(job, expectedSimulationId, index));
  const jobIds = jobs.map(job => job.jobId);
  const knownJobIds = new Set(jobIds);
  if (knownJobIds.size !== jobIds.length) {
    throw contractError('data.jobs contains duplicate jobId values.');
  }

  const outputCountsPayload = requireRecord(data.outputCounts, 'data.outputCounts');
  const outputCounts: Record<string, number> = {};
  Object.entries(outputCountsPayload).forEach(([jobId, count]) => {
    if (!knownJobIds.has(jobId)) {
      throw contractError('data.outputCounts contains an unknown jobId.');
    }
    outputCounts[jobId] = requireNonNegativeInteger(count, `data.outputCounts.${jobId}`);
  });

  const resultReadyJobIds = requireUniqueStrings(
    data.resultReadyJobIds,
    'data.resultReadyJobIds',
  );
  resultReadyJobIds.forEach(jobId => {
    const job = jobs.find(candidate => candidate.jobId === jobId);
    if (!job) throw contractError('data.resultReadyJobIds contains an unknown jobId.');
    if ((outputCounts[jobId] ?? 0) === 0 && job.resultId === null) {
      throw contractError('A result-ready Job must have output or a resultId.');
    }
  });

  return {
    simulation,
    jobs,
    outputCounts,
    resultReadyJobIds,
  };
}

function parseResultDetail(value: unknown, expectedResultId: string): ResultDetail {
  const result = requireRecord(value, 'data.result');
  const resultId = requireString(result.resultId, 'data.result.resultId');
  if (resultId !== expectedResultId) {
    throw contractError('Result event contains a different resultId.');
  }
  const simulationId = requireString(result.simulationId, 'data.result.simulationId');
  const jobId = requireString(result.jobId, 'data.result.jobId');
  const status = requireEnum(result.status, RESULT_STATUSES, 'data.result.status');
  const completedAt = result.completedAt === null
    ? null
    : requireTimestamp(result.completedAt, 'data.result.completedAt');
  if (!Array.isArray(result.files)) throw contractError('data.result.files must be an array.');
  const files = result.files.map((file, index) => {
    const item = requireRecord(file, `data.result.files[${index}]`);
    return {
      fileId: requireString(item.fileId, `data.result.files[${index}].fileId`),
      name: requireString(item.name, `data.result.files[${index}].name`),
      type: requireEnum(item.type, RESULT_FILE_TYPES, `data.result.files[${index}].type`),
    };
  });
  const rawSummary = requireRecord(result.summary, 'data.result.summary');
  const summary: ResultDetail['summary'] = { ...rawSummary };
  if (rawSummary.fields !== undefined) {
    summary.fields = requireUniqueStrings(rawSummary.fields, 'data.result.summary.fields');
  }
  if (rawSummary.jobStatus !== undefined) {
    summary.jobStatus = requireEnum(
      rawSummary.jobStatus,
      JOB_STATUSES,
      'data.result.summary.jobStatus',
    );
  }
  if (rawSummary.simulationStatus !== undefined) {
    summary.simulationStatus = requireEnum(
      rawSummary.simulationStatus,
      SIMULATION_STATUSES,
      'data.result.summary.simulationStatus',
    );
  }
  if (rawSummary.fieldSummaries !== undefined) {
    if (!Array.isArray(rawSummary.fieldSummaries)) {
      throw contractError('data.result.summary.fieldSummaries must be an array.');
    }
    summary.fieldSummaries = rawSummary.fieldSummaries.map((item, index) => (
      parseResultFieldSummary(item, `data.result.summary.fieldSummaries[${index}]`)
    ));
  }

  return {
    resultId,
    simulationId,
    jobId,
    status,
    completedAt,
    files,
    summary,
  };
}

function parseResultFieldSummary(value: unknown, field: string) {
  const summary = requireRecord(value, field);
  return {
    fieldName: requireString(summary.fieldName, `${field}.fieldName`),
    cachedFileCount: requireNonNegativeInteger(summary.cachedFileCount, `${field}.cachedFileCount`),
    firstTimestep: requireNullableNonNegativeInteger(summary.firstTimestep, `${field}.firstTimestep`),
    lastTimestep: requireNullableNonNegativeInteger(summary.lastTimestep, `${field}.lastTimestep`),
    totalSizeBytes: requireNullableNonNegativeInteger(summary.totalSizeBytes, `${field}.totalSizeBytes`),
    catalogStatus: requireString(summary.catalogStatus, `${field}.catalogStatus`),
  };
}

function parseResultFields(value: unknown, expectedResultId: string): ResultFieldsResponse {
  const fields = requireRecord(value, 'data.fields');
  if (requireString(fields.resultId, 'data.fields.resultId') !== expectedResultId) {
    throw contractError('Result fields contain a different resultId.');
  }

  const fieldNames = requireUniqueStrings(fields.fields, 'data.fields.fields');
  if (!Array.isArray(fields.items)) throw contractError('data.fields.items must be an array.');
  const items = fields.items.map((item, index) => {
    const summary = parseResultFieldSummary(item, `data.fields.items[${index}]`);
    const fieldName = summary.fieldName;
    if (!fieldNames.includes(fieldName)) {
      throw contractError('A field summary references an unknown fieldName.');
    }
    return summary;
  });
  const totalFiles = requireNullableNonNegativeInteger(fields.totalFiles, 'data.fields.totalFiles');
  const totalSizeBytes = requireNullableNonNegativeInteger(
    fields.totalSizeBytes,
    'data.fields.totalSizeBytes',
  );
  const catalogStatus = requireString(fields.catalogStatus, 'data.fields.catalogStatus');

  return {
    resultId: expectedResultId,
    fields: fieldNames,
    items,
    totalFiles,
    totalSizeBytes,
    catalogStatus,
  };
}

function parseResultFieldFiles(
  value: unknown,
  expectedResultId: string,
  expectedFieldName: string,
): ResultFieldFilesResponse {
  const files = requireRecord(value, `data.filesByField.${expectedFieldName}`);
  if (requireString(files.resultId, 'files.resultId') !== expectedResultId) {
    throw contractError('Result field files contain a different resultId.');
  }
  if (requireString(files.fieldName, 'files.fieldName') !== expectedFieldName) {
    throw contractError('Result field files contain a different fieldName.');
  }
  if (!Array.isArray(files.items)) throw contractError('files.items must be an array.');
  if (files.items.length > 100) throw contractError('files.items exceeds the first-page limit.');
  const items = files.items.map((file, index) => {
    const item = requireRecord(file, `files.items[${index}]`);
    const fileId = requireString(item.fileId, `files.items[${index}].fileId`);
    const name = requireString(item.name, `files.items[${index}].name`);
    if (item.type !== 'output') throw contractError('Result field file type must be output.');
    const fieldName = requireString(item.fieldName, `files.items[${index}].fieldName`);
    if (fieldName !== expectedFieldName) {
      throw contractError('Result field file contains a different fieldName.');
    }
    return {
      fileId,
      name,
      type: 'output' as const,
      fieldName,
      timestep: requireNullableNonNegativeInteger(item.timestep, `files.items[${index}].timestep`),
      sizeBytes: requireNullableNonNegativeInteger(item.sizeBytes, `files.items[${index}].sizeBytes`),
    };
  });
  const page = requirePositiveInteger(files.page, 'files.page');
  const size = requirePositiveInteger(files.size, 'files.size');
  const total = requireNonNegativeInteger(files.total, 'files.total');
  const hasNext = requireBoolean(files.hasNext, 'files.hasNext');
  const catalogStatus = requireString(files.catalogStatus, 'files.catalogStatus');

  return {
    resultId: expectedResultId,
    fieldName: expectedFieldName,
    items,
    page,
    size,
    total,
    hasNext,
    catalogStatus,
  };
}

function parseResultOutputsData(
  value: unknown,
  expectedResultId: string,
  selectedFields: readonly string[],
): ResultOutputsEventData {
  const data = requireRecord(value, 'data');
  const result = parseResultDetail(data.result, expectedResultId);
  const fields = parseResultFields(data.fields, expectedResultId);
  const filesByFieldPayload = requireRecord(data.filesByField, 'data.filesByField');
  const selectedFieldSet = new Set(selectedFields);
  const filesByField: Record<string, ResultFieldFilesResponse> = {};

  Object.entries(filesByFieldPayload).forEach(([fieldName, files]) => {
    if (!selectedFieldSet.has(fieldName)) {
      throw contractError('data.filesByField contains an unrequested field.');
    }
    filesByField[fieldName] = parseResultFieldFiles(files, expectedResultId, fieldName);
  });

  selectedFields.forEach(fieldName => {
    if (!filesByField[fieldName]) {
      throw contractError('data.filesByField is missing a requested field.');
    }
  });

  return { result, fields, filesByField };
}

function parseDohyenState(value: unknown, index: number): DohyenDerivedOutputState {
  const field = `data.items[${index}]`;
  const item = requireRecord(value, field);

  return {
    outputTimestep: requireNonNegativeInteger(item.outputTimestep, `${field}.outputTimestep`),
    physicalTime: requireNullableFiniteNumber(item.physicalTime, `${field}.physicalTime`),
    status: requireEnum(item.status, DOHYEN_STATUSES, `${field}.status`),
    createdAt: requireTimestamp(item.createdAt, `${field}.createdAt`),
    updatedAt: requireTimestamp(item.updatedAt, `${field}.updatedAt`),
    startedAt: item.startedAt === null
      ? null
      : requireTimestamp(item.startedAt, `${field}.startedAt`),
    completedAt: item.completedAt === null
      ? null
      : requireTimestamp(item.completedAt, `${field}.completedAt`),
    errorCode: item.errorCode === null
      ? null
      : requireString(item.errorCode, `${field}.errorCode`),
    errorMessage: item.errorMessage === null
      ? null
      : requireString(item.errorMessage, `${field}.errorMessage`),
  };
}

function parseResultDerivedOutputsData(
  value: unknown,
  expectedResultId: string,
  selectedTimesteps: readonly number[],
): ResultDerivedOutputsEventData {
  const data = requireRecord(value, 'data');
  if (requireString(data.resultId, 'data.resultId') !== expectedResultId) {
    throw contractError('Derived output event contains a different resultId.');
  }
  if (!Array.isArray(data.items)) throw contractError('data.items must be an array.');

  const items = data.items.map(parseDohyenState);
  const selectedOrder = new Map(selectedTimesteps.map((timestep, index) => [timestep, index]));
  let previousOrder = -1;
  items.forEach(item => {
    const order = selectedOrder.get(item.outputTimestep);
    if (order === undefined) {
      throw contractError('Derived output event contains an unrequested timestep.');
    }
    if (order <= previousOrder) {
      throw contractError('Derived output items do not preserve query order.');
    }
    previousOrder = order;
  });

  return { resultId: expectedResultId, items };
}

function parseNodeCount(value: unknown): NodeCountResponse {
  const count = requireRecord(value, 'data.count');

  return {
    totalNodes: requireNonNegativeInteger(count.totalNodes, 'data.count.totalNodes'),
    checkedAt: requireTimestamp(count.checkedAt, 'data.count.checkedAt'),
  };
}

function parseNodeCpuUsage(value: unknown): NodeCpuUsageResponse {
  const cpuUsage = requireRecord(value, 'data.cpuUsage');
  if (!Array.isArray(cpuUsage.nodes)) throw contractError('data.cpuUsage.nodes must be an array.');

  const nodes = cpuUsage.nodes.map((value, index) => {
    const field = `data.cpuUsage.nodes[${index}]`;
    const node = requireRecord(value, field);
    const cpuUsagePercent = requireNullableFiniteNumber(node.cpuUsagePercent, `${field}.cpuUsagePercent`);
    if (cpuUsagePercent !== null && (cpuUsagePercent < 0 || cpuUsagePercent > 100)) {
      throw contractError(`${field}.cpuUsagePercent must be between zero and one hundred.`);
    }

    return {
      node: requireString(node.node, `${field}.node`),
      totalCpus: requireNonNegativeInteger(node.totalCpus, `${field}.totalCpus`),
      reservedCpus: requireNonNegativeInteger(node.reservedCpus, `${field}.reservedCpus`),
      usableCpus: requireNonNegativeInteger(node.usableCpus, `${field}.usableCpus`),
      availableCpuSlots: requireNonNegativeInteger(node.availableCpuSlots, `${field}.availableCpuSlots`),
      loadAverage1m: requireFiniteNumber(node.loadAverage1m, `${field}.loadAverage1m`),
      loadAverage5m: requireFiniteNumber(node.loadAverage5m, `${field}.loadAverage5m`),
      loadAverage15m: requireFiniteNumber(node.loadAverage15m, `${field}.loadAverage15m`),
      cpuUsagePercent,
    };
  });

  const nodeNames = nodes.map(node => node.node);
  if (new Set(nodeNames).size !== nodeNames.length) {
    throw contractError('data.cpuUsage.nodes contains duplicate node names.');
  }

  return {
    totalNodes: requireNonNegativeInteger(cpuUsage.totalNodes, 'data.cpuUsage.totalNodes'),
    checkedAt: requireTimestamp(cpuUsage.checkedAt, 'data.cpuUsage.checkedAt'),
    reservedCpusPerNode: requireNonNegativeInteger(
      cpuUsage.reservedCpusPerNode,
      'data.cpuUsage.reservedCpusPerNode',
    ),
    nodes,
  };
}

function parseNodeMonitorData(value: unknown): NodeMonitorEventData {
  const data = requireRecord(value, 'data');
  const count = parseNodeCount(data.count);
  const cpuUsage = parseNodeCpuUsage(data.cpuUsage);

  if (
    count.totalNodes !== cpuUsage.totalNodes
    || cpuUsage.totalNodes !== cpuUsage.nodes.length
    || count.checkedAt !== cpuUsage.checkedAt
  ) {
    throw contractError('Node count and CPU snapshots are inconsistent.');
  }

  return { count, cpuUsage };
}

export function parseChatSessionEvent(
  payload: Record<string, unknown>,
  sessionId: string,
): ChatSessionEvent {
  return parseResourceEvent(
    payload,
    sessionId,
    new Set(['messages']),
    parseChatMessagesData,
  );
}

export function parseCatalogEvent(payload: Record<string, unknown>): CatalogEvent {
  const event = parseResourceEvent<CatalogVersionEventData, 'catalogs'>(
    payload,
    'catalogs',
    new Set(['catalogs']),
    (value, _channel, eventType) => parseCatalogData(value, eventType),
  );

  if (event.type === 'snapshot' || event.type === 'updated') {
    if (event.occurredAt !== event.data.checkedAt) {
      throw contractError('Catalog occurredAt and checkedAt must match.');
    }
  }

  return event;
}

export function parseSimulationEvent(
  payload: Record<string, unknown>,
  simulationId: string,
): SimulationEvent {
  return parseResourceEvent(
    payload,
    simulationId,
    new Set(['jobs']),
    value => parseSimulationJobsData(value, simulationId),
  );
}

export function parseResultEvent(
  payload: Record<string, unknown>,
  resultId: string,
  selectedFields: readonly string[],
  selectedTimesteps: readonly number[],
): ResultEvent {
  return parseResourceEvent<
    ResultOutputsEventData | ResultDerivedOutputsEventData,
    ResultEventChannel
  >(
    payload,
    resultId,
    RESULT_EVENT_CHANNELS,
    (value, channel) => channel === 'outputs'
      ? parseResultOutputsData(value, resultId, selectedFields)
      : parseResultDerivedOutputsData(value, resultId, selectedTimesteps),
  ) as ResultEvent;
}

export function parseNodeMonitorEvent(payload: Record<string, unknown>): NodeMonitorEvent {
  const event = parseResourceEvent<NodeMonitorEventData, 'nodes'>(
    payload,
    'nodes',
    new Set(['nodes']),
    parseNodeMonitorData,
  );

  if (event.type === 'snapshot' || event.type === 'updated') {
    if (event.occurredAt !== event.data.count.checkedAt) {
      throw contractError('Node occurredAt and checkedAt must match.');
    }
  }

  return event;
}

function subscribeToResourceEvents<TEvent extends ResourceEvent<unknown, string>>(
  config: {
    path: string;
    query?: Readonly<Record<string, string | number | boolean | null | undefined>>;
    expectedChannels: readonly string[];
    parseMessage: (payload: Record<string, unknown>) => TEvent;
    lifecycle: ResourceEventLifecycleOptions<TEvent>;
  },
): WebSocketSubscription {
  let lastSequence = 0;
  let snapshotChannels = new Set<string>();

  return createReconnectingWebSocket<TEvent>({
    path: config.path,
    query: config.query,
    maxReconnectAttempts: config.lifecycle.maxReconnectAttempts,
    parseMessage: payload => {
      const event = config.parseMessage(payload);

      if (event.type !== 'error') {
        if (event.sequence <= lastSequence) {
          throw contractError('WebSocket event sequence is not strictly increasing.');
        }
        lastSequence = event.sequence;
      }

      if (event.type === 'snapshot' || event.type === 'updated') {
        if (!config.expectedChannels.includes(event.channel)) {
          throw contractError('The server sent a channel that was not subscribed.');
        }

        const hasSnapshot = snapshotChannels.has(event.channel);
        if (event.type === 'snapshot' && hasSnapshot) {
          throw contractError('A resource channel sent more than one initial snapshot.');
        }
        if (event.type === 'updated' && !hasSnapshot) {
          throw contractError('A resource channel sent an update before its snapshot.');
        }
        snapshotChannels.add(event.channel);
      } else if (
        event.type === 'heartbeat'
        && snapshotChannels.size < config.expectedChannels.length
      ) {
        throw contractError('A heartbeat arrived before every initial resource snapshot.');
      }

      return event;
    },
    onMessage: config.lifecycle.onEvent,
    onError: config.lifecycle.onError,
    onConnectionStateChange: snapshot => {
      if (snapshot.state === 'open') {
        lastSequence = 0;
        snapshotChannels = new Set<string>();
      }
      config.lifecycle.onConnectionStateChange?.(snapshot);
    },
  });
}

export function subscribeChatSessionEvents(
  sessionId: string,
  options: ChatSessionEventSubscriptionOptions,
): WebSocketSubscription {
  const resourceId = requireResourceId(sessionId, 'sessionId');
  const pollIntervalSeconds = validatePollInterval(options.pollIntervalSeconds, 0.5);

  return subscribeToResourceEvents({
    path: `/api/v1/chat-sessions/${encodePathSegment(resourceId)}/events/ws`,
    query: { pollIntervalSeconds },
    expectedChannels: ['messages'],
    parseMessage: payload => parseChatSessionEvent(payload, resourceId),
    lifecycle: options,
  });
}

export function subscribeCatalogEvents(
  options: ResourceEventLifecycleOptions<CatalogEvent>,
): WebSocketSubscription {
  let catalogVersion: string | null = null;

  return subscribeToResourceEvents({
    path: '/api/v1/catalogs/events/ws',
    expectedChannels: ['catalogs'],
    parseMessage: payload => {
      const event = parseCatalogEvent(payload);
      if (event.type === 'snapshot') {
        catalogVersion = event.data.catalogVersion;
      } else if (event.type === 'updated') {
        if (catalogVersion !== event.data.previousVersion) {
          throw contractError('Catalog previousVersion does not match the current version.');
        }
        catalogVersion = event.data.catalogVersion;
      }
      return event;
    },
    lifecycle: options,
  });
}

export function subscribeSimulationEvents(
  simulationId: string,
  options: SimulationEventSubscriptionOptions,
): WebSocketSubscription {
  const resourceId = requireResourceId(simulationId, 'simulationId');
  const pollIntervalSeconds = validatePollInterval(options.pollIntervalSeconds, 1);

  return subscribeToResourceEvents({
    path: `/api/v1/simulations/${encodePathSegment(resourceId)}/events/ws`,
    query: { pollIntervalSeconds },
    expectedChannels: ['jobs'],
    parseMessage: payload => parseSimulationEvent(payload, resourceId),
    lifecycle: options,
  });
}

function normalizeResultChannels(channels: ResultEventChannel[] | undefined): ResultEventChannel[] {
  const normalized = channels ?? ['outputs'];
  if (normalized.length === 0 || new Set(normalized).size !== normalized.length) {
    throw new WebSocketClientError(
      'INVALID_WEBSOCKET_SUBSCRIPTION',
      'Result event channels must be a non-empty unique list.',
    );
  }
  normalized.forEach(channel => {
    if (!RESULT_EVENT_CHANNELS.has(channel)) {
      throw new WebSocketClientError(
        'INVALID_WEBSOCKET_SUBSCRIPTION',
        'Result event channel is unsupported.',
      );
    }
  });

  return [...normalized];
}

function normalizeResultFields(fields: string[] | undefined): string[] {
  const normalized = fields ?? [];
  if (normalized.length > 10 || new Set(normalized).size !== normalized.length) {
    throw new WebSocketClientError(
      'INVALID_WEBSOCKET_SUBSCRIPTION',
      'Result event fields must be unique and contain at most ten entries.',
    );
  }
  normalized.forEach(field => {
    if (!field || field.length > 100 || field.includes(',')) {
      throw new WebSocketClientError(
        'INVALID_WEBSOCKET_SUBSCRIPTION',
        'Result event field is invalid.',
      );
    }
  });

  return [...normalized];
}

function normalizeResultTimesteps(outputTimesteps: number[] | undefined): number[] {
  const normalized = outputTimesteps ?? [];
  if (normalized.length > 20 || new Set(normalized).size !== normalized.length) {
    throw new WebSocketClientError(
      'INVALID_WEBSOCKET_SUBSCRIPTION',
      'Result event timesteps must be unique and contain at most twenty entries.',
    );
  }
  normalized.forEach(timestep => {
    if (!Number.isSafeInteger(timestep) || timestep < 0) {
      throw new WebSocketClientError(
        'INVALID_WEBSOCKET_SUBSCRIPTION',
        'Result event timestep must be a non-negative integer.',
      );
    }
  });

  return [...normalized];
}

export function subscribeResultEvents(
  resultId: string,
  options: ResultEventSubscriptionOptions,
): WebSocketSubscription {
  const resourceId = requireResourceId(resultId, 'resultId');
  const channels = normalizeResultChannels(options.channels);
  const fields = normalizeResultFields(options.fields);
  const outputTimesteps = normalizeResultTimesteps(options.outputTimesteps);
  const pollIntervalSeconds = validatePollInterval(options.pollIntervalSeconds, 1);

  return subscribeToResourceEvents({
    path: `/api/v1/results/${encodePathSegment(resourceId)}/events/ws`,
    query: {
      channels: channels.join(','),
      fields: fields.length > 0 ? fields.join(',') : undefined,
      outputTimesteps: outputTimesteps.length > 0 ? outputTimesteps.join(',') : undefined,
      pollIntervalSeconds,
    },
    expectedChannels: channels,
    parseMessage: payload => parseResultEvent(payload, resourceId, fields, outputTimesteps),
    lifecycle: options,
  });
}

export function subscribeNodeMonitoringEvents(
  options: ResourceEventLifecycleOptions<NodeMonitorEvent>,
): WebSocketSubscription {
  return subscribeToResourceEvents({
    path: '/api/v1/admin/nodes/monitor/ws',
    expectedChannels: ['nodes'],
    parseMessage: parseNodeMonitorEvent,
    lifecycle: options,
  });
}
