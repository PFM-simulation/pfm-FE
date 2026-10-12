import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Navigation } from '@/components/layout/Navigation';
import { MobileNavigation } from '@/components/layout/MobileNavigation';

const navigation = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push }),
  usePathname: () => '/',
}));
vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({ language: 'ko', toggleLanguage: vi.fn(), t: (key: string) => (
    key === 'nav.labMeeting' ? 'Lab' : key
  ) }),
}));

beforeEach(() => {
  navigation.push.mockClear();
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Lab navigation entry', () => {
  it('shows Lab below AI Tools on desktop without a session', () => {
    render(<Navigation currentPage="home" currentPath="/" />);
    fireEvent.click(screen.getByRole('button', { name: 'nav.simulation.tools' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lab' }));
    expect(navigation.push).toHaveBeenCalledWith('/lab-meeting');
  });

  it('shows Lab in the mobile menu without a session', () => {
    render(<MobileNavigation />);
    fireEvent.click(screen.getByRole('button', { name: 'nav.mobile.navigation' }));
    fireEvent.click(screen.getByRole('button', { name: 'nav.simulation.tools' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lab' }));
    expect(navigation.push).toHaveBeenCalledWith('/lab-meeting');
  });
});
