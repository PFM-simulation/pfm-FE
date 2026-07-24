import { normalizeSimulationCompositionDto, type Composition } from '@/lib/api/simulations';
import {
  normalizeApiError,
  type NormalizedApiError,
} from '@/lib/api/errors';

import type {
  SimulationWarning,
  WorkflowErrorDetails,
  WorkflowParameters,
} from './workflowTypes';

export const JOB_POLL_INTERVAL_MS = 3000;
export const JOB_POLL_FAILURE_NOTICE_THRESHOLD = 3;
export const JOB_POLL_REQUEST_TIMEOUT_MS = 10000;
export const JOB_POLLING_STATUS_OPERATION = 'jobPollingStatus';
export const JOB_WS_DETAIL_THROTTLE_MS = 2500;
export const JOB_WS_RECONNECT_DELAYS = [1000, 2000, 5000] as const;

export function normalizeComposition(
  composition: Composition | Record<string, unknown> | null | undefined,
  alloySystem?: string | null,
): Composition | null {
  return normalizeSimulationCompositionDto(composition, alloySystem);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isHiddenMissingField(field: string): boolean {
  return field.toLowerCase() === 'llmvalidation';
}

export function hasLlmValidationField(fields: string[]): boolean {
  return fields.some(isHiddenMissingField);
}

export function getVisibleMissingFields(fields: string[]): string[] {
  return fields.filter(field => !isHiddenMissingField(field));
}

export function formatMissingFieldReviewMessage(fields: string[]): string {
  const visibleFields = getVisibleMissingFields(fields);
  if (visibleFields.length === 0) {
    if (hasLlmValidationField(fields)) {
      return '필수 파라미터는 채워졌습니다. 값의 범위와 조합을 마지막으로 검토해주세요.';
    }

    return '파라미터 검토 단계입니다. 파라미터 패널에서 마지막 확인 후 진행해주세요.';
  }

  return `누락된 파라미터를 검토하고 보완해주세요: ${visibleFields.join(', ')}`;
}

export function formatAssistantContent(content: unknown): string {
  if (typeof content !== 'string') {
    return JSON.stringify(content, null, 2);
  }

  const normalized = content.trim();
  if (!normalized) return '';

  const jsonFenceMatch = normalized.match(/```json\s*([\s\S]*?)\s*```/i);
  const jsonCandidate = jsonFenceMatch?.[1]?.trim() || normalized;

  try {
    const parsed = JSON.parse(jsonCandidate);
    if (typeof parsed === 'string') return parsed.trim();

    if (parsed?.message && typeof parsed.message === 'string') return parsed.message.trim();
    if (parsed?.assistantMessage && typeof parsed.assistantMessage === 'string') return parsed.assistantMessage.trim();
    if (parsed?.summary && typeof parsed.summary === 'string') return parsed.summary.trim();
    if (parsed?.reply && typeof parsed.reply === 'string') return parsed.reply.trim();
    if (parsed?.content && typeof parsed.content === 'string') return parsed.content.trim();

    if (Array.isArray(parsed?.missingFields) && parsed.missingFields.length > 0) {
      return formatMissingFieldReviewMessage(parsed.missingFields);
    }

    if (parsed?.simulationDraft?.simulationId) {
      return '시뮬레이션 초안이 생성되었습니다. 파라미터를 확인하면 계속 진행합니다.';
    }

    return '';
  } catch {
    return normalized;
  }
}

function getWarningCandidate(payload: Record<string, unknown>): unknown {
  if ('warnings' in payload) return payload.warnings;
  if (isRecord(payload.details) && 'warnings' in payload.details) {
    return payload.details.warnings;
  }
  return undefined;
}

export function extractWarnings(payload: unknown): SimulationWarning[] {
  if (!isRecord(payload)) return [];

  const candidate = getWarningCandidate(payload);
  if (!Array.isArray(candidate)) return [];

  return candidate.map((warning) => {
    if (typeof warning === 'string') return { message: warning };
    if (isRecord(warning)) {
      return {
        message:
          (typeof warning.message === 'string' && warning.message) ||
          (typeof warning.reason === 'string' && warning.reason) ||
          JSON.stringify(warning),
        field: typeof warning.field === 'string' ? warning.field : undefined,
        reason: typeof warning.reason === 'string' ? warning.reason : undefined,
        from: warning.from ?? warning.before ?? warning.original,
        to: warning.to ?? warning.after ?? warning.corrected,
      };
    }
    return { message: String(warning) };
  });
}

export function getEffectiveMpiPartition(parameters: WorkflowParameters): unknown[] | null {
  const legacyPartition = Array.isArray(parameters.mpiPartition)
    ? parameters.mpiPartition
    : [];
  const partitionKeys = ['NPX', 'NPY', 'NPZ'] as const;
  const partition = partitionKeys.map((key, index) => (
    Object.prototype.hasOwnProperty.call(parameters, key)
      ? parameters[key]
      : legacyPartition[index]
  ));

  return partition.some(value => value !== undefined) ? partition : null;
}

export function computeExpectedProcessCount(parameters: WorkflowParameters): number | null {
  const part = getEffectiveMpiPartition(parameters);
  if (!Array.isArray(part) || part.length === 0) return null;

  let count = 1;
  for (const value of part) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    count *= n;
  }
  return count;
}

const SAFE_WORKFLOW_ERROR_DETAIL_KEYS = [
  'operation',
  'upstreamStatus',
  'upstreamErrorType',
  'retryable',
  'failureCategory',
  'actionGuide',
  'source',
  'closeCode',
] as const;

function getSafeWorkflowErrorDetails(
  normalized: NormalizedApiError,
): Record<string, unknown> | undefined {
  const details: Record<string, unknown> = {};

  SAFE_WORKFLOW_ERROR_DETAIL_KEYS.forEach((key) => {
    const value = normalized.details?.[key];
    if (
      typeof value === 'string'
      || typeof value === 'number'
      || typeof value === 'boolean'
    ) {
      details[key] = value;
    }
  });

  if (normalized.category === 'validation') {
    if (normalized.invalidFields.length > 0) {
      details.invalidFields = normalized.invalidFields;
    }
    if (normalized.validationErrors.length > 0) {
      details.validationErrors = normalized.validationErrors.map((item) => ({
        field: item.field,
        sourceField: item.sourceField,
        reason: item.reason,
        message: item.message,
        minimum: item.minimum,
        maximum: item.maximum,
      }));
    }
  }

  return Object.keys(details).length > 0 ? details : undefined;
}

export function toWorkflowErrorDetails(error: unknown): WorkflowErrorDetails {
  const normalized = normalizeApiError(error);
  return {
    code: normalized.code,
    message: normalized.message,
    details: getSafeWorkflowErrorDetails(normalized),
    status: normalized.status,
  };
}

export function createJobPollingFailureError(
  error: unknown,
  consecutiveFailures: number,
): WorkflowErrorDetails {
  const normalized = normalizeApiError(error);

  return {
    code: normalized.code,
    message: normalized.message,
    details: {
      ...(getSafeWorkflowErrorDetails(normalized) ?? {}),
      operation: JOB_POLLING_STATUS_OPERATION,
      retryable: true,
      failureCategory: 'polling_status_unavailable',
      actionGuide: '작업 상태 확인에 실패했습니다. 네트워크가 복구되면 자동으로 다시 시도합니다.',
      consecutiveFailures,
    },
    status: normalized.status,
  };
}

export function isJobPollingFailureError(
  errorDetails: WorkflowErrorDetails | null | undefined,
): boolean {
  return errorDetails?.details?.operation === JOB_POLLING_STATUS_OPERATION;
}

export function isJobSubmissionUncertaintyError(
  errorDetails: WorkflowErrorDetails | null | undefined,
): boolean {
  return errorDetails?.details?.failureCategory === 'submission_result_uncertain';
}

export function toDisplayError(error: string | unknown): WorkflowErrorDetails {
  if (typeof error === 'string') {
    return {
      code: 'UNKNOWN_ERROR',
      message: error,
    };
  }

  return toWorkflowErrorDetails(error);
}

export function createVisualizationWebSocketError(closeCode: number): WorkflowErrorDetails {
  return {
    code: 'UPSTREAM_LAB_ERROR',
    message: '실시간 시각화 연결이 불안정합니다. viewer는 계속 사용할 수 있습니다.',
    details: {
      operation: 'visualizationWebSocket',
      retryable: false,
      failureCategory: 'upstream_unavailable',
      actionGuide: '시각화 동기화를 다시 시도하거나 잠시 후 viewer를 새로 여세요.',
      closeCode,
    },
  };
}

export function saveBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
