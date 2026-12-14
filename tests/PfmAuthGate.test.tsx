import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';

const session = vi.hoisted(() => vi.fn());
vi.mock('@/components/providers/AuthSessionProvider', () => ({ useAuthSession: session }));
vi.mock('@/components/providers/LanguageProvider', () => ({
  useOptionalLanguage: () => ({ t: (key: string) => key }),
}));

afterEach(() => {
  cleanup();
  session.mockReset();
  vi.unstubAllGlobals();
});

it('renders no placeholder or protected content until authentication completes', () => {
  session.mockReturnValue({ status: 'loading', user: null });
  const content = vi.fn(() => <p>실험 게시판</p>);
  const view = render(<ProtectedPfmRoute>{content}</ProtectedPfmRoute>);
  expect(view.container.childNodes).toHaveLength(0);
  expect(content).not.toHaveBeenCalled();

  session.mockReturnValue({ status: 'authenticated', user: { emailVerified: true } });
  view.rerender(<ProtectedPfmRoute>{content}</ProtectedPfmRoute>);
  expect(screen.getByText('실험 게시판')).toBeTruthy();
});

it.each(['anonymous', 'unverified'])('redirects %s users without showing the protected page', status => {
  const location = { origin: 'https://example.com', pathname: '/experiment-board', search: '', hash: '', href: '' };
  vi.stubGlobal('window', Object.create(window, { location: { value: location } }));
  session.mockReturnValue(status === 'anonymous'
    ? { status, user: null }
    : { status: 'authenticated', user: { emailVerified: false } });
  const view = render(<ProtectedPfmRoute>실험 게시판</ProtectedPfmRoute>);
  expect(view.container.childNodes).toHaveLength(0);
  expect(location.href).toBe('/pfm_chat/login?next=%2Fexperiment-board');
});

it('preserves the retry action on verification failure', () => {
  const retry = vi.fn();
  session.mockReturnValue({ status: 'error', user: null, retry });
  render(<ProtectedPfmRoute>실험 게시판</ProtectedPfmRoute>);
  expect(screen.queryByText('실험 게시판')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'simulation2.auth.retry' }));
  expect(retry).toHaveBeenCalledTimes(1);
});
