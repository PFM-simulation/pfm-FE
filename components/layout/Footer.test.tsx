import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Footer } from './Footer';

const { pathnameMock } = vi.hoisted(() => ({
  pathnameMock: vi.fn(() => '/'),
}));

vi.mock('next/navigation', () => ({
  usePathname: pathnameMock,
}));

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

  it('does not render marketing chrome inside the PFM workbench route', () => {
    pathnameMock.mockReturnValue('/simulation2');

    const { container } = render(<Footer />);

    expect(container).toBeEmptyDOMElement();
    pathnameMock.mockReturnValue('/');
  });
});
