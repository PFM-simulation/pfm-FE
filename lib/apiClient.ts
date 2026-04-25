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
}

function dropTokens() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem('access_token');
  sessionStorage.removeItem('refresh_token');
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
