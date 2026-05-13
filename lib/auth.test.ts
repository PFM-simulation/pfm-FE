import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AuthUser,
  createAccountRequest,
  getMyAccountRequestStatus,
  login,
} from './auth';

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
    expect(JSON.parse(requestInit.body as string)).toEqual({
      userId: 'test',
      password: 'testtest',
    });
    expect(sessionStorage.getItem('access_token')).toBe('access-token');
    expect(sessionStorage.getItem('refresh_token')).toBe('refresh-token');
  });

  it('creates an account request without sending an empty organization field', async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      jsonResponse(
        {
          requestId: 'request-uuid',
          name: '홍길동',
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
        name: '홍길동',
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
    expect(vi.mocked(global.fetch).mock.calls[0][0]).toBe('/api/v1/account-requests');
    expect(requestInit.method).toBe('POST');
    expect(JSON.parse(requestInit.body as string)).toEqual({
      name: '홍길동',
      userId: 'hong-user',
      password: 'password123',
      purpose: 'PFM simulation study',
    });
  });

  it('looks up the latest account request status with an encoded login id', async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      jsonResponse(
        {
          requestId: 'request-uuid',
          userId: 'hong user/1',
          status: 'approved',
          requestedAt: '2026-04-01T00:00:00Z',
          reviewedAt: '2026-04-02T00:00:00Z',
        },
        { status: 200 },
      ),
    );

    await expect(getMyAccountRequestStatus('hong user/1')).resolves.toMatchObject({
      status: 'approved',
    });

    expect(vi.mocked(global.fetch).mock.calls[0][0]).toBe(
      '/api/v1/account-requests/me?userId=hong%20user%2F1',
    );
  });
});
