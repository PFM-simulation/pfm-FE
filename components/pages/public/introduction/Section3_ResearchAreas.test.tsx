import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Section3_ResearchAreas } from './Section3_ResearchAreas';

vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({ language: 'en' }),
}));

vi.mock('@/hooks/use-prefers-reduced-motion', () => ({
  usePrefersReducedMotion: () => false,
}));

vi.mock('@/components/reactbits/GradientText', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/reactbits/InfiniteMenu', () => ({
  default: () => <canvas data-testid="research-menu-canvas" />,
}));

describe('Section3_ResearchAreas', () => {
  it('keeps the visual menu and exposes every research area as a semantic list', () => {
    render(
      <Section3_ResearchAreas
        loading={false}
        content={{
          title: 'Research Areas',
          items: [
            {
              title: 'Phase-field modeling',
              description: { en: 'Microstructure evolution simulations.' },
              link: '/research/pfm',
            },
            {
              title: 'Data-driven design',
              description: { en: 'Materials discovery with scientific data.' },
            },
          ],
        }}
      />,
    );

    expect(screen.getByTestId('research-menu-canvas')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Research areas' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Learn more about Phase-field modeling' }))
      .toHaveAttribute('href', '/research/pfm');
    expect(screen.getByText('Materials discovery with scientific data.')).toBeInTheDocument();
  });
});
