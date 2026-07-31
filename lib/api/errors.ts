import { ApiError } from '../apiClient';

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'UPSTREAM_LAB_ERROR'
  | 'UPSTREAM_REQUEST_ERROR'
  | 'AUTHENTICATED_ACCOUNT_NOT_IN_REQUEST_CONTEXT'
  | 'UNKNOWN_ERROR'
  | 'CONFIGURATION_ERROR'
  | 'INTERNAL_SERVER_ERROR'
  | 'PAYLOAD_TOO_LARGE'
  | 'SUPABASE_STORAGE_URL_FORBIDDEN'
  | 'EMAIL_VERIFICATION_REQUIRED'
  | 'EMAIL_ALREADY_USED'
  | 'EMAIL_VERIFICATION_CODE_INVALID'
  | 'EMAIL_VERIFICATION_NOT_REQUIRED'
  | 'EMAIL_ALREADY_VERIFIED'
  | 'EMAIL_SMTP_CONFIGURATION_INVALID'
  | 'EMAIL_SMTP_AUTH_FAILED'
  | 'EMAIL_SMTP_DELIVERY_FAILED'
  | 'PASSWORD_RESET_CODE_INVALID'
  | 'CHAT_SESSION_REQUIRED'
  | 'LAB_IDENTIFIER_MISSING'
  | 'LAB_JOB_ID_REQUIRED'
  | 'LAB_PARAMETER_DICTIONARY_UNAVAILABLE'
  | 'LAB_SIMULATION_INPUT_TEMPLATE_UNAVAILABLE'
  | 'LAB_THERMODYNAMIC_DATABASE_UNAVAILABLE'
  | 'LAB_SIMULATION_PARAMETER_CONTRACT_UNAVAILABLE'
  | 'UPSTREAM_LAB_CONTRACT_ERROR'
  | 'SIMULATION_INPUT_TEMPLATE_NOT_FOUND'
  | 'HISTORICAL_INPUT_MAPPING_REQUIRED'
  | 'HISTORICAL_INPUT_UPSTREAM_ERROR'
  | 'INVALID_HISTORICAL_INPUT_RESPONSE'
  | 'HISTORICAL_INPUT_UNAVAILABLE'
  | 'HISTORICAL_INPUT_NOT_FOUND'
  | 'HISTORICAL_INPUT_CONFLICT'
  | 'LEGACY_PARAMETER_MIGRATION_CONFLICT'
  | 'LEGACY_PARAMETER_MIGRATION_BLOCKED';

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
  NOT_FOUND: '대상을 찾을 수 없습니다',
  VALIDATION_ERROR: '수정이 필요한 파라미터가 있습니다',
  CONFLICT: '현재 상태에서는 수행할 수 없습니다',
  UPSTREAM_LAB_ERROR: '랩서버 요청에 실패했습니다',
  UPSTREAM_REQUEST_ERROR: '결과 정보를 불러오지 못했습니다',
  CONFIGURATION_ERROR: '환경 설정이 필요합니다',
  UNKNOWN_ERROR: '요청을 처리하지 못했습니다',
  INTERNAL_SERVER_ERROR: '서버 오류가 발생했습니다',
  PAYLOAD_TOO_LARGE: '전송 용량 제한을 초과했습니다',
  SUPABASE_STORAGE_URL_FORBIDDEN: '이전 스토리지 URL은 저장할 수 없습니다',
  EMAIL_VERIFICATION_REQUIRED: '이메일 인증이 필요합니다',
  EMAIL_ALREADY_USED: '이미 사용 중인 이메일입니다',
  EMAIL_VERIFICATION_CODE_INVALID: '이메일 인증 코드가 올바르지 않습니다',
  EMAIL_VERIFICATION_NOT_REQUIRED: '이메일 인증이 필요하지 않은 계정입니다',
  EMAIL_ALREADY_VERIFIED: '이미 인증된 이메일입니다',
  EMAIL_SMTP_CONFIGURATION_INVALID: '메일 발송 설정에 문제가 있습니다',
  EMAIL_SMTP_AUTH_FAILED: '메일 서버 인증에 실패했습니다',
  EMAIL_SMTP_DELIVERY_FAILED: '메일 발송에 실패했습니다',
  PASSWORD_RESET_CODE_INVALID: '비밀번호 재설정 코드가 올바르지 않습니다',
  CHAT_SESSION_REQUIRED: '연결된 채팅 세션이 필요합니다',
  LAB_IDENTIFIER_MISSING: '랩서버 작업 식별자가 없어 수행할 수 없습니다',
  LAB_JOB_ID_REQUIRED: '랩서버 작업 식별자가 필요합니다',
  LAB_PARAMETER_DICTIONARY_UNAVAILABLE: '랩서버 연동이 일시적으로 불가합니다',
  LAB_SIMULATION_INPUT_TEMPLATE_UNAVAILABLE: '랩서버 연동이 일시적으로 불가합니다',
  LAB_THERMODYNAMIC_DATABASE_UNAVAILABLE: '랩서버 연동이 일시적으로 불가합니다',
  LAB_SIMULATION_PARAMETER_CONTRACT_UNAVAILABLE: '랩서버 연동이 일시적으로 불가합니다',
  HISTORICAL_INPUT_UNAVAILABLE: '랩서버 연동이 일시적으로 불가합니다',
  UPSTREAM_LAB_CONTRACT_ERROR: '랩서버 응답이 계약과 일치하지 않습니다',
  SIMULATION_INPUT_TEMPLATE_NOT_FOUND: '입력 템플릿을 찾을 수 없습니다',
  HISTORICAL_INPUT_MAPPING_REQUIRED: '과거 입력을 현재 계약으로 불러올 수 없습니다',
  HISTORICAL_INPUT_UPSTREAM_ERROR: '과거 입력 조회에 실패했습니다',
  INVALID_HISTORICAL_INPUT_RESPONSE: '과거 입력 응답이 올바르지 않습니다',
  HISTORICAL_INPUT_NOT_FOUND: '과거 입력을 찾을 수 없습니다',
  HISTORICAL_INPUT_CONFLICT: '현재 상태에서는 과거 입력을 불러올 수 없습니다',
  LEGACY_PARAMETER_MIGRATION_CONFLICT: '파라미터 이관 중 충돌이 발생했습니다',
  LEGACY_PARAMETER_MIGRATION_BLOCKED: '현재 상태에서는 파라미터 이관을 수행할 수 없습니다',
};

// 503 계열: 명세상 "일시적 업스트림 불가, 재시도 가능"을 의미하는 코드 집합.
const UPSTREAM_UNAVAILABLE_CODES = new Set([
  'LAB_PARAMETER_DICTIONARY_UNAVAILABLE',
  'LAB_SIMULATION_INPUT_TEMPLATE_UNAVAILABLE',
  'LAB_THERMODYNAMIC_DATABASE_UNAVAILABLE',
  'LAB_SIMULATION_PARAMETER_CONTRACT_UNAVAILABLE',
  'HISTORICAL_INPUT_UNAVAILABLE',
]);

const CONFLICT_CODES = new Set([
  'CONFLICT',
  'CHAT_SESSION_REQUIRED',
  'LAB_IDENTIFIER_MISSING',
  'HISTORICAL_INPUT_MAPPING_REQUIRED',
  'HISTORICAL_INPUT_CONFLICT',
  'LEGACY_PARAMETER_MIGRATION_CONFLICT',
  'LEGACY_PARAMETER_MIGRATION_BLOCKED',
]);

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
  missingAssetIds: 'Missing asset IDs',
  upstreamDetail: 'Upstream detail',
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
  if (code === 'FORBIDDEN' || code === 'EMAIL_VERIFICATION_REQUIRED' || status === 403) return 'permission';
  if (code === 'NOT_FOUND' || code === 'SIMULATION_INPUT_TEMPLATE_NOT_FOUND' || code === 'HISTORICAL_INPUT_NOT_FOUND' || status === 404) {
    return 'notFound';
  }
  if (code === 'VALIDATION_ERROR' || code === 'PAYLOAD_TOO_LARGE' || status === 422 || status === 413) return 'validation';
  if (CONFLICT_CODES.has(code) || status === 409) return 'conflict';
  if (
    code === 'UPSTREAM_LAB_ERROR'
    || code === 'UPSTREAM_REQUEST_ERROR'
    || code === 'UPSTREAM_LAB_CONTRACT_ERROR'
    || code === 'HISTORICAL_INPUT_UPSTREAM_ERROR'
    || code === 'INVALID_HISTORICAL_INPUT_RESPONSE'
    || UPSTREAM_UNAVAILABLE_CODES.has(code)
    || status === 502
    || status === 503
  ) {
    return 'upstream';
  }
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
  const invalidFields = details.invalidFields;
  if (!Array.isArray(invalidFields)) return [];
  return Array.from(new Set(
    invalidFields
      .filter((field): field is string => typeof field === 'string')
      .map(field => field.trim())
      .filter(Boolean),
  ));
}

function extractValidationErrors(details: Record<string, unknown> | null): ValidationErrorItem[] {
  if (!details || !Array.isArray(details.validationErrors)) return [];

  return details.validationErrors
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

export function isAmbiguousCreateError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (error instanceof SyntaxError) return true;
  if (error instanceof Error && error.name === 'TimeoutError') return true;

  const normalized = normalizeApiError(error);

  // LAB_*_UNAVAILABLE 계열(503)은 Lab 제출 전 단계의 확정 실패라 원격 리소스가 생성되지
  // 않았음이 보장된다 — 모호한 생성 실패로 취급하지 않는다.
  if (UPSTREAM_UNAVAILABLE_CODES.has(normalized.code)) {
    return false;
  }

  // category 는 이제 503 등 더 넓은 upstream 분류를 포함하므로, 생성 모호성 판정은
  // 기존 의미(응답 미수신 가능성이 있는 상태/코드)로 한정한다.
  return (
    normalized.status === 408
    || normalized.status === 502
    || normalized.status === 504
    || normalized.code === 'UPSTREAM_LAB_ERROR'
    || normalized.code === 'UPSTREAM_REQUEST_ERROR'
  );
}

export function formatApiError(error: unknown): string {
  const normalized = normalizeApiError(error);
  return `${normalized.code}: ${normalized.message}`;
}
