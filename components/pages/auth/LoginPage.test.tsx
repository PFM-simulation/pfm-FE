import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from './LoginPage';

const navigationMocks = vi.hoisted(() => ({
  navigateToPostLoginDestination: vi.fn(),
}));

vi.mock('./postLoginRedirect', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./postLoginRedirect')>();
  return {
    ...actual,
    navigateToPostLoginDestination: navigationMocks.navigateToPostLoginDestination,
  };
});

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

function apiUrl(path: string): string {
  return `https://pfm.example.com${path}`;
}

async function openSignupDialog() {
  const user = userEvent.setup();
  render(<LoginPage />);

  await user.click(screen.getByRole('button', { name: '회원가입 요청' }));

  return {
    user,
    dialog: await screen.findByRole('dialog', { name: '회원가입 요청' }),
  };
}

async function openPasswordResetDialog() {
  const user = userEvent.setup();
  render(<LoginPage />);

  await user.click(screen.getByRole('button', { name: '내 비밀번호 찾기' }));

  return {
    user,
    dialog: await screen.findByRole('dialog', { name: '내 비밀번호 찾기' }),
  };
}

async function openEmailVerificationDialog() {
  fetchMock().mockResolvedValueOnce(
    jsonResponse(
      {
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        tokenType: 'Bearer',
        expiresIn: 3600,
        user: {
          userId: 'user-uuid',
          loginId: 'hong-user',
          email: 'researcher@example.com',
          emailVerified: false,
          emailVerifiedAt: null,
          name: '홍길동',
          organization: 'Kookmin University',
          role: 'user',
          status: 'active',
        },
      },
      { status: 200 },
    ),
  );

  const user = userEvent.setup();
  render(<LoginPage />);

  await user.type(screen.getByLabelText('아이디'), 'hong-user');
  await user.type(screen.getByLabelText('비밀번호'), 'password123');
  await user.click(screen.getByRole('button', { name: '로그인' }));

  return {
    user,
    dialog: await screen.findByRole('dialog', { name: '이메일 인증이 필요합니다' }),
  };
}

async function fillSignupForm(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
  await user.type(within(dialog).getByLabelText('이름'), '홍길동');
  await user.type(within(dialog).getByLabelText('로그인 아이디'), 'hong-user');
  await user.type(within(dialog).getByLabelText('비밀번호'), 'password123');
  await user.type(within(dialog).getByLabelText('소속 기관'), 'Kookmin University');
  await user.type(within(dialog).getByLabelText('사용 목적'), 'PFM simulation study');
}

describe('PFM LoginPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    navigationMocks.navigateToPostLoginDestination.mockReset();
    window.history.replaceState({}, '', '/pfm_chat/login');
    global.fetch = vi.fn();
  });

  it('exposes login autofill metadata and coarse interaction targets', () => {
    render(<LoginPage />);

    expect(screen.getByLabelText('아이디')).toHaveAttribute('name', 'userId');
    expect(screen.getByLabelText('아이디')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('아이디')).toHaveClass('min-h-11');
    expect(screen.getByLabelText('비밀번호')).toHaveAttribute('name', 'password');
    expect(screen.getByLabelText('비밀번호')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('button', { name: '로그인' })).toHaveClass('min-h-11');
  });

  it('announces a login error, connects it to the fields, and focuses the first field', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        { error: { code: 'UNAUTHORIZED', message: 'invalid credentials', details: {} } },
        { status: 401 },
      ),
    );

    const user = userEvent.setup();
    render(<LoginPage />);
    const userIdField = screen.getByLabelText('아이디');

    await user.type(userIdField, 'invalid-user');
    await user.type(screen.getByLabelText('비밀번호'), 'invalid-password');
    await user.click(screen.getByRole('button', { name: '로그인' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('아이디 또는 비밀번호가 올바르지 않습니다.');
    expect(userIdField).toHaveAttribute('aria-invalid', 'true');
    expect(userIdField).toHaveAttribute('aria-describedby', 'login-error');
    await waitFor(() => expect(userIdField).toHaveFocus());
  });

  it('consumes a safe next path after a verified login', async () => {
    window.history.replaceState(
      {},
      '',
      '/pfm_chat/login?next=%2Fboard%2Fnews%2F12%2Fedit%3Fmode%3Dreview',
    );
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          tokenType: 'Bearer',
          expiresIn: 3600,
          user: {
            userId: 'admin-uuid',
            loginId: 'cms-admin',
            email: 'admin@example.com',
            emailVerified: true,
            emailVerifiedAt: '2026-07-01T00:00:00Z',
            name: 'CMS Admin',
            role: 'admin',
            status: 'active',
          },
        },
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    render(<LoginPage />);
    await user.type(screen.getByLabelText('아이디'), 'cms-admin');
    await user.type(screen.getByLabelText('비밀번호'), 'password123');
    await user.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() =>
      expect(navigationMocks.navigateToPostLoginDestination).toHaveBeenCalledWith(
        '/board/news/12/edit?mode=review',
      ),
    );
  });

  it('falls back to the workbench instead of following an external next URL', async () => {
    window.history.replaceState(
      {},
      '',
      '/pfm_chat/login?next=https%3A%2F%2Fattacker.example%2Fsteal',
    );
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          tokenType: 'Bearer',
          expiresIn: 3600,
          user: {
            userId: 'admin-uuid',
            loginId: 'cms-admin',
            email: 'admin@example.com',
            emailVerified: true,
            emailVerifiedAt: '2026-07-01T00:00:00Z',
            name: 'CMS Admin',
            role: 'admin',
            status: 'active',
          },
        },
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    render(<LoginPage />);
    await user.type(screen.getByLabelText('아이디'), 'cms-admin');
    await user.type(screen.getByLabelText('비밀번호'), 'password123');
    await user.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() =>
      expect(navigationMocks.navigateToPostLoginDestination).toHaveBeenCalledWith('/simulation2'),
    );
  });

  it('adds names, autocomplete hints, and coarse targets to account request fields', async () => {
    const { dialog } = await openSignupDialog();

    expect(within(dialog).getByLabelText('이름')).toHaveAttribute('name', 'name');
    expect(within(dialog).getByLabelText('이름')).toHaveAttribute('autocomplete', 'name');
    expect(within(dialog).getByLabelText('로그인 아이디')).toHaveAttribute('autocomplete', 'username');
    expect(within(dialog).getByLabelText('비밀번호')).toHaveAttribute('autocomplete', 'new-password');
    expect(within(dialog).getByRole('button', { name: '신청 제출' })).toHaveClass('min-h-11');
  });

  it('announces account request validation and focuses the first invalid field', async () => {
    const { user, dialog } = await openSignupDialog();
    const nameField = within(dialog).getByLabelText('이름');

    await user.click(within(dialog).getByRole('button', { name: '신청 제출' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('이름은 2자 이상 입력해 주세요.');
    expect(nameField).toHaveAttribute('aria-invalid', 'true');
    expect(nameField).toHaveAttribute('aria-describedby', 'signup-error');
    await waitFor(() => expect(nameField).toHaveFocus());
  });

  it('does not link to the legacy password reset flow', () => {
    render(<LoginPage />);

    expect(screen.queryByRole('link', { name: /비밀번호/ })).not.toBeInTheDocument();
    expect(screen.getByText('계정 또는 비밀번호 변경은 관리자에게 문의해 주세요.')).toBeInTheDocument();
  });

  it('opens the account request dialog from the login page', async () => {
    const { dialog } = await openSignupDialog();

    expect(within(dialog).getByLabelText('이름')).toBeInTheDocument();
    expect(within(dialog).getByText('신청 상태 조회')).toBeInTheDocument();
  });

  it('submits an account request and shows the pending result', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          requestId: 'request-uuid',
          name: '홍길동',
          userId: 'hong-user',
          organization: 'Kookmin University',
          purpose: 'PFM simulation study',
          status: 'pending',
          requestedAt: '2026-04-01T00:00:00Z',
        },
        { status: 201 },
      ),
    );

    const { user, dialog } = await openSignupDialog();
    await fillSignupForm(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: '신청 제출' }));

    expect(
      await within(dialog).findByText('회원가입 신청이 접수되었습니다. 관리자 승인 후 로그인할 수 있습니다.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('승인 대기')).toBeInTheDocument();

    const requestInit = fetchMock().mock.calls[0][1] as RequestInit;
    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/account-requests'));
    expect(requestInit.method).toBe('POST');
    expect(JSON.parse(requestInit.body as string)).toEqual({
      name: '홍길동',
      userId: 'hong-user',
      password: 'password123',
      organization: 'Kookmin University',
      purpose: 'PFM simulation study',
    });
  });

  it('shows a conflict message when an account request already exists', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: 'CONFLICT',
            message: 'duplicate login id',
            details: {},
          },
        },
        { status: 409 },
      ),
    );

    const { user, dialog } = await openSignupDialog();
    await fillSignupForm(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: '신청 제출' }));

    expect(
      await within(dialog).findByText('이미 같은 로그인 아이디의 계정이 있거나 처리 대기 중인 신청이 있습니다.'),
    ).toBeInTheDocument();
  });

  it('looks up the latest account request status by login id', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          requestId: 'request-uuid',
          userId: 'hong-user',
          status: 'approved',
          requestedAt: '2026-04-01T00:00:00Z',
          reviewedAt: '2026-04-02T00:00:00Z',
        },
        { status: 200 },
      ),
    );

    const { user, dialog } = await openSignupDialog();
    await user.type(within(dialog).getByLabelText('조회할 로그인 아이디'), 'hong-user');
    await user.click(within(dialog).getByRole('button', { name: '상태 조회' }));

    expect(await within(dialog).findByText('승인 완료')).toBeInTheDocument();
    expect(within(dialog).getByText('계정이 승인되었습니다. 이제 로그인할 수 있습니다.')).toBeInTheDocument();
    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/account-requests/me?userId=hong-user'));
  });

  it('shows a not-found message when there is no account request history', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: 'NOT_FOUND',
            message: 'not found',
            details: {},
          },
        },
        { status: 404 },
      ),
    );

    const { user, dialog } = await openSignupDialog();
    await user.type(within(dialog).getByLabelText('조회할 로그인 아이디'), 'missing-user');
    await user.click(within(dialog).getByRole('button', { name: '상태 조회' }));

    expect(await within(dialog).findByText('해당 로그인 아이디의 신청 내역이 없습니다.')).toBeInTheDocument();
  });

  it('opens email verification after login when the account is not verified', async () => {
    fetchMock()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            accessToken: 'access-token',
            refreshToken: 'refresh-token',
            tokenType: 'Bearer',
            expiresIn: 3600,
            user: {
              userId: 'user-uuid',
              loginId: 'hong-user',
              email: null,
              emailVerified: false,
              emailVerifiedAt: null,
              name: '홍길동',
              organization: 'Kookmin University',
              role: 'user',
              status: 'active',
            },
          },
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            email: 'researcher@example.com',
            expiresAt: '2026-06-22T01:10:00Z',
            message: '이메일 인증 코드가 발송되었습니다.',
          },
          { status: 202 },
        ),
      );

    const user = userEvent.setup();
    render(<LoginPage />);

    await user.type(screen.getByLabelText('아이디'), 'hong-user');
    await user.type(screen.getByLabelText('비밀번호'), 'password123');
    await user.click(screen.getByRole('button', { name: '로그인' }));

    const dialog = await screen.findByRole('dialog', { name: '이메일 인증이 필요합니다' });
    expect(within(dialog).getByText(/hong-user 계정은 이메일 인증 후/)).toBeInTheDocument();
    expect(sessionStorage.getItem('access_token')).toBe('access-token');

    await user.type(within(dialog).getByLabelText('이메일'), 'researcher@example.com');
    await user.click(within(dialog).getByRole('button', { name: '인증 코드 발송' }));

    expect(await within(dialog).findByText(/인증 코드가 발송되었습니다/)).toBeInTheDocument();

    const loginRequest = fetchMock().mock.calls[0][1] as RequestInit;
    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/auth/login'));
    expect(JSON.parse(loginRequest.body as string)).toEqual({
      userId: 'hong-user',
      password: 'password123',
    });

    const verificationRequest = fetchMock().mock.calls[1][1] as RequestInit;
    const headers = verificationRequest.headers as Headers;
    expect(fetchMock().mock.calls[1][0]).toBe(apiUrl('/api/v1/auth/email-verifications'));
    expect(headers.get('Authorization')).toBe('Bearer access-token');
    expect(JSON.parse(verificationRequest.body as string)).toEqual({
      email: 'researcher@example.com',
    });
  });

  it('clears temporary unverified tokens when the user returns to login', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          tokenType: 'Bearer',
          expiresIn: 3600,
          user: {
            userId: 'user-uuid',
            loginId: 'hong-user',
            email: 'researcher@example.com',
            emailVerified: false,
            emailVerifiedAt: null,
            name: '홍길동',
            organization: 'Kookmin University',
            role: 'user',
            status: 'active',
          },
        },
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    render(<LoginPage />);

    await user.type(screen.getByLabelText('아이디'), 'hong-user');
    await user.type(screen.getByLabelText('비밀번호'), 'password123');
    await user.click(screen.getByRole('button', { name: '로그인' }));

    const dialog = await screen.findByRole('dialog', { name: '이메일 인증이 필요합니다' });
    expect(sessionStorage.getItem('access_token')).toBe('access-token');

    await user.click(within(dialog).getByRole('button', { name: '다시 로그인' }));

    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('refresh_token')).toBeNull();
  });

  it('consumes the same safe next path after email verification completes', async () => {
    window.history.replaceState(
      {},
      '',
      '/pfm_chat/login?next=%2Fboard%2Fgallery%2F42%2Fedit',
    );
    const { user, dialog } = await openEmailVerificationDialog();
    expect(navigationMocks.navigateToPostLoginDestination).not.toHaveBeenCalled();
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          email: 'researcher@example.com',
          emailVerified: true,
          emailVerifiedAt: '2026-07-16T00:00:00Z',
          message: 'verified',
        },
        { status: 200 },
      ),
    );

    await user.type(within(dialog).getByLabelText('인증 코드'), '123456');
    await user.click(within(dialog).getByRole('button', { name: '인증 완료 후 로그인' }));

    await waitFor(() =>
      expect(navigationMocks.navigateToPostLoginDestination).toHaveBeenCalledWith(
        '/board/gallery/42/edit',
      ),
    );
  });

  it('classifies EMAIL_VERIFICATION_NOT_REQUIRED before the generic 409 fallback', async () => {
    const { user, dialog } = await openEmailVerificationDialog();
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: 'EMAIL_VERIFICATION_NOT_REQUIRED',
            message: 'email verification is not required',
            details: {},
          },
        },
        { status: 409 },
      ),
    );

    await user.click(within(dialog).getByRole('button', { name: '인증 코드 발송' }));

    expect(
      await within(dialog).findByText('이 계정은 이메일 인증이 필요하지 않습니다. 다시 로그인해 주세요.'),
    ).toBeInTheDocument();
  });

  it('classifies an invalid verification code before the generic 400 fallback', async () => {
    const { user, dialog } = await openEmailVerificationDialog();
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: 'EMAIL_VERIFICATION_CODE_INVALID',
            message: 'verification code expired',
            details: {},
          },
        },
        { status: 400 },
      ),
    );

    await user.type(within(dialog).getByLabelText('인증 코드'), '123456');
    await user.click(within(dialog).getByRole('button', { name: '인증 완료 후 로그인' }));

    expect(
      await within(dialog).findByText('인증 코드가 올바르지 않거나 만료되었습니다.'),
    ).toBeInTheDocument();
  });

  it('requests a password reset code and submits a matching new password', async () => {
    sessionStorage.setItem('access_token', 'stale-access');
    fetchMock()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            accepted: true,
            message: '입력한 정보와 일치하는 인증된 계정이 있으면 비밀번호 재설정 코드가 발송됩니다.',
          },
          { status: 202 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            passwordReset: true,
            message: '비밀번호가 재설정되었습니다. 새 비밀번호로 다시 로그인해 주세요.',
          },
          { status: 200 },
        ),
      );

    const { user, dialog } = await openPasswordResetDialog();
    await user.type(within(dialog).getByLabelText('로그인 아이디'), 'hong-user');
    await user.type(within(dialog).getByLabelText('인증된 이메일'), 'researcher@example.com');
    await user.click(within(dialog).getByRole('button', { name: '이메일 인증 코드 요청' }));

    expect(await within(dialog).findByText(/비밀번호 재설정 코드가 발송됩니다/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('새 비밀번호')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('인증 코드'), '123456');
    await user.type(within(dialog).getByLabelText('새 비밀번호'), 'newpassword123');
    await user.type(within(dialog).getByLabelText('비밀번호 확인'), 'newpassword123');
    await user.click(within(dialog).getByRole('button', { name: '확인' }));

    expect(await within(dialog).findByText('비밀번호가 재설정되었습니다. 새 비밀번호로 다시 로그인해 주세요.')).toBeInTheDocument();

    const codeRequest = fetchMock().mock.calls[0][1] as RequestInit;
    const codeHeaders = codeRequest.headers as Headers;
    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/auth/password-reset-codes'));
    expect(codeHeaders.get('Authorization')).toBeNull();
    expect(JSON.parse(codeRequest.body as string)).toEqual({
      userId: 'hong-user',
      email: 'researcher@example.com',
    });

    const resetRequest = fetchMock().mock.calls[1][1] as RequestInit;
    const resetHeaders = resetRequest.headers as Headers;
    expect(fetchMock().mock.calls[1][0]).toBe(apiUrl('/api/v1/auth/password-resets'));
    expect(resetHeaders.get('Authorization')).toBeNull();
    expect(JSON.parse(resetRequest.body as string)).toEqual({
      userId: 'hong-user',
      email: 'researcher@example.com',
      code: '123456',
      newPassword: 'newpassword123',
    });
  });

  it('blocks password reset submission when the confirmation password differs', async () => {
    fetchMock().mockResolvedValueOnce(
      jsonResponse(
        {
          accepted: true,
          message: '입력한 정보와 일치하는 인증된 계정이 있으면 비밀번호 재설정 코드가 발송됩니다.',
        },
        { status: 202 },
      ),
    );

    const { user, dialog } = await openPasswordResetDialog();
    await user.type(within(dialog).getByLabelText('로그인 아이디'), 'hong-user');
    await user.type(within(dialog).getByLabelText('인증된 이메일'), 'researcher@example.com');
    await user.click(within(dialog).getByRole('button', { name: '이메일 인증 코드 요청' }));

    await within(dialog).findByLabelText('새 비밀번호');
    await user.type(within(dialog).getByLabelText('인증 코드'), '123456');
    await user.type(within(dialog).getByLabelText('새 비밀번호'), 'newpassword123');
    await user.type(within(dialog).getByLabelText('비밀번호 확인'), 'different123');
    await user.click(within(dialog).getByRole('button', { name: '확인' }));

    expect(await within(dialog).findByText('새 비밀번호와 비밀번호 확인이 일치하지 않습니다.')).toBeInTheDocument();
    expect(fetchMock()).toHaveBeenCalledTimes(1);
  });
});
