import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Header } from '@/components/layout/Header';
import { LanguageProvider } from '@/components/providers/LanguageProvider';

const mockNavigation = vi.hoisted(() => ({
  pathname: '/',
  push: vi.fn(),
}));

const mockAuth = vi.hoisted(() => ({
  logout: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => mockNavigation.pathname,
  useRouter: () => ({ push: mockNavigation.push }),
}));

vi.mock('@/lib/auth', () => ({
  logout: mockAuth.logout,
}));

function renderHeaderChrome(pathname: string) {
  mockNavigation.pathname = pathname;
  const { container } = render(
    <LanguageProvider>
      <Header />
    </LanguageProvider>,
  );

  const header = container.querySelector<HTMLElement>('[data-site-header="true"]');
  const primary = container.querySelector<HTMLElement>('[data-pfm-global-header-primary="true"]');
  const brand = primary?.firstElementChild as HTMLElement | null;
  const desktopNavigation = container.querySelector<HTMLElement>('[data-site-header-navigation="true"]');
  const sessionActions = container.querySelector<HTMLElement>('[data-site-header-session-actions="true"]');
  const mobileActions = header?.lastElementChild as HTMLElement | null;
  const logo = container.querySelector<HTMLImageElement>('img[alt="CMSL Logo"]');

  expect(header).not.toBeNull();
  expect(primary).not.toBeNull();
  expect(brand).not.toBeNull();
  expect(desktopNavigation).not.toBeNull();
  expect(sessionActions).not.toBeNull();
  expect(mobileActions).not.toBeNull();
  expect(logo).not.toBeNull();

  return {
    header: header!.className,
    primary: primary!.className,
    brand: brand!.className,
    desktopNavigation: desktopNavigation!.className,
    sessionActions: sessionActions!.className,
    mobileActions: mobileActions!.className,
    logo: logo!.className,
  };
}

describe('Header navigation CSS consistency', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    mockNavigation.pathname = '/';
    mockNavigation.push.mockReset();
    mockAuth.logout.mockReset();
  });

  it('uses the home header chrome on PFM routes', () => {
    const homeChrome = renderHeaderChrome('/');
    cleanup();
    const pfmChrome = renderHeaderChrome('/simulation2');

    expect(pfmChrome).toEqual(homeChrome);
    expect(pfmChrome.header).not.toContain('pfm-workbench-header');
    expect(pfmChrome.primary).toContain('h-16');
    expect(pfmChrome.primary).toContain('sm:h-20');
    expect(pfmChrome.desktopNavigation).toContain('min-[1280px]:flex');
    expect(pfmChrome.sessionActions).toContain('flex-none');
    expect(pfmChrome.mobileActions).toContain('min-[1280px]:hidden');
  });

  it('reserves the desktop session action flex whether logout is rendered or not', () => {
    const home = render(
      <LanguageProvider>
        <Header />
      </LanguageProvider>,
    );
    const homeSessionActions = home.container.querySelector<HTMLElement>('[data-site-header-session-actions="true"]');

    expect(homeSessionActions).toHaveClass('w-12', 'flex-none', 'min-[1440px]:w-24');
    expect(homeSessionActions).toBeEmptyDOMElement();

    cleanup();
    mockNavigation.pathname = '/simulation2';
    const pfm = render(
      <LanguageProvider>
        <Header />
      </LanguageProvider>,
    );
    const pfmSessionActions = pfm.container.querySelector<HTMLElement>('[data-site-header-session-actions="true"]');

    expect(pfmSessionActions).toHaveClass('w-12', 'flex-none', 'min-[1440px]:w-24');
    expect(within(pfmSessionActions!).getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });

  it('shows the shared logout action on protected CMSL Cluster routes only', () => {
    mockNavigation.pathname = '/cmsl-cluster';
    const cluster = render(
      <LanguageProvider>
        <Header />
      </LanguageProvider>,
    );
    const clusterSessionActions = cluster.container.querySelector<HTMLElement>('[data-site-header-session-actions="true"]');
    const clusterLogout = within(clusterSessionActions!).getByRole('button', { name: 'Log out' });

    fireEvent.click(clusterLogout);
    expect(mockAuth.logout).toHaveBeenCalledTimes(1);

    cleanup();
    mockNavigation.pathname = '/cmsl-cluster/lab';
    const lab = render(
      <LanguageProvider>
        <Header />
      </LanguageProvider>,
    );
    const labSessionActions = lab.container.querySelector<HTMLElement>('[data-site-header-session-actions="true"]');

    expect(within(labSessionActions!).getByRole('button', { name: 'Log out' })).toBeInTheDocument();

    for (const pathname of ['/cmsl-cluster/login', '/cmsl-cluster/admin']) {
      cleanup();
      mockNavigation.pathname = pathname;
      const placeholderRoute = render(
        <LanguageProvider>
          <Header />
        </LanguageProvider>,
      );
      const placeholderSessionActions = placeholderRoute.container.querySelector<HTMLElement>('[data-site-header-session-actions="true"]');

      expect(placeholderSessionActions).toBeEmptyDOMElement();
    }
  });
});
