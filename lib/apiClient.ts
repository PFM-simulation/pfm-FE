const API_BASE_URL = process.env.NEXT_PUBLIC_PFM_API_URL || '';

interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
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
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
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

async function doFetch(
  url: string,
  options: RequestInit,
  token: string | null,
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return fetch(url, { ...options, headers });
}

function applyNewAccessTokenHeader(res: Response) {
  if (typeof window === 'undefined') return;
  const newToken = res.headers.get('X-New-Access-Token');
  if (newToken) {
    sessionStorage.setItem('access_token', newToken);
  }
}

const NO_REFRESH_PATHS = new Set([
  '/api/v1/auth/refresh',
  '/api/v1/auth/login',
]);

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const token = readAccessToken();
  let res = await doFetch(url, options, token);

  applyNewAccessTokenHeader(res);

  if (res.status === 401 && !NO_REFRESH_PATHS.has(path)) {
    try {
      const refreshed = await refreshAccessToken();
      res = await doFetch(url, options, refreshed.accessToken);
      applyNewAccessTokenHeader(res);
    } catch {
      // refresh 실패: 원본 401을 그대로 throw
    }
  }

  if (!res.ok) {
    let body: ApiErrorBody;
    try {
      body = await res.json();
    } catch {
      body = {
        error: {
          code: 'UNKNOWN_ERROR',
          message: `요청 실패 (HTTP ${res.status})`,
        },
      };
    }
    if (!body || typeof body !== 'object' || !(body as ApiErrorBody).error) {
      body = {
        error: {
          code: 'UNKNOWN_ERROR',
          message: `요청 실패 (HTTP ${res.status})`,
          details: body as unknown as Record<string, unknown>,
        },
      };
    }
    throw new ApiError(res.status, body);
  }

  return res.json() as Promise<T>;
}
