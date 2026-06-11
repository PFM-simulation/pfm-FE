import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type AuthUser, createAccountRequest, login } from './auth';

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}

describe('PFM auth helpers', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.example.com');
    global.fetch = vi.fn();
  });

  it('logs in with userId/password and stores the token pair', async () => {
    const user: AuthUser = {
      userId: 'user-uuid',
      loginId: 'test',
      name: 'Test User',
      role: 'user',
      status: 'active',
      organization: 'CMSL',
    };
    vi.mocked(global.fetch).mockResolvedValueOnce(
      jsonResponse(
        {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          tokenType: 'Bearer',
          expiresIn: 3600,
          user,
        },
        { status: 200 },
      ),
    );

    await expect(login({ userId: 'test', password: 'testtest' })).resolves.toMatchObject({
      user: { loginId: 'test' },
    });

    const requestInit = vi.mocked(global.fetch).mock.calls[0][1] as RequestInit;
    expect(vi.mocked(global.fetch).mock.calls[0][0]).toBe('https://pfm.example.com/api/v1/auth/login');
    expect(JSON.parse(requestInit.body as string)).toEqual({
      userId: 'test',
      password: 'testtest',
    });
    expect(sessionStorage.getItem('access_token')).toBe('access-token');
    expect(sessionStorage.getItem('refresh_token')).toBe('refresh-token');
  });

  it('creates an account request with password and omits a blank organization', async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      jsonResponse(
        {
          requestId: 'request-uuid',
          name: 'Hong User',
          userId: 'hong-user',
          purpose: 'PFM simulation study',
          status: 'pending',
          requestedAt: '2026-04-01T00:00:00Z',
        },
        { status: 201 },
      ),
    );

    await expect(
      createAccountRequest({
        name: 'Hong User',
        userId: 'hong-user',
        password: 'password123',
        organization: '   ',
        purpose: 'PFM simulation study',
      }),
    ).resolves.toMatchObject({
      requestId: 'request-uuid',
      status: 'pending',
    });

    const requestInit = vi.mocked(global.fetch).mock.calls[0][1] as RequestInit;
    expect(vi.mocked(global.fetch).mock.calls[0][0]).toBe(
      'https://pfm.example.com/api/v1/account-requests',
    );
    expect(requestInit.method).toBe('POST');
    expect(JSON.parse(requestInit.body as string)).toEqual({
      name: 'Hong User',
      userId: 'hong-user',
      password: 'password123',
      purpose: 'PFM simulation study',
    });
  });

  it('trims organization before creating an account request', async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      jsonResponse(
        {
          requestId: 'request-uuid',
          name: 'Hong User',
          userId: 'hong-user',
          organization: 'CMSL',
          purpose: 'PFM simulation study',
          status: 'pending',
          requestedAt: '2026-04-01T00:00:00Z',
        },
        { status: 201 },
      ),
    );

    await createAccountRequest({
      name: 'Hong User',
      userId: 'hong-user',
      password: 'password123',
      organization: ' CMSL ',
      purpose: 'PFM simulation study',
    });

    const requestInit = vi.mocked(global.fetch).mock.calls[0][1] as RequestInit;
    expect(JSON.parse(requestInit.body as string)).toEqual({
      name: 'Hong User',
      userId: 'hong-user',
      password: 'password123',
      organization: 'CMSL',
      purpose: 'PFM simulation study',
    });
  });
});
