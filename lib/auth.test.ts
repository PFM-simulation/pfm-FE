import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type AuthUser, login } from './auth';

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
});
