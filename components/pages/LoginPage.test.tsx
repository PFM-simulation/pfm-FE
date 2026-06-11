import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from './LoginPage';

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

async function fillSignupForm(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
  await user.type(within(dialog).getByLabelText('이름'), '홍길동');
  await user.type(within(dialog).getByLabelText('로그인 아이디'), 'hong-user');
  await user.type(within(dialog).getByLabelText('비밀번호'), 'password123');
  await user.type(within(dialog).getByLabelText('소속 기관'), 'Kookmin University');
  await user.type(within(dialog).getByLabelText('사용 목적'), 'PFM simulation study');
}

describe('PFM LoginPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = vi.fn();
  });

  it('does not link to the Supabase password reset flow', () => {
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
});
