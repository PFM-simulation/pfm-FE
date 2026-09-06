'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Navigation } from '@/components/layout/Navigation';
import { MobileNavigation } from '@/components/layout/MobileNavigation';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { logout } from '@/lib/auth';
import { Globe, LogOut } from 'lucide-react';
import styles from './Header.module.css';

function isAuthenticatedAppRoute(pathname: string) {
  return pathname === '/simulation2' || pathname.startsWith('/simulation2/');
}

export function Header() {
  const pathname = usePathname();
  const { language, toggleLanguage, t } = useLanguage();
  const hideHeader = pathname === '/pfm_chat/login' || pathname === '/simulation2';
  const currentPage = pathname.split('/')[1] || 'home';
  const showAuthenticatedLogout = isAuthenticatedAppRoute(pathname);

  if (hideHeader) return null;

  return (
    <header
      className="sticky top-0 z-50 w-full border-b bg-background transition-all duration-200"
      data-site-header="true"
    >
      <div
        className={`mx-auto flex h-[60px] w-full max-w-[1480px] items-center px-4 xl:px-8 ${
          !showAuthenticatedLogout
            ? styles.publicHeaderRow
            : ''
        }`}
        data-pfm-global-header-primary="true"
      >
        <div className="flex shrink-0 items-center gap-4 sm:gap-8 min-[1280px]:min-w-0 min-[1280px]:gap-4 min-[1600px]:gap-8">
          <Link
            href="/"
            className="group flex flex-shrink-0 items-center justify-center"
          >
            <Image
              src="/images/logo1-removebg.png"
              alt="CMSL Logo"
              width={96}
              height={54}
              className="h-10 transition-transform group-hover:scale-105 sm:h-12"
              style={{ width: 'auto' }}
              priority
            />
          </Link>
          <div className="hidden flex-col items-start leading-tight sm:flex min-[1280px]:hidden min-[1280px]:min-w-0 min-[1600px]:flex">
            <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-foreground/80 lg:text-[15px] min-[1280px]:max-w-full min-[1280px]:truncate min-[1280px]:text-xs min-[1440px]:text-[15px]">
              {t('header.line1')}
            </span>
            <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-foreground/80 lg:text-[15px] min-[1280px]:max-w-full min-[1280px]:truncate min-[1280px]:text-xs min-[1440px]:text-[15px]">
              {t('header.line2')}
            </span>
          </div>
        </div>

        <div
          className={`hidden items-center min-[1280px]:flex ${showAuthenticatedLogout ? 'ml-auto' : ''}`}
          data-site-header-navigation="true"
        >
          <Navigation currentPage={currentPage} currentPath={pathname} />
        </div>

        <div
          className="ml-2 hidden flex-none items-center justify-end gap-1 min-[1280px]:flex"
          data-site-header-actions="true"
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={toggleLanguage}
            className="min-h-11 gap-1 px-2 font-semibold text-muted-foreground hover:text-primary"
            aria-label={t(language === 'en' ? 'language.switchToKorean' : 'language.switchToEnglish')}
            data-site-language-toggle="true"
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            {t(language === 'en' ? 'language.current.en' : 'language.current.ko')}
          </Button>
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
