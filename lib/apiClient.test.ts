import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  DEFAULT_API_RETRY_LIMIT,
  apiRequest,
  getApiRetryDecision,
  getPfmApiBaseUrl,
  isRetryableApiError,
  publicApiRequest,
  shouldRetryApiRequest,
} from './apiClient';

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}

function fetchMock() {
  return vi.mocked(global.fetch);
}

describe('apiClient auth flow', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.example.com');
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stores X-New-Access-Token response headers', async () => {
    sessionStorage.setItem('access_token', 'old-access');
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        { ok: true },
        {
          status: 200,
          headers: { 'X-New-Access-Token': 'new-access' },
        },
      ),
    );

    await expect(apiRequest('/api/v1/protected')).resolves.toEqual({ ok: true });

    expect(fetchMock().mock.calls[0][0]).toBe('/api/v1/protected');
    expect(sessionStorage.getItem('access_token')).toBe('new-access');
  });

  it('sends public API requests without the stored access token', async () => {
    sessionStorage.setItem('access_token', 'old-access');
    fetchMock().mockResolvedValueOnce(jsonResponse({ accepted: true }, { status: 202 }));

    await expect(publicApiRequest('/api/v1/auth/password-reset-codes', {
      method: 'POST',
      body: JSON.stringify({
        userId: 'hong-user',
        email: 'hong@example.com',
      }),
    })).resolves.toEqual({ accepted: true });

    const requestInit = fetchMock().mock.calls[0][1] as RequestInit;
    const headers = requestInit.headers as Headers;
    expect(fetchMock().mock.calls[0][0]).toBe('/api/v1/auth/password-reset-codes');
    expect(headers.get('Authorization')).toBeNull();
  });

  it('refreshes once on protected 401 and retries with the new access token', async () => {
    sessionStorage.setItem('access_token', 'old-access');
    sessionStorage.setItem('refresh_token', 'refresh-1');
    fetchMock()
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'UNAUTHORIZED', message: 'expired' } },
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            accessToken: 'access-2',
            refreshToken: 'refresh-2',
            tokenType: 'Bearer',
            expiresIn: 3600,
          },
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ ok: true }, { status: 200 }));

    await expect(apiRequest('/api/v1/protected')).resolves.toEqual({ ok: true });

    const retryInit = fetchMock().mock.calls[2][1] as RequestInit;
    expect((retryInit.headers as Headers).get('Authorization')).toBe('Bearer access-2');
    expect(sessionStorage.getItem('access_token')).toBe('access-2');
    expect(sessionStorage.getItem('refresh_token')).toBe('refresh-2');
  });

  it('drops tokens when refresh fails', async () => {
    sessionStorage.setItem('access_token', 'old-access');
    sessionStorage.setItem('refresh_token', 'bad-refresh');
    fetchMock()
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'UNAUTHORIZED', message: 'expired' } },
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'UNAUTHORIZED', message: 'refresh failed' } },
          { status: 401 },
        ),
      );

    await expect(apiRequest('/api/v1/protected')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('refresh_token')).toBeNull();
  });

  it('keeps browser API requests on the same-origin proxy when the backend base is missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PFM_API_BASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PFM_LLM_URL', 'https://llm.example.com');
    fetchMock().mockResolvedValueOnce(jsonResponse({ ok: true }));

    await expect(apiRequest('/api/v1/auth/login')).resolves.toEqual({ ok: true });
    expect(fetchMock().mock.calls[0][0]).toBe('/api/v1/auth/login');
  });

  it('does not treat the LLM worker URL as a PFM backend origin', () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PFM_API_BASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PFM_LLM_URL', 'https://llm.example.com///');

    expect(getPfmApiBaseUrl()).toBe('');
  });

  it('prefers the canonical PFM API URL and ignores the LLM worker URL', () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://canonical-pfm.example.com///');
    vi.stubEnv('NEXT_PUBLIC_PFM_API_BASE_URL', 'https://api-base.example.com///');
    vi.stubEnv('NEXT_PUBLIC_PFM_LLM_URL', 'https://legacy-pfm.example.com///');

    expect(getPfmApiBaseUrl()).toBe('https://canonical-pfm.example.com');
  });

  it('normalizes an accidental /api/v1 suffix from the configured API base URL', () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.example.com/api/v1/');

    expect(getPfmApiBaseUrl()).toBe('https://pfm.example.com');
  });

  it('uses the same-origin proxy for browser CMS requests', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse({ items: [] }, { status: 200 }));

    await expect(publicApiRequest('/api/v1/cms/pages')).resolves.toEqual({ items: [] });

    expect(fetchMock().mock.calls[0][0]).toBe('/api/v1/cms/pages');
  });

  it('uses the exact same-origin backend path for simulation execution requests', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse({ jobId: 'job-1' }, { status: 201 }));
    const body = JSON.stringify({ title: 'Run 1', autoVisualization: false });

    await expect(apiRequest('/api/v1/simulations/sim-1/jobs', {
      method: 'POST',
      body,
    })).resolves.toEqual({ jobId: 'job-1' });

    expect(fetchMock()).toHaveBeenCalledWith(
      '/api/v1/simulations/sim-1/jobs',
      expect.objectContaining({ method: 'POST', body }),
    );
  });

  it('supports the migration guide API base URL env name', () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PFM_API_BASE_URL', 'https://api-base.example.com///');
    vi.stubEnv('NEXT_PUBLIC_PFM_LLM_URL', '');

    expect(getPfmApiBaseUrl()).toBe('https://api-base.example.com');
  });

  it('normalizes FastAPI validation detail responses into API validation errors', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          detail: [
            {
              loc: ['body', 'auto_visualization'],
              msg: 'Input should be greater than or equal to 0',
              type: 'greater_than_equal',
              input: -10,
              ctx: { ge: 0 },
            },
          ],
        },
        { status: 422 },
      ),
    );

    await expect(apiRequest('/api/v1/simulations/sim-1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 422,
      details: {
        source: 'fastapi',
        invalidFields: ['autoVisualization'],
        validationErrors: [
          {
            field: 'autoVisualization',
            sourceField: 'body.auto_visualization',
            reason: 'greater_than_equal',
            message: 'Input should be greater than or equal to 0',
            actual: -10,
            minimum: 0,
          },
        ],
      },
    });
  });

  it('preserves exact catalog keys in FastAPI validation paths', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          detail: [
            {
              loc: ['body', 'parameters', 'NUCL_BAN_RADIUS'],
              msg: 'Invalid nucleation ban radius',
              type: 'value_error',
              input: -1,
            },
            {
              loc: ['body', 'parameters', 'Vm_AL'],
              msg: 'Invalid first Al molar volume',
              type: 'value_error',
            },
            {
              loc: ['body', 'parameters', 'VM_Al'],
              msg: 'Invalid second Al molar volume',
              type: 'value_error',
            },
          ],
        },
        { status: 422 },
      ),
    );

    await expect(apiRequest('/api/v1/simulations/sim-1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 422,
      details: {
        invalidFields: [
          'parameters.NUCL_BAN_RADIUS',
          'parameters.Vm_AL',
          'parameters.VM_Al',
        ],
        validationErrors: [
          { field: 'parameters.NUCL_BAN_RADIUS' },
          { field: 'parameters.Vm_AL' },
          { field: 'parameters.VM_Al' },
        ],
      },
    });
  });

  it('aborts requests when an opt-in timeout elapses', async () => {
    vi.useFakeTimers();
    fetchMock().mockImplementationOnce((_input, init) => new Promise((_resolve, reject) => {
      const signal = init?.signal as AbortSignal;
      signal.addEventListener('abort', () => reject(signal.reason));
    }));

    const request = apiRequest('/api/v1/slow', { timeoutMs: 10 });
    const expectation = expect(request).rejects.toMatchObject({ name: 'TimeoutError' });
    await vi.advanceTimersByTimeAsync(10);

    await expectation;
  });

  it('keeps the original 401 response path when refresh times out', async () => {
    vi.useFakeTimers();
    sessionStorage.setItem('access_token', 'old-access');
    sessionStorage.setItem('refresh_token', 'slow-refresh');
    fetchMock()
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'UNAUTHORIZED', message: 'expired' } },
          { status: 401 },
        ),
      )
      .mockImplementationOnce((_input, init) => new Promise((_resolve, reject) => {
        const signal = init?.signal as AbortSignal;
        signal.addEventListener('abort', () => reject(signal.reason));
      }));

    const request = apiRequest('/api/v1/protected');
    const expectation = expect(request).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });
    await vi.advanceTimersByTimeAsync(10_000);

    await expectation;
    expect(fetchMock()).toHaveBeenCalledTimes(2);
  });
});

describe('apiClient retry policy', () => {
  it('uses backend retryable details as the highest-priority policy', () => {
    const retryableError = new ApiError(502, {
      error: {
        code: 'UPSTREAM_LAB_ERROR',
        message: 'temporary upstream failure',
        details: { retryable: true },
      },
    });
    const nonRetryableError = new ApiError(503, {
      error: {
        code: 'UPSTREAM_LAB_ERROR',
        message: 'explicitly final failure',
        details: { retryable: false },
      },
    });

    expect(getApiRetryDecision(retryableError)).toMatchObject({
      retryable: true,
      reason: 'server-policy',
      status: 502,
      code: 'UPSTREAM_LAB_ERROR',
    });
    expect(getApiRetryDecision(nonRetryableError)).toMatchObject({
      retryable: false,
      reason: 'server-policy',
      status: 503,
    });
  });

  it('classifies transient network and 5xx responses as retryable', () => {
    expect(isRetryableApiError(new TypeError('Failed to fetch'))).toBe(true);
    expect(getApiRetryDecision(new TypeError('Failed to fetch')).reason).toBe('network-error');
    expect(isRetryableApiError(new ApiError(503, {
      error: { code: 'UNKNOWN_ERROR', message: 'unavailable' },
    }))).toBe(true);
    expect(isRetryableApiError(new ApiError(504, {
      error: { code: 'UNKNOWN_ERROR', message: 'gateway timeout' },
    }))).toBe(true);
  });

  it('does not retry validation, auth, permission, conflict, or caller abort errors', () => {
    expect(isRetryableApiError(new ApiError(401, {
      error: { code: 'UNAUTHORIZED', message: 'expired' },
    }))).toBe(false);
    expect(isRetryableApiError(new ApiError(403, {
      error: { code: 'FORBIDDEN', message: 'forbidden' },
    }))).toBe(false);
    expect(isRetryableApiError(new ApiError(409, {
      error: { code: 'CONFLICT', message: 'conflict' },
    }))).toBe(false);
    expect(isRetryableApiError(new ApiError(422, {
      error: { code: 'VALIDATION_ERROR', message: 'invalid' },
    }))).toBe(false);
    expect(getApiRetryDecision(new DOMException('cancelled', 'AbortError'))).toMatchObject({
      retryable: false,
      reason: 'abort',
    });
  });

  it('treats opt-in request timeout as retryable but caps query retries', () => {
    const timeoutError = new DOMException('Request timed out', 'TimeoutError');

    expect(getApiRetryDecision(timeoutError)).toMatchObject({
      retryable: true,
      reason: 'timeout',
    });
    expect(shouldRetryApiRequest(0, timeoutError)).toBe(true);
    expect(shouldRetryApiRequest(DEFAULT_API_RETRY_LIMIT, timeoutError)).toBe(false);
    expect(shouldRetryApiRequest(0, new ApiError(404, {
      error: { code: 'NOT_FOUND', message: 'missing' },
    }))).toBe(false);
  });
});
