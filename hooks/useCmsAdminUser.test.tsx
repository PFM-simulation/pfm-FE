import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, type AuthUser } from '@/lib/auth';
import { useCmsAdminUser } from './useCmsAdminUser';

const mocks = vi.hoisted(() => ({
  getAccessToken: vi.fn(),
  getMe: vi.fn(),
}));

vi.mock('@/lib/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth')>();
  return {
    ...actual,
    getAccessToken: mocks.getAccessToken,
    getMe: mocks.getMe,
  };
});

const user: AuthUser = {
  userId: 'user-1',
  loginId: 'researcher',
  email: 'researcher@example.com',
  emailVerified: true,
  emailVerifiedAt: '2026-07-01T00:00:00Z',
  name: 'Researcher',
  role: 'user',
  status: 'active',
};

describe('useCmsAdminUser', () => {
  beforeEach(() => {
    mocks.getAccessToken.mockReset();
    mocks.getMe.mockReset();
  });

  it('classifies a visitor without a PFM access token as anonymous', async () => {
    mocks.getAccessToken.mockReturnValue(null);

    const { result } = renderHook(() => useCmsAdminUser());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toEqual({
      adminUser: null,
      loading: false,
      accessState: 'anonymous',
    });
    expect(mocks.getMe).not.toHaveBeenCalled();
  });

  it('classifies an authenticated non-admin as forbidden without exposing an admin user', async () => {
    mocks.getAccessToken.mockReturnValue('pfm-access-token');
    mocks.getMe.mockResolvedValue(user);

    const { result } = renderHook(() => useCmsAdminUser());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.accessState).toBe('forbidden');
    expect(result.current.adminUser).toBeNull();
  });

  it('authorizes only an authenticated admin', async () => {
    const admin = { ...user, role: 'admin' };
    mocks.getAccessToken.mockReturnValue('pfm-access-token');
    mocks.getMe.mockResolvedValue(admin);

    const { result } = renderHook(() => useCmsAdminUser());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.accessState).toBe('authorized');
    expect(result.current.adminUser).toEqual(admin);
  });

  it('treats an expired or invalid PFM token as anonymous', async () => {
    mocks.getAccessToken.mockReturnValue('expired-pfm-token');
    mocks.getMe.mockRejectedValue(
      new ApiError(401, {
        error: { code: 'UNAUTHORIZED', message: 'expired' },
      }),
    );

    const { result } = renderHook(() => useCmsAdminUser());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.accessState).toBe('anonymous');
    expect(result.current.adminUser).toBeNull();
  });

  it('fails closed when the authorization request does not settle', async () => {
    vi.useFakeTimers();
    mocks.getAccessToken.mockReturnValue('pfm-access-token');
    mocks.getMe.mockReturnValue(new Promise(() => {}));

    const { result, unmount } = renderHook(() => useCmsAdminUser());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8_000);
    });

    expect(result.current).toEqual({
      adminUser: null,
      loading: false,
      accessState: 'error',
    });
    unmount();
    vi.useRealTimers();
  });
});
