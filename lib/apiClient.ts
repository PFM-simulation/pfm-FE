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

export class ApiError extends Error {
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

// ── Token storage helpers (sessionStorage) ──

function readAccessToken(): string | null {
  return typeof window !== 'undefined'
    ? sessionStorage.getItem('access_token')
    : null;
}

function readRefreshToken(): string | null {
  return typeof window !== 'undefined'
    ? sessionStorage.getItem('refresh_token')
    : null;
}

function writeTokens(accessToken: string, refreshToken: string) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem('access_token', accessToken);
  sessionStorage.setItem('refresh_token', refreshToken);
  scheduleProactiveRefresh();
}

function dropTokens() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem('access_token');
  sessionStorage.removeItem('refresh_token');
  cancelProactiveRefresh();
}

// ── Proactive refresh ──
// JWT exp 클레임을 보고 만료 직전에 미리 /auth/refresh 를 호출.
// 명세상 expiresIn 기본 3600s 라 시간 단위로 한 번만 도는 가벼운 타이머.
// 401 → refresh → retry 의 reactive 경로는 그대로 두고, 사용자가 보는 hiccup 만 줄인다.

const REFRESH_LEAD_MS = 60_000; // 만료 60s 전 미리 갱신
let refreshScheduleTimer: ReturnType<typeof setTimeout> | null = null;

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
      .catch(() => {});
    return;
  }

  refreshScheduleTimer = setTimeout(async () => {
    refreshScheduleTimer = null;
    try {
      await refreshAccessToken();
      // refreshAccessToken → writeTokens → scheduleProactiveRefresh 가 자동 재예약
    } catch {
      // 실패해도 다음 보호된 호출이 401 → reactive refresh 로 처리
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

let refreshInFlight: Promise<RefreshResponse> | null = null;

export async function refreshAccessToken(): Promise<RefreshResponse> {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = readRefreshToken();
  if (!refreshToken) {
    throw new ApiError(401, {
      error: { code: 'UNAUTHORIZED', message: 'no refresh token' },
    });
  }

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${getRequiredPfmApiBaseUrl()}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        dropTokens();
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
        throw new ApiError(res.status, body);
      }

      const data = (await res.json()) as RefreshResponse;
      writeTokens(data.accessToken, data.refreshToken);
      return data;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

// ── core fetch ──

function toApiUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;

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
  return (
    process.env.NEXT_PUBLIC_PFM_API_URL ||
    process.env.NEXT_PUBLIC_PFM_LLM_URL ||
    ''
  ).replace(/\/+$/, '');
}

export function getRequiredPfmApiBaseUrl(): string {
  const apiBaseUrl = getPfmApiBaseUrl();
  if (apiBaseUrl) return apiBaseUrl;

  throw new ApiError(500, {
    error: {
      code: 'CONFIGURATION_ERROR',
      message:
        'PFM API base URL is not configured. Set NEXT_PUBLIC_PFM_API_URL for this deployment.',
    },
  });
}

async function doFetch(
  url: string,
  options: RequestInit,
  token: string | null,
): Promise<Response> {
  const headers = new Headers(options.headers);
  const hasFormDataBody =
    typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!headers.has('Content-Type') && !hasFormDataBody) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...options, headers });
}

function applyNewAccessTokenHeader(res: Response) {
  if (typeof window === 'undefined') return;
  const newToken = res.headers.get('X-New-Access-Token');
  if (newToken) {
    sessionStorage.setItem('access_token', newToken);
    scheduleProactiveRefresh();
  }
}

const NO_REFRESH_PATHS = new Set([
  '/api/v1/auth/refresh',
  '/api/v1/auth/login',
]);

export async function authFetch(
  path: string,
  options: RequestInit = {},
  config: { refreshOnUnauthorized?: boolean } = {},
): Promise<Response> {
  const url = toApiUrl(path);
  const apiPath = toApiPath(path);
  const shouldRefresh =
    config.refreshOnUnauthorized !== false && !NO_REFRESH_PATHS.has(apiPath);

  let res = await doFetch(url, options, readAccessToken());
  applyNewAccessTokenHeader(res);

  if (res.status === 401 && shouldRefresh) {
    try {
      const refreshed = await refreshAccessToken();
      res = await doFetch(url, options, refreshed.accessToken);
      applyNewAccessTokenHeader(res);
    } catch {
      // refresh failed: keep the original 401 response for the caller.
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

  if (parsed && typeof parsed === 'object' && 'error' in parsed) {
    return parsed as ApiErrorBody;
  }

  if (res.status === 422 && parsed && typeof parsed === 'object' && 'detail' in parsed) {
    return createValidationErrorBodyFromFastApiDetail((parsed as { detail?: unknown }).detail);
  }

  return {
    error: {
      code: 'UNKNOWN_ERROR',
      message: `요청 실패 (HTTP ${res.status})`,
      details:
        parsed && typeof parsed === 'object'
          ? (parsed as Record<string, unknown>)
          : undefined,
    },
  };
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
  const segments = sourceField
    .split('.')
    .filter(segment => segment && segment !== 'body' && segment !== 'query' && segment !== 'path');

  return segments.length > 0 ? segments.join('.') : sourceField || 'unknown';
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await authFetch(path, options);

  if (!res.ok) {
    const body = await readErrorBody(res);
    throw new ApiError(res.status, body);
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}
