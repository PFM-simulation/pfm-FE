import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Navigation } from '@/components/layout/Navigation';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { PFM_ACCESS_TOKEN_KEY } from '@/lib/authTokenStorage';

const push = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

describe('Navigation keyboard access', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    push.mockReset();
  });

  it('opens submenus with keyboard controls and restores trigger focus on Escape', async () => {
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <Navigation currentPage="home" />
      </LanguageProvider>,
    );

    const peopleTrigger = screen.getByRole('button', { name: 'People' });
    expect(peopleTrigger).toHaveAttribute('aria-expanded', 'false');

    peopleTrigger.focus();
    await user.keyboard(' ');
    expect(peopleTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('group', { name: 'People' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'People' })).not.toBeInTheDocument();
    expect(peopleTrigger).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Professor' })).toHaveFocus());

    await user.keyboard('{Escape}');
    expect(peopleTrigger).toHaveFocus();
    expect(peopleTrigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('activates a submenu destination with Enter', async () => {
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <Navigation currentPage="home" />
      </LanguageProvider>,
    );

    const researchTrigger = screen.getByRole('button', { name: 'Research' });
    researchTrigger.focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Real Scale PFM' })).toHaveFocus());
    await user.keyboard('{Enter}');

    expect(push).toHaveBeenCalledWith('/research/pfm');
  });

  it('shows the PFM login destination when there is no PFM access token', async () => {
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <Navigation currentPage="home" />
      </LanguageProvider>,
    );

    const pfmToolsTrigger = screen.getByRole('button', { name: 'PFM Tools' });
    pfmToolsTrigger.focus();
    await user.keyboard('{Enter}');

    expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument();
  });

  it('hides the PFM login destination when a PFM access token exists', async () => {
    sessionStorage.setItem(PFM_ACCESS_TOKEN_KEY, 'pfm-access-token');
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <Navigation currentPage="simulation" />
      </LanguageProvider>,
    );

    const pfmToolsTrigger = screen.getByRole('button', { name: 'PFM Tools' });
    pfmToolsTrigger.focus();
    await user.keyboard('{Enter}');

    expect(screen.getByRole('button', { name: 'PFM AI Chat' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Login' })).not.toBeInTheDocument();
  });
});
