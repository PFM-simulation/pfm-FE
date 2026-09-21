import { authTokenStorage } from './authTokenStorage';
import { notifyAuthSessionChanged, notifyAuthSessionLost, resetAuthSessionLoss } from './authSessionEvents';

export const PFM_API_BASE_URL =
  getPfmApiBaseUrl();

interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

interface FastApiValidationItem {
  loc?: unknown;
  msg?: unknown;
  type?: unknown;
  input?: unknown;
  ctx?: unknown;
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
}

const REFRESH_TIMEOUT_MS = 10_000;
export const DEFAULT_API_RETRY_LIMIT = 2;

let authSessionGeneration = 0;
let refreshFlight: {
  promise: Promise<RefreshResponse>;
  controller: AbortController;
} | null = null;

const RETRYABLE_HTTP_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
const NON_RETRYABLE_HTTP_STATUSES = new Set([400, 401, 403, 404, 409, 422]);

export type ApiRetryDecisionReason =
  | 'server-policy'
  | 'http-status'
  | 'network-error'
  | 'timeout'
  | 'abort'
  | 'unknown';

export interface ApiRetryDecision {
  retryable: boolean;
  reason: ApiRetryDecisionReason;
  status?: number;
  code?: string;
}

export class ApiError extends Error {
  retryAfterMs?: number;
  retryAfterAt?: number;
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(status: number, body: ApiErrorBody) {
    super(body.error.message);
    this.name = 'ApiError';
    this.code = body.error.code;
    this.status = status;
    this.details = body.error.details;
  }
}

// ── PFM token storage adapter helpers ──

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function readRetryableFlag(error: unknown): boolean | null {
  if (error instanceof ApiError && typeof error.details?.retryable === 'boolean') {
    return error.details.retryable;
  }

  if (isRecord(error) && isRecord(error.details) && typeof error.details.retryable === 'boolean') {
    return error.details.retryable;
  }

  return null;
}

function readErrorStatus(error: unknown): number | undefined {
  if (error instanceof ApiError) return error.status;
  if (isRecord(error) && typeof error.status === 'number') return error.status;
  return undefined;
}

function readErrorCode(error: unknown): string | undefined {
  if (error instanceof ApiError) return error.code;
  if (isRecord(error) && typeof error.code === 'string') return error.code;
  return undefined;
}

function readErrorName(error: unknown): string | undefined {
  if (error instanceof Error) return error.name;
  if (isRecord(error) && typeof error.name === 'string') return error.name;
  return undefined;
}

function isNamedError(error: unknown, name: string): boolean {
  return readErrorName(error) === name;
}

export function getApiRetryDecision(error: unknown): ApiRetryDecision {
  if (isNamedError(error, 'AbortError')) {
    return { retryable: false, reason: 'abort' };
  }
  const retryableFlag = readRetryableFlag(error);
  if (retryableFlag !== null) {
    return {
      retryable: retryableFlag,
      reason: 'server-policy',
      status: readErrorStatus(error),
      code: readErrorCode(error),
    };
  }

  if (isNamedError(error, 'TimeoutError')) {
    return { retryable: true, reason: 'timeout' };
  }

  if (error instanceof TypeError) {
    return { retryable: true, reason: 'network-error' };
  }

  const status = readErrorStatus(error);
  if (typeof status === 'number') {
    if (RETRYABLE_HTTP_STATUSES.has(status)) {
      return {
        retryable: true,
        reason: 'http-status',
        status,
        code: readErrorCode(error),
      };
    }
    if (NON_RETRYABLE_HTTP_STATUSES.has(status)) {
      return {
        retryable: false,
        reason: 'http-status',
        status,
        code: readErrorCode(error),
      };
    }
  }

  return {
    retryable: false,
    reason: 'unknown',
    status,
    code: readErrorCode(error),
  };
}

export function isRetryableApiError(error: unknown): boolean {
  return getApiRetryDecision(error).retryable;
}

export function shouldRetryApiRequest(
  failureCount: number,
  error: unknown,
  maxRetries = DEFAULT_API_RETRY_LIMIT,
): boolean {
  return failureCount < maxRetries && isRetryableApiError(error);
}

function readAccessToken(): string | null {
  return authTokenStorage.readAccessToken();
}

function readRefreshToken(): string | null {
  return authTokenStorage.readRefreshToken();
}

function writeTokens(accessToken: string, refreshToken: string) {
  if (typeof window === 'undefined') return;
  resetAuthSessionLoss();
  authTokenStorage.writeTokens({ accessToken, refreshToken });
  scheduleProactiveRefresh();
}

/**
 * Explicit credential replacement/removal is a session boundary. Abort the
 * previous session's refresh and make any response that still arrives unable
 * to write credentials back into storage.
 */
export function invalidateAuthRefreshSession(): void {
  authSessionGeneration += 1;
  notifyAuthSessionChanged();
  const staleFlight = refreshFlight;
  refreshFlight = null;
  staleFlight?.controller.abort(new DOMException('Auth session changed', 'AbortError'));
}

function assertCurrentRefreshSession(generation: number, refreshToken: string): void {
  if (
    generation !== authSessionGeneration
    || readRefreshToken() !== refreshToken
  ) {
    throw new DOMException('Auth session changed', 'AbortError');
  }
}

function dropTokens(reason: 'missing-refresh-token' | 'refresh-rejected' | 'unauthorized-after-refresh') {
  if (typeof window === 'undefined') return;
  invalidateAuthRefreshSession();
  authTokenStorage.clearTokens();
  cancelProactiveRefresh();
  notifyAuthSessionLost(reason);
}

// ── Proactive refresh ──
// JWT exp 클레임을 보고 만료 직전에 미리 /auth/refresh 를 호출.
// 명세상 expiresIn 기본 3600s 라 시간 단위로 한 번만 도는 가벼운 타이머.
// 401 → refresh → retry 의 reactive 경로는 그대로 두고, 사용자가 보는 hiccup 만 줄인다.

const REFRESH_LEAD_MS = 60_000; // 만료 60s 전 미리 갱신
const REFRESH_RETRY_MS = 30_000;
let refreshScheduleTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleProactiveRefreshRetry(): void {
  if (typeof window === 'undefined' || !readRefreshToken()) return;
  if (refreshScheduleTimer) clearTimeout(refreshScheduleTimer);

  refreshScheduleTimer = setTimeout(async () => {
    refreshScheduleTimer = null;
    try {
      await refreshAccessToken();
    } catch (error) {
      if (!isNamedError(error, 'AbortError')) scheduleProactiveRefreshRetry();
    }
  }, REFRESH_RETRY_MS);
}

function decodeJwtExp(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    // base64url → base64
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '==='.slice((b64.length + 3) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

export function scheduleProactiveRefresh(): void {
  if (typeof window === 'undefined') return;
  if (refreshScheduleTimer) {
    clearTimeout(refreshScheduleTimer);
    refreshScheduleTimer = null;
  }
  const token = readAccessToken();
  if (!token) return;
  const exp = decodeJwtExp(token);
  if (!exp) return;

  const delayMs = exp * 1000 - Date.now() - REFRESH_LEAD_MS;
  if (delayMs <= 0) {
    // 이미 만료되었거나 lead window 내. 즉시 갱신 시도.
    refreshAccessToken()
      .then(() => scheduleProactiveRefresh())
      .catch((error: unknown) => {
        if (!isNamedError(error, 'AbortError')) scheduleProactiveRefreshRetry();
      });
    return;
  }

  refreshScheduleTimer = setTimeout(async () => {
    refreshScheduleTimer = null;
    try {
      await refreshAccessToken();
      // refreshAccessToken → writeTokens → scheduleProactiveRefresh 가 자동 재예약
    } catch (error) {
      if (!isNamedError(error, 'AbortError')) scheduleProactiveRefreshRetry();
    }
  }, delayMs);
}

export function cancelProactiveRefresh(): void {
  if (refreshScheduleTimer) {
    clearTimeout(refreshScheduleTimer);
    refreshScheduleTimer = null;
  }
}

// 모듈 로드 시점 (브라우저) 에 저장된 토큰이 있으면 자동 스케줄.
// 새로고침/탭 복원 후에도 별도 부트스트랩 없이 동작.
if (typeof window !== 'undefined') {
  scheduleProactiveRefresh();
}

// ── refresh single-flight ──

export interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

function createRequestSignal(
  signal: AbortSignal | null | undefined,
  timeoutMs: number | null | undefined,
): { signal?: AbortSignal; cleanup: () => void } {
  if (!timeoutMs || timeoutMs <= 0) {
    return { signal: signal ?? undefined, cleanup: () => {} };
  }

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const abortFromSignal = () => {
    controller.abort(signal?.reason);
  };

  if (signal?.aborted) {
    abortFromSignal();
  } else {
    signal?.addEventListener('abort', abortFromSignal, { once: true });
  }

  timer = setTimeout(() => {
    controller.abort(new DOMException('Request timed out', 'TimeoutError'));
  }, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener('abort', abortFromSignal);
    },
  };
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs?: number,
): Promise<Response> {
  const requestSignal = createRequestSignal(init.signal, timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      signal: requestSignal.signal,
    });
  } finally {
    requestSignal.cleanup();
  }
}

export async function refreshAccessToken(): Promise<RefreshResponse> {
  if (refreshFlight) return refreshFlight.promise;

  const refreshToken = readRefreshToken();
  if (!refreshToken) {
    dropTokens('missing-refresh-token');
    throw new ApiError(401, {
      error: { code: 'UNAUTHORIZED', message: 'no refresh token' },
    });
  }

  const generation = authSessionGeneration;
  const controller = new AbortController();
  const promise: Promise<RefreshResponse> = (async () => {
    try {
      // 다른 /api/v1 호출과 동일한 same-origin proxy를 사용한다.
      // refresh만 backend로 직행하면 cross-origin 실패로 조용히 로그아웃될 수 있다.
      const res = await fetchWithTimeout(toApiUrl('/api/v1/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal,
      }, REFRESH_TIMEOUT_MS);
      assertCurrentRefreshSession(generation, refreshToken);

      if (!res.ok) {
        let body: ApiErrorBody;
        try {
          body = await res.json();
        } catch {
          body = {
            error: { code: 'UNAUTHORIZED', message: 'refresh failed' },
          };
        }
        if (!body || typeof body !== 'object' || !(body as ApiErrorBody).error) {
          body = {
            error: {
              code: 'UNAUTHORIZED',
              message: 'refresh failed',
              details: body as unknown as Record<string, unknown>,
            },
          };
        }
        assertCurrentRefreshSession(generation, refreshToken);
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          dropTokens('refresh-rejected');
        }
        throw new ApiError(res.status, body);
      }

      const data = (await res.json()) as RefreshResponse;
      assertCurrentRefreshSession(generation, refreshToken);
      writeTokens(data.accessToken, data.refreshToken);
      return data;
    } finally {
      if (refreshFlight?.promise === promise) {
        refreshFlight = null;
      }
    }
  })();

  refreshFlight = { promise, controller };
  return promise;
}

// ── core fetch ──

function isBrowserRuntime(): boolean {
  return typeof window !== 'undefined';
}

function normalizeApiBaseUrl(value: string): string {
  return value
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api\/v1$/i, '');
}

function shouldUseSameOriginApiProxy(pathOrUrl: string): boolean {
  if (!isBrowserRuntime() || /^https?:\/\//i.test(pathOrUrl)) return false;
  const path = pathOrUrl.split('?')[0];

  return path.startsWith('/api/v1/');
}

function toApiUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  if (shouldUseSameOriginApiProxy(pathOrUrl)) return pathOrUrl;

  return `${getRequiredPfmApiBaseUrl()}${pathOrUrl}`;
}

function toApiPath(pathOrUrl: string): string {
  if (!/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl.split('?')[0];
  }
  try {
    return new URL(pathOrUrl).pathname;
  } catch {
    return pathOrUrl;
  }
}

export function getAuthHeaders(token: string | null = readAccessToken()): Record<string, string> {
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}

export function getPfmApiBaseUrl(): string {
  // Support the migration guide's NEXT_PUBLIC_PFM_API_BASE_URL while keeping the
  // existing NEXT_PUBLIC_PFM_API_URL deployment name.
  const apiBaseUrl =
    process.env.NEXT_PUBLIC_PFM_API_URL ||
    process.env.NEXT_PUBLIC_PFM_API_BASE_URL ||
    '';

  return normalizeApiBaseUrl(apiBaseUrl);
}

export function getRequiredPfmApiBaseUrl(): string {
  const apiBaseUrl = getPfmApiBaseUrl();
  if (apiBaseUrl) return apiBaseUrl;

  throw new ApiError(500, {
    error: {
      code: 'CONFIGURATION_ERROR',
      message:
        'PFM API base URL is not configured. Set NEXT_PUBLIC_PFM_API_URL or NEXT_PUBLIC_PFM_API_BASE_URL for this deployment.',
    },
  });
}

async function doFetch(
  url: string,
  options: ApiRequestOptions,
  token: string | null,
): Promise<Response> {
  const { timeoutMs, ...fetchOptions } = options;
  const headers = new Headers(options.headers);
  const hasFormDataBody =
    typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!headers.has('Content-Type') && !hasFormDataBody) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetchWithTimeout(url, { ...fetchOptions, headers }, timeoutMs);
}

function applyNewAccessTokenHeader(
  res: Response,
  generation: number,
  requestAccessToken: string | null,
) {
  // A response may rotate only the token that this client actually sourced
  // from the active session. This deliberately rejects rotation headers on
  // tokenless/best-effort requests such as logout after local credentials were
  // already cleared.
  if (typeof window === 'undefined' || !requestAccessToken) return;
  if (
    generation !== authSessionGeneration
    || readAccessToken() !== requestAccessToken
  ) return;
  const newToken = res.headers.get('X-New-Access-Token');
  if (newToken) {
    authTokenStorage.writeAccessToken(newToken);
    scheduleProactiveRefresh();
  }
}

const NO_REFRESH_PATHS = new Set([
  '/api/v1/auth/refresh',
  '/api/v1/auth/login',
]);

export async function authFetch(
  path: string,
  options: ApiRequestOptions = {},
  config: { refreshOnUnauthorized?: boolean } = {},
): Promise<Response> {
  const url = toApiUrl(path);
  const apiPath = toApiPath(path);
  const shouldRefresh =
    config.refreshOnUnauthorized !== false && !NO_REFRESH_PATHS.has(apiPath);

  const generation = authSessionGeneration;
  let requestAccessToken = readAccessToken();
  let res = await doFetch(url, options, requestAccessToken);
  if (generation !== authSessionGeneration) {
    throw new DOMException('Auth session changed', 'AbortError');
  }
  applyNewAccessTokenHeader(res, generation, requestAccessToken);

  if (res.status === 401 && shouldRefresh) {
    try {
      const refreshed = await refreshAccessToken();
      requestAccessToken = refreshed.accessToken;
      res = await doFetch(url, options, requestAccessToken);
      if (generation !== authSessionGeneration) {
        throw new DOMException('Auth session changed', 'AbortError');
      }
      applyNewAccessTokenHeader(res, generation, requestAccessToken);
      if (res.status === 401) {
        if (readAccessToken() === requestAccessToken) {
          dropTokens('unauthorized-after-refresh');
        } else {
          throw new DOMException('Auth credentials changed', 'AbortError');
        }
      }
    } catch (error) {
      if (generation !== authSessionGeneration) {
        throw new DOMException('Auth session changed', 'AbortError');
      }
      // A retryable refresh failure is not proof that the session is invalid.
      // Preserve credentials and surface that failure instead of logging out.
      if (
        !(error instanceof ApiError)
        || (error.status !== 400 && error.status !== 401 && error.status !== 403)
      ) {
        throw error;
      }
    }
  }

  return res;
}

async function readErrorBody(res: Response): Promise<ApiErrorBody> {
  let parsed: unknown = null;
  try {
    const text = await res.text();
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  const parsedRecord = isRecord(parsed) ? parsed : null;
  const errorRecord = parsedRecord && isRecord(parsedRecord.error)
    ? parsedRecord.error
    : null;
  const serverMessage = [
    errorRecord?.message,
    parsedRecord?.message,
    parsedRecord?.Message,
    typeof parsedRecord?.detail === 'string' ? parsedRecord.detail : null,
  ].find((value): value is string => (
    typeof value === 'string' && value.trim().length > 0
  ))?.trim();

  if (
    errorRecord
    && typeof errorRecord.message === 'string'
    && errorRecord.message.trim().length > 0
  ) {
    return {
      error: {
        code: typeof errorRecord.code === 'string' && errorRecord.code.trim()
          ? errorRecord.code
          : 'UNKNOWN_ERROR',
        message: errorRecord.message.trim(),
        details: isRecord(errorRecord.details) ? errorRecord.details : undefined,
      },
    };
  }

  if (res.status === 422 && parsedRecord && 'detail' in parsedRecord) {
    const validationError = createValidationErrorBodyFromFastApiDetail(parsedRecord.detail);
    if (serverMessage) validationError.error.message = serverMessage;
    return validationError;
  }

  return {
    error: {
      code: typeof parsedRecord?.code === 'string' && parsedRecord.code.trim()
        ? parsedRecord.code
        : 'UNKNOWN_ERROR',
      message: serverMessage || `요청 실패 (HTTP ${res.status})`,
      details: parsedRecord ?? undefined,
    },
  };
}

export async function createApiErrorFromResponse(res: Response): Promise<ApiError> {
  const error = new ApiError(res.status, await readErrorBody(res));
  const retryAfter = res.headers.get('Retry-After');
  if (retryAfter) {
    const value = retryAfter.trim();
    const delay = /^\d+$/.test(value) ? Number(value) * 1000
      : /^[A-Za-z]{3,9}(?:,|\s)/.test(value) ? Date.parse(value) - Date.now() : NaN;
    if (Number.isFinite(delay)) {
      error.retryAfterMs = Math.max(0, delay);
      error.retryAfterAt = Date.now() + error.retryAfterMs;
    }
  }
  return error;
}

function createValidationErrorBodyFromFastApiDetail(detail: unknown): ApiErrorBody {
  const validationItems = Array.isArray(detail)
    ? detail
        .filter((item): item is FastApiValidationItem => !!item && typeof item === 'object')
        .map(normalizeFastApiValidationItem)
    : [];
  const invalidFields = Array.from(new Set(
    validationItems
      .map(item => item.field)
      .filter(field => field !== 'unknown'),
  ));

  return {
    error: {
      code: 'VALIDATION_ERROR',
      message: '요청 입력값을 확인해 주세요.',
      details: {
        source: 'fastapi',
        invalidFields,
        validationErrors: validationItems,
      },
    },
  };
}

function normalizeFastApiValidationItem(item: FastApiValidationItem) {
  const sourceField = formatFastApiLocation(item.loc);
  const ctx = item.ctx && typeof item.ctx === 'object'
    ? item.ctx as Record<string, unknown>
    : {};

  return {
    field: formatFastApiField(sourceField),
    sourceField,
    reason: typeof item.type === 'string' ? item.type : undefined,
    message: typeof item.msg === 'string' ? item.msg : 'Validation failed',
    actual: item.input,
    minimum: ctx.ge ?? ctx.gt,
    maximum: ctx.le ?? ctx.lt,
  };
}

function formatFastApiLocation(loc: unknown): string {
  if (!Array.isArray(loc)) return 'unknown';

  const segments = loc
    .map(segment => String(segment))
    .filter(Boolean);

  return segments.length > 0 ? segments.join('.') : 'unknown';
}

function formatFastApiField(sourceField: string): string {
  const rawSegments = sourceField
    .split('.')
    .filter(segment => segment && segment !== 'body' && segment !== 'query' && segment !== 'path');

  // snake_case→camelCase 변환은 DTO 필드명에만 적용한다. `parameters` 이후 segment 는
  // Lab 카탈로그 파라미터 키(예: NUCL_BAN_RADIUS)라 원형을 보존해야 한다.
  let isCatalogParameterScope = false;
  const segments = rawSegments.map(segment => {
    if (isCatalogParameterScope) return segment;
    if (segment === 'parameters') {
      isCatalogParameterScope = true;
      return segment;
    }
    return segment.replace(/_([a-zA-Z0-9])/g, (_, character: string) => (
      character.toUpperCase()
    ));
  });

  return segments.length > 0 ? segments.join('.') : sourceField || 'unknown';
}

export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const res = await authFetch(path, options);

  if (!res.ok) {
    throw await createApiErrorFromResponse(res);
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  if (!text) return undefined as T;
  const parsed: unknown = JSON.parse(text);
  return parsed as T;
}

export async function publicApiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const res = await doFetch(toApiUrl(path), options, null);

  if (!res.ok) {
    const body = await readErrorBody(res);
    throw new ApiError(res.status, body);
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  if (!text) return undefined as T;
  const parsed: unknown = JSON.parse(text);
  return parsed as T;
}
