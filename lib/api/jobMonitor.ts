import { encodePathSegment } from './http';
import {
  createReconnectingWebSocket,
  WebSocketClientError,
  type WebSocketConnectionSnapshot,
  type WebSocketSubscription,
} from './websocket';

export const JOB_MONITOR_CHANNELS = [
  'status',
  'scalars',
  'images',
  'log',
  'outputs',
  'derived_outputs',
] as const;

export type JobMonitorChannel = (typeof JOB_MONITOR_CHANNELS)[number];
export type JobMonitorEventType =
  | 'status'
  | 'scalar_data'
  | 'log'
  | 'log_section'
  | 'log_updates'
  | 'image'
  | 'outputs_snapshot'
  | 'output_changed'
  | 'derived_outputs_snapshot'
  | 'derived_output_changed'
  | 'error'
  | 'subscribed'
  | 'channels_updated'
  | 'ping'
  | 'pong';

export interface JobMonitorEventBase {
  type: JobMonitorEventType;
  jobId: string;
  simulationId: string;
}

export interface JobMonitorStatusEvent extends JobMonitorEventBase {
  type: 'status';
  state: string;
  message?: string;
  mpi_nodes?: string[];
}

export interface JobMonitorScalarDataEvent extends JobMonitorEventBase {
  type: 'scalar_data';
  data: Record<string, unknown> | Array<unknown>;
  is_initial: boolean;
}

export interface JobMonitorLogEvent extends JobMonitorEventBase {
  type: 'log';
  lines: string | string[];
  total_lines: number;
  is_initial?: boolean;
}

export interface JobMonitorLogSectionEvent extends JobMonitorEventBase {
  type: 'log_section';
  section_id: string;
  section: number;
  log: string;
  total_lines: number;
  complete: boolean;
  revision: number;
  cursor: string;
  has_more: boolean;
  is_initial: boolean;
}

export interface JobMonitorLogUpdateItem {
  type: 'append' | 'complete' | 'section';
  section_id: string;
  content: string;
  total_lines: number;
  complete: boolean;
  revision: number;
}

export interface JobMonitorLogUpdatesEvent extends JobMonitorEventBase {
  type: 'log_updates';
  events: JobMonitorLogUpdateItem[];
  next_cursor: string | null;
  reset: boolean;
  has_more: boolean;
}

export interface JobMonitorOutputIdentity {
  field: string;
  timestep: number;
}

export interface JobMonitorOutputsSnapshotField {
  field: string;
  timesteps: number[];
}

export interface JobMonitorOutputsSnapshotEvent extends JobMonitorEventBase {
  type: 'outputs_snapshot';
  fields: JobMonitorOutputsSnapshotField[];
  is_initial: boolean;
}

export interface JobMonitorOutputChangedEvent extends JobMonitorEventBase {
  type: 'output_changed';
  added: JobMonitorOutputIdentity[];
  removed: JobMonitorOutputIdentity[];
  is_initial: boolean;
}

export type JobMonitorDerivedOutputStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed';

export interface JobMonitorDerivedOutputRecord {
  tool: 'dohyen';
  source_timestep: number;
  physical_time: number | null;
  status: JobMonitorDerivedOutputStatus;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  error_code: string | null;
  error_message: string | null;
  provenance: Record<string, unknown>;
}

export interface JobMonitorDerivedOutputsSnapshotEvent extends JobMonitorEventBase {
  type: 'derived_outputs_snapshot';
  derived_outputs: JobMonitorDerivedOutputRecord[];
  is_initial: boolean;
}

export interface JobMonitorDerivedOutputChangedEvent
  extends JobMonitorEventBase, JobMonitorDerivedOutputRecord {
  type: 'derived_output_changed';
  previous_status: JobMonitorDerivedOutputStatus | null;
  is_initial: boolean;
}

export interface JobMonitorImageEvent extends JobMonitorEventBase {
  type: 'image';
  field: string;
  timestep: number;
  image_data: string;
  image_format: string;
  width: number;
  height: number;
  scalar_range: [number, number];
  colormap: unknown;
  is_initial: boolean;
}

export interface JobMonitorErrorEvent extends JobMonitorEventBase {
  type: 'error';
  code: string;
  message: string;
  detail?: unknown;
}

export interface JobMonitorSubscriptionAcknowledgementEvent extends JobMonitorEventBase {
  type: 'subscribed' | 'channels_updated';
  channels: JobMonitorChannel[];
  image_fields: string[];
}

export interface JobMonitorPingEvent extends JobMonitorEventBase {
  type: 'ping' | 'pong';
}

export type JobMonitorEvent =
  | JobMonitorStatusEvent
  | JobMonitorScalarDataEvent
  | JobMonitorLogEvent
  | JobMonitorLogSectionEvent
  | JobMonitorLogUpdatesEvent
  | JobMonitorImageEvent
  | JobMonitorOutputsSnapshotEvent
  | JobMonitorOutputChangedEvent
  | JobMonitorDerivedOutputsSnapshotEvent
  | JobMonitorDerivedOutputChangedEvent
  | JobMonitorErrorEvent
  | JobMonitorSubscriptionAcknowledgementEvent
  | JobMonitorPingEvent;

export interface JobMonitorSubscriptionOptions {
  simulationId?: string;
  sync?: boolean;
  channels?: JobMonitorChannel[];
  imageFields?: string[];
  onEvent: (event: JobMonitorEvent) => void;
  onConnectionStateChange?: (snapshot: WebSocketConnectionSnapshot) => void;
  onError?: (error: WebSocketClientError) => void;
  maxReconnectAttempts?: number;
}

const JOB_MONITOR_EVENT_TYPES: ReadonlySet<JobMonitorEventType> = new Set([
  'status',
  'scalar_data',
  'log',
  'log_section',
  'log_updates',
  'image',
  'outputs_snapshot',
  'output_changed',
  'derived_outputs_snapshot',
  'derived_output_changed',
  'error',
  'subscribed',
  'channels_updated',
  'ping',
  'pong',
]);
const JOB_MONITOR_CHANNEL_SET: ReadonlySet<JobMonitorChannel> = new Set(JOB_MONITOR_CHANNELS);
const JOB_LOG_UPDATE_TYPES: ReadonlySet<string> = new Set(['append', 'complete', 'section']);
const DERIVED_OUTPUT_STATUSES: ReadonlySet<JobMonitorDerivedOutputStatus> = new Set([
  'queued',
  'running',
  'completed',
  'failed',
]);
const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function contractError(message: string): WebSocketClientError {
  return new WebSocketClientError('WEBSOCKET_MESSAGE_CONTRACT_ERROR', message);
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
  if (
    !ISO_TIMESTAMP_PATTERN.test(timestamp)
    || !Number.isFinite(Date.parse(timestamp))
  ) {
    throw contractError(`${field} must be an ISO timestamp.`);
  }
  return timestamp;
}

function requireNullableTimestamp(value: unknown, field: string): string | null {
  if (value === null) return null;
  return requireTimestamp(value, field);
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw contractError(`${field} must be a boolean.`);
  return value;
}

function requireNonNegativeInteger(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw contractError(`${field} must be a non-negative integer.`);
  }
  return value as number;
}

function requireFiniteNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw contractError(`${field} must be a finite number.`);
  }
  return value;
}

function requireStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) throw contractError(`${field} must be an array.`);
  return value.map((item, index) => requireString(item, `${field}[${index}]`));
}

function requireDerivedOutputStatus(
  value: unknown,
  field: string,
): JobMonitorDerivedOutputStatus {
  const status = requireString(value, field) as JobMonitorDerivedOutputStatus;
  if (!DERIVED_OUTPUT_STATUSES.has(status)) {
    throw contractError(`${field} has an unsupported value.`);
  }
  return status;
}

function requireNullableDerivedOutputStatus(
  value: unknown,
  field: string,
): JobMonitorDerivedOutputStatus | null {
  if (value === null) return null;
  return requireDerivedOutputStatus(value, field);
}

function parseOutputIdentity(value: unknown, field: string): JobMonitorOutputIdentity {
  const identity = requireRecord(value, field);
  return {
    field: requireString(identity.field, `${field}.field`),
    timestep: requireNonNegativeInteger(identity.timestep, `${field}.timestep`),
  };
}

function parseDerivedOutputRecord(
  value: unknown,
  field: string,
): JobMonitorDerivedOutputRecord {
  const record = requireRecord(value, field);
  if (record.tool !== 'dohyen') {
    throw contractError(`${field}.tool must be dohyen.`);
  }

  return {
    tool: 'dohyen',
    source_timestep: requireNonNegativeInteger(record.source_timestep, `${field}.source_timestep`),
    physical_time: record.physical_time === null
      ? null
      : requireFiniteNumber(record.physical_time, `${field}.physical_time`),
    status: requireDerivedOutputStatus(record.status, `${field}.status`),
    created_at: requireTimestamp(record.created_at, `${field}.created_at`),
    updated_at: requireTimestamp(record.updated_at, `${field}.updated_at`),
    started_at: requireNullableTimestamp(record.started_at, `${field}.started_at`),
    completed_at: requireNullableTimestamp(record.completed_at, `${field}.completed_at`),
    error_code: requireNullableString(record.error_code, `${field}.error_code`),
    error_message: requireNullableString(record.error_message, `${field}.error_message`),
    // Provenance is the one intentionally open nested object in the public
    // Dohyen contract. Clone its public contents, but never expose sibling
    // fields that are not part of the documented lifecycle record.
    provenance: { ...requireRecord(record.provenance, `${field}.provenance`) },
  };
}

function parseLogUpdateItems(value: unknown): JobMonitorLogUpdateItem[] {
  if (!Array.isArray(value)) throw contractError('events must be an array.');
  return value.map((item, index): JobMonitorLogUpdateItem => {
    const event = requireRecord(item, `events[${index}]`);
    const type = requireString(event.type, `events[${index}].type`);
    if (!JOB_LOG_UPDATE_TYPES.has(type)) {
      throw contractError(`events[${index}].type is unsupported.`);
    }
    if (typeof event.content !== 'string') {
      throw contractError(`events[${index}].content must be a string.`);
    }

    return {
      type: type as JobMonitorLogUpdateItem['type'],
      section_id: requireString(event.section_id, `events[${index}].section_id`),
      content: event.content,
      total_lines: requireNonNegativeInteger(event.total_lines, `events[${index}].total_lines`),
      complete: requireBoolean(event.complete, `events[${index}].complete`),
      revision: requireNonNegativeInteger(event.revision, `events[${index}].revision`),
    };
  });
}

function parseOutputsSnapshotFields(value: unknown): JobMonitorOutputsSnapshotField[] {
  if (!Array.isArray(value)) throw contractError('fields must be an array.');
  return value.map((item, index): JobMonitorOutputsSnapshotField => {
    const field = requireRecord(item, `fields[${index}]`);
    if (!Array.isArray(field.timesteps)) {
      throw contractError(`fields[${index}].timesteps must be an array.`);
    }

    return {
      field: requireString(field.field, `fields[${index}].field`),
      timesteps: field.timesteps.map((timestep, timestepIndex) => (
        requireNonNegativeInteger(timestep, `fields[${index}].timesteps[${timestepIndex}]`)
      )),
    };
  });
}

function parseOutputIdentities(value: unknown, field: string): JobMonitorOutputIdentity[] {
  if (!Array.isArray(value)) throw contractError(`${field} must be an array.`);
  return value.map((item, index) => parseOutputIdentity(item, `${field}[${index}]`));
}

function parseDerivedOutputRecords(value: unknown): JobMonitorDerivedOutputRecord[] {
  if (!Array.isArray(value)) throw contractError('derived_outputs must be an array.');
  return value.map((item, index) => (
    parseDerivedOutputRecord(item, `derived_outputs[${index}]`)
  ));
}

function parseAcknowledgedChannels(value: unknown): JobMonitorChannel[] {
  const channels = requireStringArray(value, 'channels');
  if (new Set(channels).size !== channels.length) {
    throw contractError('channels must not contain duplicates.');
  }
  channels.forEach(channel => {
    if (!JOB_MONITOR_CHANNEL_SET.has(channel as JobMonitorChannel)) {
      throw contractError('channels contains an unsupported value.');
    }
  });
  return channels as JobMonitorChannel[];
}

function parseAcknowledgedImageFields(value: unknown): string[] {
  const imageFields = requireStringArray(value, 'image_fields');
  if (new Set(imageFields).size !== imageFields.length) {
    throw contractError('image_fields must not contain duplicates.');
  }
  return imageFields;
}

function parseTypedPayload(
  payload: Record<string, unknown>,
  type: JobMonitorEventType,
  jobId: string,
  simulationId: string,
): JobMonitorEvent {
  const base = { jobId, simulationId };

  switch (type) {
    case 'status': {
      const message = payload.message === undefined
        ? undefined
        : requireString(payload.message, 'message');
      const mpiNodes = payload.mpi_nodes === undefined
        ? undefined
        : requireStringArray(payload.mpi_nodes, 'mpi_nodes');
      return {
        type,
        ...base,
        state: requireString(payload.state, 'state'),
        ...(message === undefined ? {} : { message }),
        ...(mpiNodes === undefined ? {} : { mpi_nodes: mpiNodes }),
      };
    }
    case 'scalar_data':
      if (!Array.isArray(payload.data) && !isRecord(payload.data)) {
        throw contractError('data must be an object or array.');
      }
      return {
        type,
        ...base,
        data: Array.isArray(payload.data)
          ? [...payload.data]
          : { ...payload.data },
        is_initial: requireBoolean(payload.is_initial, 'is_initial'),
      };
    case 'log': {
      let lines: string | string[];
      if (typeof payload.lines === 'string') {
        lines = payload.lines;
      } else if (
        Array.isArray(payload.lines)
        && payload.lines.every(line => typeof line === 'string')
      ) {
        lines = [...payload.lines] as string[];
      } else {
        throw contractError('lines must be a string or string array.');
      }
      const isInitial = payload.is_initial === undefined
        ? undefined
        : requireBoolean(payload.is_initial, 'is_initial');
      return {
        type,
        ...base,
        lines,
        total_lines: requireNonNegativeInteger(payload.total_lines, 'total_lines'),
        ...(isInitial === undefined ? {} : { is_initial: isInitial }),
      };
    }
    case 'log_section':
      if (typeof payload.log !== 'string') throw contractError('log must be a string.');
      return {
        type,
        ...base,
        section_id: requireString(payload.section_id, 'section_id'),
        section: requireNonNegativeInteger(payload.section, 'section'),
        log: payload.log,
        total_lines: requireNonNegativeInteger(payload.total_lines, 'total_lines'),
        complete: requireBoolean(payload.complete, 'complete'),
        revision: requireNonNegativeInteger(payload.revision, 'revision'),
        cursor: requireString(payload.cursor, 'cursor'),
        has_more: requireBoolean(payload.has_more, 'has_more'),
        is_initial: requireBoolean(payload.is_initial, 'is_initial'),
      };
    case 'log_updates':
      return {
        type,
        ...base,
        events: parseLogUpdateItems(payload.events),
        next_cursor: payload.next_cursor === null
          ? null
          : requireString(payload.next_cursor, 'next_cursor'),
        reset: requireBoolean(payload.reset, 'reset'),
        has_more: requireBoolean(payload.has_more, 'has_more'),
      };
    case 'outputs_snapshot':
      return {
        type,
        ...base,
        fields: parseOutputsSnapshotFields(payload.fields),
        is_initial: requireBoolean(payload.is_initial, 'is_initial'),
      };
    case 'output_changed':
      return {
        type,
        ...base,
        added: parseOutputIdentities(payload.added, 'added'),
        removed: parseOutputIdentities(payload.removed, 'removed'),
        is_initial: requireBoolean(payload.is_initial, 'is_initial'),
      };
    case 'derived_outputs_snapshot':
      return {
        type,
        ...base,
        derived_outputs: parseDerivedOutputRecords(payload.derived_outputs),
        is_initial: requireBoolean(payload.is_initial, 'is_initial'),
      };
    case 'derived_output_changed':
      return {
        type,
        ...base,
        ...parseDerivedOutputRecord(payload, 'derived_output_changed'),
        previous_status: requireNullableDerivedOutputStatus(
          payload.previous_status,
          'previous_status',
        ),
        is_initial: requireBoolean(payload.is_initial, 'is_initial'),
      };
    case 'image': {
      if (!Array.isArray(payload.scalar_range) || payload.scalar_range.length !== 2) {
        throw contractError('scalar_range must contain two numbers.');
      }
      if (payload.colormap === undefined) throw contractError('colormap is required.');
      return {
        type,
        ...base,
        field: requireString(payload.field, 'field'),
        timestep: requireNonNegativeInteger(payload.timestep, 'timestep'),
        image_data: requireString(payload.image_data, 'image_data'),
        image_format: requireString(payload.image_format, 'image_format'),
        width: requireNonNegativeInteger(payload.width, 'width'),
        height: requireNonNegativeInteger(payload.height, 'height'),
        scalar_range: [
          requireFiniteNumber(payload.scalar_range[0], 'scalar_range[0]'),
          requireFiniteNumber(payload.scalar_range[1], 'scalar_range[1]'),
        ],
        colormap: payload.colormap,
        is_initial: requireBoolean(payload.is_initial, 'is_initial'),
      };
    }
    case 'error': {
      const detail = payload.detail;
      return {
        type,
        ...base,
        code: requireString(payload.code, 'code'),
        message: requireString(payload.message, 'message'),
        ...(detail === undefined ? {} : { detail }),
      };
    }
    case 'subscribed':
    case 'channels_updated':
      return {
        type,
        ...base,
        channels: parseAcknowledgedChannels(payload.channels),
        image_fields: parseAcknowledgedImageFields(payload.image_fields),
      };
    case 'ping':
    case 'pong':
      return { type, ...base };
  }
}

export function parseJobMonitorEvent(
  payload: Record<string, unknown>,
  expectedJobId: string,
  expectedSimulationId?: string,
): JobMonitorEvent {
  const type = requireString(payload.type, 'type') as JobMonitorEventType;
  if (!JOB_MONITOR_EVENT_TYPES.has(type)) {
    throw contractError('Job monitor event type is unsupported.');
  }

  const jobId = requireString(payload.jobId, 'jobId');
  if (jobId !== expectedJobId) {
    throw contractError('Job monitor event contains a different jobId.');
  }
  const simulationId = requireString(payload.simulationId, 'simulationId');
  if (expectedSimulationId && simulationId !== expectedSimulationId) {
    throw contractError('Job monitor event contains a different simulationId.');
  }

  return parseTypedPayload(payload, type, jobId, simulationId);
}

function normalizeChannels(channels: JobMonitorChannel[] | undefined): JobMonitorChannel[] {
  const normalized = channels ?? ['status'];
  if (normalized.length === 0 || new Set(normalized).size !== normalized.length) {
    throw new WebSocketClientError(
      'INVALID_WEBSOCKET_SUBSCRIPTION',
      'Job monitor channels must be a non-empty unique list.',
    );
  }
  normalized.forEach(channel => {
    if (!JOB_MONITOR_CHANNEL_SET.has(channel)) {
      throw new WebSocketClientError(
        'INVALID_WEBSOCKET_SUBSCRIPTION',
        'Job monitor channel is unsupported.',
      );
    }
  });
  return [...normalized];
}

function normalizeImageFields(
  channels: readonly JobMonitorChannel[],
  imageFields: string[] | undefined,
): string[] {
  const normalized = imageFields ?? [];
  if (new Set(normalized).size !== normalized.length) {
    throw new WebSocketClientError(
      'INVALID_WEBSOCKET_SUBSCRIPTION',
      'Job monitor image fields must be unique.',
    );
  }
  normalized.forEach(field => {
    if (!field || field.length > 100) {
      throw new WebSocketClientError(
        'INVALID_WEBSOCKET_SUBSCRIPTION',
        'Job monitor image field is invalid.',
      );
    }
  });
  if (channels.includes('images') !== (normalized.length > 0)) {
    throw new WebSocketClientError(
      'INVALID_WEBSOCKET_SUBSCRIPTION',
      'The images channel and imageFields must be configured together.',
    );
  }
  return [...normalized];
}

export function subscribeJobMonitor(
  jobId: string,
  options: JobMonitorSubscriptionOptions,
): WebSocketSubscription {
  if (!jobId.trim()) {
    throw new WebSocketClientError('INVALID_WEBSOCKET_SUBSCRIPTION', 'jobId is required.');
  }
  if (options.simulationId !== undefined && !options.simulationId.trim()) {
    throw new WebSocketClientError('INVALID_WEBSOCKET_SUBSCRIPTION', 'simulationId is invalid.');
  }

  const channels = normalizeChannels(options.channels);
  const imageFields = normalizeImageFields(channels, options.imageFields);
  let subscription: WebSocketSubscription | null = null;

  subscription = createReconnectingWebSocket<JobMonitorEvent>({
    path: `/api/v1/jobs/${encodePathSegment(jobId)}/monitor/ws`,
    query: { sync: options.sync },
    maxReconnectAttempts: options.maxReconnectAttempts,
    parseMessage: payload => parseJobMonitorEvent(payload, jobId, options.simulationId),
    onOpen: connection => {
      const didSend = connection.sendText(JSON.stringify({
        type: 'subscribe',
        channels,
        ...(imageFields.length > 0 ? { image_fields: imageFields } : {}),
      }));
      if (!didSend) {
        throw new WebSocketClientError(
          'WEBSOCKET_SEND_ERROR',
          'The Job monitor subscription could not be sent.',
          true,
        );
      }
    },
    onMessage: event => {
      if (event.type === 'ping') {
        subscription?.sendText(JSON.stringify({ type: 'ping' }));
      }
      options.onEvent(event);
    },
    onConnectionStateChange: options.onConnectionStateChange,
    onError: options.onError,
  });

  return subscription;
}
