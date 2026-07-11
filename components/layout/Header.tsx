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
      showPfmLogout && 'pfm-workbench-header',
    )}>
      <div className="container flex items-center justify-between h-16 sm:h-20 px-4 xl:px-8">
        <div className="flex items-center gap-4 sm:gap-8">
          <Link href="/" className="flex-shrink-0 group">
            <Image
              src="/cmsl_logo.svg"
              alt="CMSL Logo"
              width={48}
              height={48}
              className="h-10 sm:h-12 w-auto transition-transform group-hover:scale-105"
              priority
            />
          </Link>
          <div className="hidden sm:flex flex-col items-start leading-tight">
            <span className="font-semibold text-sm lg:text-[15px] text-foreground/80 tracking-tight">
              {t('header.line1')}
            </span>
            <span className="font-semibold text-sm lg:text-[15px] text-foreground/80 tracking-tight">
              {t('header.line2')}
            </span>
          </div>
        </div>

        <div className="hidden min-[1280px]:flex items-center">
          <Navigation currentPage={currentPage} />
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
        'fixed top-4 right-4 z-50 flex items-center gap-2 min-[1280px]:hidden',
        showPfmLogout && 'pfm-workbench-mobile-actions',
      )}>
        {showPfmLogout && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-10 gap-1.5 bg-background/90 px-3 text-xs font-medium shadow-sm backdrop-blur"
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
