'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Navigation } from '@/components/layout/Navigation';
import { MobileNavigation } from '@/components/layout/MobileNavigation';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { logout } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { LogOut } from 'lucide-react';

export function Header() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const currentPage = pathname.split('/')[1] || 'home';
  const showPfmLogout = pathname === '/simulation2' || pathname.startsWith('/simulation2/');

  return (
    <header className={cn(
      'sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/80 transition-all duration-200',
      showPfmLogout && 'pfm-workbench-header border-slate-200/80 bg-white/95 supports-[backdrop-filter]:bg-white/90',
    )}>
      <div className={cn(
        'container flex h-16 items-center justify-between px-4 sm:h-20 xl:px-8',
        showPfmLogout && 'h-12 sm:h-14',
      )} data-pfm-global-header-primary="true">
        <div className={cn('flex items-center gap-4 sm:gap-8', showPfmLogout && 'gap-3 sm:gap-4')}>
          <Link
            href="/"
            className={cn(
              'group flex flex-shrink-0 items-center justify-center',
              showPfmLogout && 'min-h-11 min-w-11',
            )}
          >
            <Image
              src="/cmsl_logo.svg"
              alt="CMSL Logo"
              width={48}
              height={48}
              className={cn(
                'h-10 w-auto transition-transform group-hover:scale-105 sm:h-12',
                showPfmLogout && 'h-8 sm:h-9',
              )}
              priority
            />
          </Link>
          <div className={cn(
            'hidden flex-col items-start leading-tight sm:flex',
            showPfmLogout && 'max-md:hidden',
          )}>
            <span className={cn(
              'text-sm font-semibold tracking-tight text-foreground/80 lg:text-[15px]',
              showPfmLogout && 'text-xs lg:text-sm',
            )}>
              {t('header.line1')}
            </span>
            <span className={cn(
              'text-sm font-semibold tracking-tight text-foreground/80 lg:text-[15px]',
              showPfmLogout && 'text-xs text-muted-foreground lg:text-sm',
            )}>
              {t('header.line2')}
            </span>
          </div>
        </div>

        <div className={cn(
          'hidden items-center',
          showPfmLogout ? 'min-[1366px]:flex' : 'min-[1280px]:flex',
        )}>
          <Navigation currentPage={currentPage} currentPath={pathname} />
          {showPfmLogout && (
            <div className="ml-3 pl-3 border-l h-6 flex items-center">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 px-2 text-xs font-medium text-muted-foreground hover:text-primary"
                onClick={() => void logout()}
              >
                <LogOut className="h-3.5 w-3.5" />
                {t('logout')}
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className={cn(
        'fixed top-4 right-4 z-50 flex items-center gap-2',
        showPfmLogout
          ? 'pfm-workbench-mobile-actions absolute right-2 top-0.5 flex h-11 items-center sm:right-3 sm:top-1.5 min-[1366px]:hidden'
          : 'min-[1280px]:hidden',
      )}>
        {showPfmLogout && (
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
