import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from './apiClient';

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
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.example.com');
    global.fetch = vi.fn();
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

    expect(fetchMock().mock.calls[0][0]).toBe('https://pfm.example.com/api/v1/protected');
    expect(sessionStorage.getItem('access_token')).toBe('new-access');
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

  it('fails with a configuration error instead of calling the frontend origin when the API base URL is missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PFM_LLM_URL', '');

    await expect(apiRequest('/api/v1/auth/login')).rejects.toMatchObject({
      code: 'CONFIGURATION_ERROR',
      status: 500,
    });
    expect(fetchMock()).not.toHaveBeenCalled();
  });

  it('normalizes FastAPI validation detail responses into API validation errors', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          detail: [
            {
              loc: ['body', 'parameters', 'coolingRate'],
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
        invalidFields: ['parameters.coolingRate'],
        validationErrors: [
          {
            field: 'parameters.coolingRate',
            sourceField: 'body.parameters.coolingRate',
            reason: 'greater_than_equal',
            message: 'Input should be greater than or equal to 0',
            actual: -10,
            minimum: 0,
          },
        ],
      },
    });
  });
});
