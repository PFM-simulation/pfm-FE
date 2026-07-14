import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmEmailVerification,
  type AuthUser,
  createAccountRequest,
  login,
  resolveLoginRequest,
  requestPasswordResetCode,
  requestEmailVerification,
  resetPassword,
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
    vi.unstubAllEnvs();
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.example.com');
    global.fetch = vi.fn();
  });

  it('maps the simple admin credential only when the development flag is enabled', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_PFM_DEV_SIMPLE_ADMIN_LOGIN', 'true');

    expect(resolveLoginRequest({ userId: 'admin', password: '1234' })).toEqual({
      userId: 'admin',
      password: '12341234',
    });
    expect(resolveLoginRequest({ userId: 'researcher', password: '1234' })).toEqual({
      userId: 'researcher',
      password: '1234',
    });

    vi.stubEnv('NODE_ENV', 'production');
    expect(resolveLoginRequest({ userId: 'admin', password: '1234' })).toEqual({
      userId: 'admin',
      password: '1234',
    });
  });

  it('logs in with userId/password and stores the token pair', async () => {
    const user: AuthUser = {
      userId: 'user-uuid',
      loginId: 'test',
      email: null,
      emailVerified: true,
      emailVerifiedAt: null,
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

  it('requests an email verification code through the authenticated helper boundary', async () => {
    sessionStorage.setItem('access_token', 'access-token');
    vi.mocked(global.fetch).mockResolvedValueOnce(
      jsonResponse(
        {
          email: 'researcher@example.com',
          expiresAt: '2026-06-22T01:10:00Z',
          message: '이메일 인증 코드가 발송되었습니다.',
        },
        { status: 202 },
      ),
    );

    await expect(
      requestEmailVerification({ email: ' researcher@example.com ' }),
    ).resolves.toMatchObject({
      email: 'researcher@example.com',
    });

    const requestInit = vi.mocked(global.fetch).mock.calls[0][1] as RequestInit;
    const headers = requestInit.headers as Headers;
    expect(vi.mocked(global.fetch).mock.calls[0][0]).toBe(
      'https://pfm.example.com/api/v1/auth/email-verifications',
    );
    expect(requestInit.method).toBe('POST');
    expect(headers.get('Authorization')).toBe('Bearer access-token');
    expect(JSON.parse(requestInit.body as string)).toEqual({
      email: 'researcher@example.com',
    });
  });

  it('confirms an email verification code through the authenticated helper boundary', async () => {
    sessionStorage.setItem('access_token', 'access-token');
    vi.mocked(global.fetch).mockResolvedValueOnce(
      jsonResponse(
        {
          email: 'researcher@example.com',
          emailVerified: true,
          emailVerifiedAt: '2026-06-22T01:03:00Z',
          message: '이메일 인증이 완료되었습니다.',
        },
        { status: 200 },
      ),
    );

    await expect(
      confirmEmailVerification({
        email: ' researcher@example.com ',
        code: ' 123456 ',
      }),
    ).resolves.toMatchObject({
      emailVerified: true,
    });

    const requestInit = vi.mocked(global.fetch).mock.calls[0][1] as RequestInit;
    expect(vi.mocked(global.fetch).mock.calls[0][0]).toBe(
      'https://pfm.example.com/api/v1/auth/email-verifications/confirm',
    );
    expect(requestInit.method).toBe('POST');
    expect(JSON.parse(requestInit.body as string)).toEqual({
      email: 'researcher@example.com',
      code: '123456',
    });
  });

  it('requests a password reset code through the public helper boundary', async () => {
    sessionStorage.setItem('access_token', 'access-token');
    vi.mocked(global.fetch).mockResolvedValueOnce(
      jsonResponse(
        {
          accepted: true,
          message: '입력한 정보와 일치하는 인증된 계정이 있으면 비밀번호 재설정 코드가 발송됩니다.',
        },
        { status: 202 },
      ),
    );

    await expect(
      requestPasswordResetCode({
        userId: ' hong-user ',
        email: ' researcher@example.com ',
      }),
    ).resolves.toMatchObject({
      accepted: true,
    });

    const requestInit = vi.mocked(global.fetch).mock.calls[0][1] as RequestInit;
    const headers = requestInit.headers as Headers;
    expect(vi.mocked(global.fetch).mock.calls[0][0]).toBe(
      'https://pfm.example.com/api/v1/auth/password-reset-codes',
    );
    expect(headers.get('Authorization')).toBeNull();
    expect(requestInit.method).toBe('POST');
    expect(JSON.parse(requestInit.body as string)).toEqual({
      userId: 'hong-user',
      email: 'researcher@example.com',
    });
  });

  it('resets a password through the public helper boundary', async () => {
    sessionStorage.setItem('access_token', 'access-token');
    vi.mocked(global.fetch).mockResolvedValueOnce(
      jsonResponse(
        {
          passwordReset: true,
          message: '비밀번호가 재설정되었습니다. 새 비밀번호로 다시 로그인해 주세요.',
        },
        { status: 200 },
      ),
    );

    await expect(
      resetPassword({
        userId: ' hong-user ',
        email: ' researcher@example.com ',
        code: ' 123456 ',
        newPassword: 'newpassword123',
      }),
    ).resolves.toMatchObject({
      passwordReset: true,
    });

    const requestInit = vi.mocked(global.fetch).mock.calls[0][1] as RequestInit;
    const headers = requestInit.headers as Headers;
    expect(vi.mocked(global.fetch).mock.calls[0][0]).toBe(
      'https://pfm.example.com/api/v1/auth/password-resets',
    );
    expect(headers.get('Authorization')).toBeNull();
    expect(requestInit.method).toBe('POST');
    expect(JSON.parse(requestInit.body as string)).toEqual({
      userId: 'hong-user',
      email: 'researcher@example.com',
      code: '123456',
      newPassword: 'newpassword123',
    });
  });
});
