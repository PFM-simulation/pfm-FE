import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Footer } from './Footer';

vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({
    t: (key: string) => key,
  }),
}));

describe('Footer', () => {
  it('preserves the KMU logo source aspect ratio at responsive sizes', () => {
    render(<Footer />);

    const logo = screen.getByRole('img', { name: 'Kookmin University Logo' });

    expect(logo).toHaveAttribute('src', '/images/kmu-logo.png');
    expect(logo).toHaveAttribute('width', '694');
    expect(logo).toHaveAttribute('height', '241');
    expect(logo).toHaveClass('h-14', 'sm:h-16', 'w-auto');
  });
});
