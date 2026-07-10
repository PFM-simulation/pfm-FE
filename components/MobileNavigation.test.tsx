import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { MobileNavigation } from '@/components/layout/MobileNavigation';

vi.mock('next/navigation', () => ({
  usePathname: () => '/simulation2',
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

describe('MobileNavigation language switch', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('updates the localized portal controls when the language button is clicked', () => {
    render(
      <LanguageProvider>
        <MobileNavigation />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getAllByRole('button')[0]);

    expect(screen.getByText('Navigation')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Switch to Korean/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Switch to Korean/i }));

    expect(screen.getByText('내비게이션')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /영어로 전환/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();
  });
});
