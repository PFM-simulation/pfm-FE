import { ApiError } from '../apiClient';

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'EMAIL_VERIFICATION_REQUIRED'
  | 'NOT_FOUND'
  | 'SIMULATION_PARAMETER_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'PARAMETER_REVIEW_CONFIRMATION_NOT_ALLOWED'
  | 'LLM_JOB_TITLE_GENERATION_FAILED'
  | 'LLM_JOB_TITLE_UNAVAILABLE'
  | 'UPSTREAM_LAB_ERROR'
  | 'UPSTREAM_LAB_CONTRACT_ERROR'
  | 'UPSTREAM_NOT_FOUND'
  | 'UPSTREAM_EARLY_CLOSE'
  | 'UPSTREAM_UNAVAILABLE'
  | 'UPSTREAM_MESSAGE_FORMAT_ERROR'
  | 'UPSTREAM_MESSAGE_CONTRACT_ERROR'
  | 'LAB_PARAMETER_DICTIONARY_UNAVAILABLE'
  | 'LEGACY_PARAMETER_MIGRATION_CONFLICT'
  | 'LEGACY_PARAMETER_MIGRATION_FAILED'
  | 'LAB_JOB_ID_REQUIRED'
  | 'SIMULATION_LOG_UPSTREAM_ERROR'
  | 'UPSTREAM_REQUEST_ERROR'
  | 'CATALOG_UNAVAILABLE'
  | 'NODE_STATUS_UNAVAILABLE'
  | 'INVALID_WEBSOCKET_SUBSCRIPTION'
  | 'WEBSOCKET_CLIENT_TOO_SLOW'
  | 'WEBSOCKET_CONFIGURATION_ERROR'
  | 'WEBSOCKET_CONNECTION_ERROR'
  | 'WEBSOCKET_RECONNECT_EXHAUSTED'
  | 'WEBSOCKET_MESSAGE_FORMAT_ERROR'
  | 'WEBSOCKET_MESSAGE_CONTRACT_ERROR'
  | 'WEBSOCKET_SEND_ERROR'
  | 'WEBSOCKET_OPEN_HANDLER_ERROR'
  | 'WEBSOCKET_CONSUMER_ERROR'
  | 'AUTHENTICATED_ACCOUNT_NOT_IN_REQUEST_CONTEXT'
  | 'CMS_PAGINATION_INCOMPLETE'
  | 'FEEDBACK_PAGINATION_INCOMPLETE'
  | 'UNKNOWN_ERROR'
  | 'CONFIGURATION_ERROR';

export type ApiErrorCategory =
  | 'auth'
  | 'permission'
  | 'notFound'
  | 'validation'
  | 'conflict'
  | 'upstream'
  | 'unknown';

export interface ApiErrorLike {
  code: string;
  message: string;
  status?: number;
  details?: Record<string, unknown>;
}

export interface ValidationErrorItem {
  field: string;
  sourceField?: string;
  reason?: string;
  message: string;
  actual?: unknown;
  minimum?: unknown;
  maximum?: unknown;
}

export interface DiagnosticItem {
  key: string;
  label: string;
  value: string;
}

export interface NormalizedApiError {
  code: string;
  status?: number;
  message: string;
  details: Record<string, unknown> | null;
  category: ApiErrorCategory;
  userTitle: string;
  userMessage: string;
  retryable: boolean | null;
  invalidFields: string[];
  validationErrors: ValidationErrorItem[];
  diagnostics: DiagnosticItem[];
  rawDetails: Record<string, unknown> | null;
}

const ERROR_TITLES: Record<string, string> = {
  UNAUTHORIZED: '세션이 만료되었습니다',
  AUTHENTICATED_ACCOUNT_NOT_IN_REQUEST_CONTEXT: '세션이 만료되었습니다',
  FORBIDDEN: '접근 권한이 없습니다',
  EMAIL_VERIFICATION_REQUIRED: '이메일 인증이 필요합니다',
  NOT_FOUND: '대상을 찾을 수 없습니다',
  SIMULATION_PARAMETER_NOT_FOUND: '파라미터를 찾을 수 없습니다',
  VALIDATION_ERROR: '요청 입력값을 확인해 주세요',
  CONFLICT: '현재 상태에서는 수행할 수 없습니다',
  PARAMETER_REVIEW_CONFIRMATION_NOT_ALLOWED: '검토 완료 상태를 변경할 수 없습니다',
  LLM_JOB_TITLE_GENERATION_FAILED: '자동 실행 제목을 생성하지 못했습니다',
  LLM_JOB_TITLE_UNAVAILABLE: '자동 실행 제목 서비스에 연결할 수 없습니다',
  UPSTREAM_LAB_ERROR: '랩서버 요청에 실패했습니다',
  UPSTREAM_NOT_FOUND: '랩서버 스트림을 찾을 수 없습니다',
  UPSTREAM_EARLY_CLOSE: '랩서버 스트림 연결이 중단되었습니다',
  UPSTREAM_UNAVAILABLE: '랩서버 스트림에 연결할 수 없습니다',
  UPSTREAM_MESSAGE_FORMAT_ERROR: '랩서버 이벤트 형식이 올바르지 않습니다',
  UPSTREAM_MESSAGE_CONTRACT_ERROR: '랩서버 이벤트 계약이 올바르지 않습니다',
  CATALOG_UNAVAILABLE: '카탈로그 변경 스트림에 연결할 수 없습니다',
  NODE_STATUS_UNAVAILABLE: '노드 상태 스트림에 연결할 수 없습니다',
  INVALID_WEBSOCKET_SUBSCRIPTION: '실시간 구독 조건을 확인해 주세요',
  WEBSOCKET_CLIENT_TOO_SLOW: '실시간 연결이 지연되어 종료되었습니다',
  WEBSOCKET_CONFIGURATION_ERROR: '실시간 연결 설정을 확인해 주세요',
  WEBSOCKET_CONNECTION_ERROR: '실시간 연결에 실패했습니다',
  WEBSOCKET_RECONNECT_EXHAUSTED: '실시간 연결을 복구하지 못했습니다',
  WEBSOCKET_MESSAGE_FORMAT_ERROR: '실시간 이벤트 형식이 올바르지 않습니다',
  WEBSOCKET_MESSAGE_CONTRACT_ERROR: '실시간 이벤트 계약이 올바르지 않습니다',
  WEBSOCKET_SEND_ERROR: '실시간 구독 요청을 보내지 못했습니다',
  WEBSOCKET_OPEN_HANDLER_ERROR: '실시간 구독을 시작하지 못했습니다',
  WEBSOCKET_CONSUMER_ERROR: '실시간 이벤트를 화면에 반영하지 못했습니다',
  SIMULATION_INPUT_FILE_ENCODING_INVALID: '입력 파일을 확인해주세요',
  SIMULATION_INPUT_TEMPLATE_MISMATCH: '입력 템플릿을 확인해주세요',
  SIMULATION_INPUT_VALIDATION_ERROR: '입력 파일을 확인해주세요',
  SIMULATION_INPUT_TABLE_IMPORT_UNSUPPORTED: '이방성·확산 표가 포함된 파일은 일반 파라미터로 가져올 수 없습니다. 원본 템플릿을 선택해주세요',
  LAB_SIMULATION_INPUT_CONVERSION_UNAVAILABLE: '입력 파일 변환 서비스에 연결할 수 없습니다',
  UPSTREAM_LAB_CONTRACT_ERROR: '입력 파일 변환 결과를 확인할 수 없습니다',
  LAB_PARAMETER_DICTIONARY_UNAVAILABLE: '파라미터 사전을 불러올 수 없습니다',
  LEGACY_PARAMETER_MIGRATION_CONFLICT: '파라미터 변경 상태가 충돌했습니다',
  LEGACY_PARAMETER_MIGRATION_FAILED: '기존 파라미터를 안전하게 변환하지 못했습니다',
  LAB_JOB_ID_REQUIRED: '랩서버 작업 식별자가 없습니다',
  SIMULATION_LOG_UPSTREAM_ERROR: '랩서버 로그를 불러오지 못했습니다',
  UPSTREAM_REQUEST_ERROR: '결과 정보를 불러오지 못했습니다',
  CMS_PAGINATION_INCOMPLETE: 'CMS 데이터를 완전히 불러오지 못했습니다',
  FEEDBACK_PAGINATION_INCOMPLETE: 'Feedback 데이터를 완전히 불러오지 못했습니다',
  CONFIGURATION_ERROR: '환경 설정이 필요합니다',
  UNKNOWN_ERROR: '요청을 처리하지 못했습니다',
  HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED: '지원하지 않는 계산 case입니다',
};

const DIAGNOSTIC_LABELS: Record<string, string> = {
  operation: 'Operation',
  upstreamStatus: 'Upstream status',
  upstreamErrorType: 'Upstream error type',
  retryable: 'Retryable',
  configuredLabServerMode: 'Lab server mode',
  labApiKeyConfigured: 'Lab API key configured',
  cloudflareAccessJwtConfigured: 'Cloudflare Access JWT configured',
  cloudflareServiceTokenConfigured: 'Cloudflare service token configured',
  browserHeaderBundleConfigured: 'Browser header bundle configured',
  failureCategory: 'Failure category',
  actionGuide: 'Action guide',
  source: 'Source',
  closeCode: 'WebSocket close code',
};

const DIAGNOSTIC_KEYS = Object.keys(DIAGNOSTIC_LABELS);
const REDACT_KEY_PATTERN = /(token|secret|password|authorization|apikey|api_key)/i;
const SENSITIVE_DIAGNOSTIC_TEXT_PATTERN = /(?:https?|wss?):\/\/|bearer\s|access[_ -]?token|api[_ -]?key|authorization|cloudflare/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function asDetails(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? value : undefined;
}

export function isApiErrorLike(error: unknown): error is ApiErrorLike {
  if (error instanceof ApiError) return true;
  if (!isRecord(error)) return false;
  return typeof error.code === 'string' && typeof error.message === 'string';
}

function toApiErrorLike(error: unknown): ApiErrorLike {
  if (isApiErrorLike(error)) {
    return {
      code: error.code,
      message: error.message,
      status: typeof error.status === 'number' ? error.status : undefined,
      details: asDetails(error.details),
    };
  }

  if (isRecord(error) && isRecord(error.error)) {
    const envelope = error.error;
    if (typeof envelope.code === 'string' && typeof envelope.message === 'string') {
      return {
        code: envelope.code,
        message: envelope.message,
        details: asDetails(envelope.details),
      };
    }
  }

  if (error instanceof Error) {
    return {
      code: 'UNKNOWN_ERROR',
      message: error.message,
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: 'Unknown error',
  };
}

function getCategory(code: string, status?: number): ApiErrorCategory {
  if (code === 'UNAUTHORIZED' || code === 'AUTHENTICATED_ACCOUNT_NOT_IN_REQUEST_CONTEXT' || status === 401) {
    return 'auth';
  }
  if (
    code === 'FORBIDDEN'
    || code === 'EMAIL_VERIFICATION_REQUIRED'
    || status === 403
  ) return 'permission';
  if (
    code === 'NOT_FOUND'
    || code === 'SIMULATION_PARAMETER_NOT_FOUND'
    || status === 404
  ) return 'notFound';
  if (
    code === 'VALIDATION_ERROR'
    || code === 'INVALID_WEBSOCKET_SUBSCRIPTION'
    || code === 'LEGACY_PARAMETER_MIGRATION_FAILED'
    || status === 422
  ) return 'validation';
  if (
    code === 'CONFLICT'
    || code === 'LEGACY_PARAMETER_MIGRATION_CONFLICT'
    || code === 'LAB_JOB_ID_REQUIRED'
    || code === 'PARAMETER_REVIEW_CONFIRMATION_NOT_ALLOWED'
    || status === 409
  ) return 'conflict';
  if (
    code === 'UPSTREAM_LAB_ERROR'
    || code === 'LLM_JOB_TITLE_GENERATION_FAILED'
    || code === 'LLM_JOB_TITLE_UNAVAILABLE'
    || code === 'UPSTREAM_NOT_FOUND'
    || code === 'UPSTREAM_EARLY_CLOSE'
    || code === 'UPSTREAM_UNAVAILABLE'
    || code === 'UPSTREAM_MESSAGE_FORMAT_ERROR'
    || code === 'UPSTREAM_MESSAGE_CONTRACT_ERROR'
    || code === 'CATALOG_UNAVAILABLE'
    || code === 'NODE_STATUS_UNAVAILABLE'
    || code === 'WEBSOCKET_CLIENT_TOO_SLOW'
    || code === 'WEBSOCKET_CONFIGURATION_ERROR'
    || code === 'WEBSOCKET_CONNECTION_ERROR'
    || code === 'WEBSOCKET_RECONNECT_EXHAUSTED'
    || code === 'WEBSOCKET_MESSAGE_FORMAT_ERROR'
    || code === 'WEBSOCKET_MESSAGE_CONTRACT_ERROR'
    || code === 'WEBSOCKET_SEND_ERROR'
    || code === 'WEBSOCKET_OPEN_HANDLER_ERROR'
    || code === 'WEBSOCKET_CONSUMER_ERROR'
    || code === 'LAB_SIMULATION_INPUT_CONVERSION_UNAVAILABLE'
    || code === 'UPSTREAM_LAB_CONTRACT_ERROR'
    || code === 'LAB_PARAMETER_DICTIONARY_UNAVAILABLE'
    || code === 'SIMULATION_LOG_UPSTREAM_ERROR'
    || code === 'UPSTREAM_REQUEST_ERROR'
    || status === 502
    || status === 503
  ) return 'upstream';
  return 'unknown';
}

function stringifyDiagnosticValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function extractInvalidFields(details: Record<string, unknown> | null): string[] {
  if (!details) return [];

  const invalidFields = Array.isArray(details.invalidFields)
    ? details.invalidFields
    : [];
  const singleField = typeof details.field === 'string'
    ? details.field.trim()
    : '';

  return Array.from(new Set(
    [
      ...invalidFields,
      ...(singleField ? [singleField] : []),
    ]
      .filter((field): field is string => typeof field === 'string')
      .map(field => field.trim())
      .filter(Boolean),
  ));
}

function extractValidationErrors(details: Record<string, unknown> | null): ValidationErrorItem[] {
  if (!details) return [];

  const validationErrors = Array.isArray(details.validationErrors)
    ? details.validationErrors
    : [];
  const normalizedErrors = validationErrors
    .filter(isRecord)
    .map((item) => {
      const field =
        typeof item.field === 'string'
          ? item.field
          : 'unknown';
      const message =
        typeof item.message === 'string'
          ? item.message
          : typeof item.reason === 'string'
            ? item.reason
            : 'Validation failed';

      return {
        field,
        sourceField: typeof item.sourceField === 'string' ? item.sourceField : undefined,
        reason: typeof item.reason === 'string' ? item.reason : undefined,
        message,
        actual: item.actual,
        minimum: item.minimum,
        maximum: item.maximum,
      };
    });

  if (normalizedErrors.length > 0) return normalizedErrors;

  const field = typeof details.field === 'string' ? details.field.trim() : '';
  if (!field) return [];

  const reason = typeof details.reason === 'string' ? details.reason : undefined;
  const message = typeof details.message === 'string'
    ? details.message
    : reason ?? 'Validation failed';

  return [{
    field,
    sourceField: typeof details.sourceField === 'string' ? details.sourceField : undefined,
    reason,
    message,
    actual: details.actual,
    minimum: details.minimum,
    maximum: details.maximum,
  }];
}

function extractDiagnostics(details: Record<string, unknown> | null): DiagnosticItem[] {
  if (!details) return [];

  return DIAGNOSTIC_KEYS
    .filter(key => key in details)
    .filter(key => (
      key !== 'actionGuide'
      || typeof details[key] !== 'string'
      || !SENSITIVE_DIAGNOSTIC_TEXT_PATTERN.test(details[key])
    ))
    .map(key => ({
      key,
      label: DIAGNOSTIC_LABELS[key] || key,
      value: stringifyDiagnosticValue(details[key]),
    }));
}

function getRetryable(details: Record<string, unknown> | null): boolean | null {
  if (!details || typeof details.retryable !== 'boolean') return null;
  return details.retryable;
}

function getUserMessage(apiError: ApiErrorLike, details: Record<string, unknown> | null): string {
  const actionGuide = details?.actionGuide;
  if (
    typeof actionGuide === 'string'
    && actionGuide.trim()
    && !SENSITIVE_DIAGNOSTIC_TEXT_PATTERN.test(actionGuide)
  ) return actionGuide;
  return apiError.message;
}

function redactValue(key: string, value: unknown): unknown {
  if (REDACT_KEY_PATTERN.test(key) && typeof value !== 'boolean') {
    return '[redacted]';
  }
  if (Array.isArray(value)) {
    return value.map(item => redactValue(key, item));
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, childValue]) => [childKey, redactValue(childKey, childValue)]),
    );
  }
  return value;
}

export function redactApiErrorDetails(
  details: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!details) return null;
  return Object.fromEntries(
    Object.entries(details).map(([key, value]) => [key, redactValue(key, value)]),
  );
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  const apiError = toApiErrorLike(error);
  const details = asDetails(apiError.details) ?? null;
  const category = getCategory(apiError.code, apiError.status);
  const invalidFields = extractInvalidFields(details);
  const validationErrors = extractValidationErrors(details);
  const retryable = getRetryable(details);

  return {
    code: apiError.code || 'UNKNOWN_ERROR',
    status: apiError.status,
    message: apiError.message || 'Unknown error',
    details,
    category,
    userTitle: ERROR_TITLES[apiError.code] || ERROR_TITLES.UNKNOWN_ERROR,
    userMessage: getUserMessage(apiError, details),
    retryable,
    invalidFields,
    validationErrors,
    diagnostics: extractDiagnostics(details),
    rawDetails: redactApiErrorDetails(details),
  };
}

export function getInvalidFields(error: unknown): string[] {
  return normalizeApiError(error).invalidFields;
}

/**
 * Distinguishes canonical parameter-body validation from unrelated request DTO errors.
 * Only FastAPI locations rooted at `body.parameters` may return the workflow to editing.
 */
export function isParameterBodyValidationError(error: unknown): boolean {
  const normalized = normalizeApiError(error);
  if (
    normalized.category !== 'validation'
    || normalized.validationErrors.length === 0
  ) {
    return false;
  }

  return normalized.validationErrors.every(({ sourceField }) => (
    sourceField === 'body.parameters'
    || sourceField?.startsWith('body.parameters.') === true
  ));
}

export function isAmbiguousCreateError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (error instanceof SyntaxError) return true;
  if (error instanceof Error && error.name === 'TimeoutError') return true;

  const normalized = normalizeApiError(error);
  return (
    normalized.status === 408
    || normalized.status === 502
    || normalized.status === 504
    || normalized.category === 'upstream'
  );
}

export function formatApiError(error: unknown): string {
  const normalized = normalizeApiError(error);
  return `${normalized.code}: ${normalized.message}`;
}
