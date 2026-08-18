import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { MobileNavigation } from '@/components/layout/MobileNavigation';

const mockNavigation = vi.hoisted(() => ({
  pathname: '/simulation2',
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => mockNavigation.pathname,
  useRouter: () => ({
    push: mockNavigation.push,
  }),
}));

describe('MobileNavigation language switch', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    mockNavigation.pathname = '/simulation2';
    mockNavigation.push.mockReset();
  });

  it('updates the localized portal controls when the language button is clicked', () => {
    render(
      <LanguageProvider>
        <MobileNavigation />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Navigation' }));

    expect(screen.getByText('Navigation')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Switch to Korean/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Switch to Korean/i }));

    expect(screen.getByText('내비게이션')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /영어로 전환/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();
  });

  it('traps focus and returns it to the trigger after Escape', async () => {
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <MobileNavigation />
        <button type="button">Outside action</button>
      </LanguageProvider>,
    );

    const trigger = screen.getByRole('button', { name: 'Navigation' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'CMSL' });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    for (let index = 0; index < 16; index += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'CMSL' })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('closes at the shared desktop navigation boundary on PFM routes and focuses the visible logo', async () => {
    const user = userEvent.setup();
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    let matches = false;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        get matches() {
          return query === '(min-width: 1280px)' ? matches : false;
        },
        media: query,
        onchange: null,
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
        removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    render(
      <LanguageProvider>
        <header>
          <Link href="/">CMSL Home</Link>
          <MobileNavigation />
        </header>
      </LanguageProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Navigation' }));
    expect(screen.getByRole('dialog', { name: 'CMSL' })).toBeInTheDocument();

    matches = true;
    listeners.forEach(listener => listener({ matches: true, media: '(min-width: 1280px)' } as MediaQueryListEvent));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'CMSL' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('link', { name: 'CMSL Home' })).toHaveFocus());
  });

  it('closes at the public-site desktop navigation boundary', async () => {
    const user = userEvent.setup();
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    let matches = false;
    mockNavigation.pathname = '/introduction';
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        get matches() {
          return query === '(min-width: 1280px)' ? matches : false;
        },
        media: query,
        onchange: null,
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
        removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    render(
      <LanguageProvider>
        <header>
          <Link href="/">CMSL Home</Link>
          <MobileNavigation />
        </header>
      </LanguageProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Navigation' }));
    expect(screen.getByRole('dialog', { name: 'CMSL' })).toBeInTheDocument();

    matches = true;
    listeners.forEach(listener => listener({ matches: true, media: '(min-width: 1280px)' } as MediaQueryListEvent));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'CMSL' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('link', { name: 'CMSL Home' })).toHaveFocus());
  });

  it('omits the retired CMSL Cluster entry and navigates to PFM AI Chat', async () => {
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <MobileNavigation />
      </LanguageProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Navigation' }));
    await user.click(screen.getByRole('button', { name: 'PFM Tools' }));

    expect(screen.queryByRole('button', { name: 'Login' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'CMSL Cluster' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'PFM AI Chat' }));

    expect(mockNavigation.push).toHaveBeenCalledWith('/simulation2');
  });
});
