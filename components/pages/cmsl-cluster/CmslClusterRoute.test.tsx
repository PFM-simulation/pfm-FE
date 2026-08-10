import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CmslClusterRoute } from './CmslClusterRoute';

const mocks = vi.hoisted(() => ({
  redirectTo: '',
  user: {
    userId: 'user-1',
    loginId: 'researcher',
    email: 'researcher@example.com',
    emailVerified: true,
    emailVerifiedAt: '2026-08-10T00:00:00Z',
    name: 'Researcher',
    role: 'user',
    status: 'active',
  },
}));

vi.mock('@/components/pages/simulation/simulation2/pfmAuthGate', () => ({
  PfmAuthFallback: () => <div>checking</div>,
  ProtectedPfmRoute: ({
    children,
    redirectTo,
  }: {
    children: (user: typeof mocks.user) => React.ReactNode;
    redirectTo?: string;
  }) => {
    mocks.redirectTo = redirectTo ?? '';
    return <>{children(mocks.user)}</>;
  },
}));

vi.mock('./CmslClusterGenerator', () => ({
  CmslClusterGenerator: ({ user }: { user: typeof mocks.user }) => (
    <div>cluster for {user.loginId}</div>
  ),
}));

describe('CmslClusterRoute', () => {
  it('protects the generator and returns through the PFM login page', () => {
    render(<CmslClusterRoute />);

    expect(screen.getByText('cluster for researcher')).toBeInTheDocument();
    expect(mocks.redirectTo).toBe('/pfm_chat/login?next=%2Fcmsl-cluster');
  });
});
