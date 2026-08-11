'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Navigation } from '@/components/layout/Navigation';
import { MobileNavigation } from '@/components/layout/MobileNavigation';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { logout } from '@/lib/auth';
import { LogOut } from 'lucide-react';

function isAuthenticatedAppRoute(pathname: string) {
  const isPfmSimulationRoute = pathname === '/simulation2' || pathname.startsWith('/simulation2/');
  const isCmslClusterRoute = pathname === '/cmsl-cluster'
    || pathname === '/cmsl-cluster/lab'
    || pathname.startsWith('/cmsl-cluster/lab/');

  return isPfmSimulationRoute || isCmslClusterRoute;
}

export function Header() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const currentPage = pathname.split('/')[1] || 'home';
  const showAuthenticatedLogout = isAuthenticatedAppRoute(pathname);

  return (
    <header
      className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/80 transition-all duration-200"
      data-site-header="true"
    >
      <div
        className="container flex h-16 items-center px-4 sm:h-20 xl:px-8"
        data-pfm-global-header-primary="true"
      >
        <div className="flex items-center gap-4 sm:gap-8 min-[1280px]:gap-4 min-[1440px]:gap-8">
          <Link
            href="/"
            className="group flex flex-shrink-0 items-center justify-center"
          >
            <Image
              src="/cmsl_logo.svg"
              alt="CMSL Logo"
              width={48}
              height={48}
              className="h-10 w-auto transition-transform group-hover:scale-105 sm:h-12"
              priority
            />
          </Link>
          <div className="hidden flex-col items-start leading-tight sm:flex">
            <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-foreground/80 lg:text-[15px] min-[1280px]:text-xs min-[1440px]:text-[15px]">
              {t('header.line1')}
            </span>
            <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-foreground/80 lg:text-[15px] min-[1280px]:text-xs min-[1440px]:text-[15px]">
              {t('header.line2')}
            </span>
          </div>
        </div>

        <div
          className="ml-auto hidden items-center min-[1280px]:flex"
          data-site-header-navigation="true"
        >
          <Navigation currentPage={currentPage} currentPath={pathname} />
        </div>

        <div
          className="ml-2 hidden h-11 w-12 flex-none items-center justify-end min-[1280px]:flex min-[1440px]:ml-4 min-[1440px]:w-24"
          data-site-header-session-actions="true"
        >
          {showAuthenticatedLogout && (
            <div className="flex h-6 w-full items-center justify-end border-l pl-2 min-[1440px]:pl-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 px-2 text-xs font-medium text-muted-foreground hover:text-primary"
                onClick={() => void logout()}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="sr-only min-[1440px]:not-sr-only">{t('logout')}</span>
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="fixed right-4 top-4 z-50 flex items-center gap-2 min-[1280px]:hidden">
        {showAuthenticatedLogout && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-10 min-h-11 min-w-11 gap-1.5 px-2 text-xs font-medium text-muted-foreground hover:text-primary"
            onClick={() => void logout()}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('logout')}</span>
          </Button>
        )}
        <MobileNavigation />
      </div>
    </header>
  );
}
