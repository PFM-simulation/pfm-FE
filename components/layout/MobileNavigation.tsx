'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ChevronDown, Menu, X, Globe } from 'lucide-react';
import styles from './MobileNavigation.module.css';

export function MobileNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const { language, t, toggleLanguage } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [expandedItems, setExpandedItems] = useState<string[]>([]);
  const desktopNavigationMediaQuery = '(min-width: 1280px)';

  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mediaQuery = window.matchMedia(desktopNavigationMediaQuery);
    const closeAtDesktopNavigation = (matches: boolean) => {
      if (matches) setIsOpen(false);
    };
    const handleMediaChange = (event: MediaQueryListEvent) => closeAtDesktopNavigation(event.matches);
    closeAtDesktopNavigation(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleMediaChange);
    return () => mediaQuery.removeEventListener('change', handleMediaChange);
  }, [desktopNavigationMediaQuery]);

  const navItems = [
    { key: 'home', path: '/', label: t('nav.home') },
    { key: 'introduction', path: '/introduction', label: t('nav.introduction') },
    {
      key: 'people',
      label: t('nav.people'),
      subItems: [
        { key: 'professor', path: '/people/professor', label: t('nav.professor') },
        { key: 'emeritus', path: '/people/emeritus', label: t('nav.emeritus') },
        { key: 'members', path: '/people/members', label: t('nav.members') },
        { key: 'alumni', path: '/people/alumni', label: t('nav.alumni') }
      ]
    },
    {
      key: 'research',
      label: t('nav.research'),
      subItems: [
        { key: 'pfm', path: '/research/pfm', label: t('nav.research.pfm') },
        { key: 'films', path: '/research/films', label: t('nav.research.films') },
        { key: 'biodegradable', path: '/research/biodegradable', label: t('nav.research.biodegradable') }
      ]
    },
    { key: 'publications', path: '/publications', label: t('nav.publications') },
    {
      key: 'board',
      label: t('nav.board'),
      subItems: [
        { key: 'news', path: '/board/news', label: t('nav.news') },
        { key: 'gallery', path: '/board/gallery', label: t('nav.gallery') }
      ]
    },
    { key: 'contact', path: '/contact', label: t('nav.contact') },
    {
      key: 'simulation',
      label: t('nav.simulation.tools'),
      subItems: [
        { key: 'simulation2', path: '/simulation2', label: t('nav.simulation.chat') },
        { key: 'lab-meeting', path: '/lab-meeting', label: t('nav.labMeeting') },
        { key: 'experiment-board', path: '/experiment-board', label: t('nav.experimentBoard') },
        { key: 'paper-collecting-ai', path: 'https://paper-collecting-ai-nine.vercel.app/', label: 'Paper-Collecting-AI' },
      ],
    },
  ];

  const handleItemClick = (path: string) => {
    setIsOpen(false);
    if (path.startsWith('https://')) {
      window.location.assign(path);
      return;
    }
    router.push(path);
  };

  const toggleExpanded = (key: string) => {
    setExpandedItems(prev =>
      prev.includes(key) ? prev.filter(item => item !== key) : [...prev, key]
    );
  };

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          aria-label={t('nav.mobile.navigation')}
        >
          <Menu className="h-6 w-6" />
        </Button>
      </SheetTrigger>

      <SheetContent
        side="right"
        className="z-[10000] flex h-full w-[min(22rem,calc(100vw-2rem))] max-w-none flex-col gap-0 border-l-0 bg-white p-0 shadow-2xl data-[state=open]:duration-300 data-[state=closed]:duration-200 motion-reduce:transition-none motion-reduce:data-[state=closed]:animate-none motion-reduce:data-[state=open]:animate-none dark:bg-zinc-950 [&>button:last-child]:hidden"
        overlayClassName="z-[9999] bg-black/60 backdrop-blur-sm duration-200 motion-reduce:animate-none"
        onCloseAutoFocus={(event) => {
          if (typeof window.matchMedia !== 'function' || !window.matchMedia(desktopNavigationMediaQuery).matches) return;
          event.preventDefault();
          requestAnimationFrame(() => document.querySelector<HTMLElement>('header a[href="/"]')?.focus());
        }}
      >
        <SheetHeader className="flex-row items-center justify-between space-y-0 border-b p-5 text-left">
          <SheetTitle className="text-xl font-bold text-blue-900 dark:text-blue-400">CMSL</SheetTitle>
          <SheetClose asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-10 w-10 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              aria-label={t('simulation2.close')}
            >
              <X className="h-5 w-5" />
            </Button>
          </SheetClose>
        </SheetHeader>

        <nav className="flex-1 space-y-1 overflow-y-auto p-4" aria-label={t('nav.mobile.navigation')}>
          {navItems.map((item) => (
            <div key={item.key}>
              {item.subItems ? (
                <div className="mb-1">
                  <Button
                    variant="ghost"
                    onClick={() => toggleExpanded(item.key)}
                    className="w-full justify-between text-base font-semibold h-12 px-3"
                    aria-expanded={expandedItems.includes(item.key)}
                    aria-controls={`mobile-navigation-${item.key}`}
                  >
                    {item.label}
                    <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${expandedItems.includes(item.key) ? 'rotate-180' : ''}`} />
                  </Button>
                  <div
                    id={`mobile-navigation-${item.key}`}
                    className={styles.submenu}
                    data-open={expandedItems.includes(item.key)}
                    aria-hidden={!expandedItems.includes(item.key)}
                    ref={(element) => {
                      element?.toggleAttribute('inert', !expandedItems.includes(item.key));
                    }}
                  >
                    <div className={styles.submenuClip}>
                      <div className={styles.submenuItems}>
                        {item.subItems.map((sub) => {
                          const isActive = pathname === sub.path;

                          return (
                            <Button
                              key={sub.key}
                              variant="ghost"
                              onClick={() => handleItemClick(sub.path)}
                              className={`min-h-11 w-full justify-start px-4 text-sm ${isActive ? 'text-blue-600 bg-blue-50' : 'text-zinc-600'}`}
                              aria-current={isActive ? 'page' : undefined}
                            >
                              {sub.label}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <Button
                  variant="ghost"
                  onClick={() => handleItemClick(item.path)}
                  className={`w-full justify-start text-base font-semibold h-12 px-3 mb-1 ${pathname === item.path ? 'bg-blue-50 text-blue-700' : 'text-zinc-800'}`}
                  aria-current={pathname === item.path ? 'page' : undefined}
                >
                  {item.label}
                </Button>
              )}
            </div>
          ))}
        </nav>

        <div className="border-t bg-zinc-50 p-5 dark:bg-zinc-900/50">
          <Button variant="outline" className="min-h-11 w-full gap-2" onClick={toggleLanguage}>
            <Globe className="h-4 w-4" />
            {language === 'en' ? t('language.switchToKorean') : t('language.switchToEnglish')}
          </Button>
          <div className="mt-4 text-center text-[10px] leading-relaxed text-zinc-400">
            {t('footer.lab')}<br />{t('footer.univ')}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
