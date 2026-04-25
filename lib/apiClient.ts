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

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${API_BASE_URL}${path}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  // Attach access token if available
  const token =
    typeof window !== 'undefined'
      ? sessionStorage.getItem('access_token')
      : null;
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });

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
