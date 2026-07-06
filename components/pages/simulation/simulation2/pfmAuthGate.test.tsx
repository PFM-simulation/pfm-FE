import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProtectedPfmRoute, RedirectIfAuthenticated } from './pfmAuthGate';

const mocks = vi.hoisted(() => ({
  clearTokens: vi.fn(),
  getAccessToken: vi.fn(),
  getMe: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  clearTokens: mocks.clearTokens,
  getAccessToken: mocks.getAccessToken,
  getMe: mocks.getMe,
}));

const authUser = {
  userId: 'user-1',
  loginId: 'pfm-user',
  email: 'pfm-user@example.com',
  emailVerified: true,
  emailVerifiedAt: '2026-06-22T01:03:00Z',
  name: 'PFM User',
  role: 'user',
  status: 'active',
};

describe('PFM auth gate', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders protected content with the authenticated user after getMe succeeds', async () => {
    mocks.getAccessToken.mockReturnValue('token-1');
    mocks.getMe.mockResolvedValue(authUser);

    render(
      <ProtectedPfmRoute fallback={<div>checking</div>}>
        {(user) => <div>hello {user.name}</div>}
      </ProtectedPfmRoute>,
    );

    expect(screen.getByText('checking')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('hello PFM User')).toBeInTheDocument();
    });
  });

  it('keeps the login page mounted without probing getMe when no token exists', () => {
    mocks.getAccessToken.mockReturnValue(null);

    render(
      <RedirectIfAuthenticated>
        <div>login form</div>
      </RedirectIfAuthenticated>,
    );

    expect(screen.getByText('login form')).toBeInTheDocument();
    expect(mocks.getMe).not.toHaveBeenCalled();
  });

  it('clears stale tokens when login-page authenticated redirect probing fails', async () => {
    mocks.getAccessToken.mockReturnValue('token-1');
    mocks.getMe.mockRejectedValue(new Error('expired'));

    render(
      <RedirectIfAuthenticated>
        <div>login form</div>
      </RedirectIfAuthenticated>,
    );

    await waitFor(() => {
      expect(mocks.clearTokens).toHaveBeenCalledTimes(1);
    });
  });
});
