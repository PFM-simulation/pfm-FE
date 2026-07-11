'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ChevronDown, Menu, X, Globe } from 'lucide-react';

export function MobileNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const { language, t, toggleLanguage } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [expandedItems, setExpandedItems] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => { document.body.style.overflow = 'unset'; };
  }, [isOpen]);

  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  const navItems = [
    { key: 'home', path: '/', label: t('nav.home') },
    { key: 'introduction', path: '/introduction', label: t('nav.introduction') },
    {
      key: 'people',
      label: t('nav.people'),
      subItems: [
        { key: 'professor', path: '/people/professor', label: t('nav.professor') },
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
        { key: 'dev-login', path: '/pfm_chat/login', label: t('nav.login') }
      ]
    },
  ];

  const handleItemClick = (path: string) => {
    router.push(path);
    setIsOpen(false);
  };

  const toggleExpanded = (key: string) => {
    setExpandedItems(prev =>
      prev.includes(key) ? prev.filter(item => item !== key) : [...prev, key]
    );
  };

  const menuContent = (
    <div className="fixed inset-0 z-[10000] flex justify-end">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300"
        onClick={() => setIsOpen(false)}
      />

      <div className="relative h-full w-[min(22rem,calc(100vw-2rem))] bg-white dark:bg-zinc-950 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
        <div className="p-5 flex items-center justify-between border-b">
          <div>
            <h2 className="text-xl font-bold text-blue-900 dark:text-blue-400">CMSL</h2>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest">{t('nav.mobile.navigation')}</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsOpen(false)}
            aria-label={t('nav.mobile.navigation')}
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-1">
          {navItems.map((item) => (
            <div key={item.key}>
              {item.subItems ? (
                <div className="mb-1">
                  <Button
                    variant="ghost"
                    onClick={() => toggleExpanded(item.key)}
                    className="w-full justify-between text-base font-semibold h-12 px-3"
                  >
                    {item.label}
                    <ChevronDown className={`h-4 w-4 transition-transform ${expandedItems.includes(item.key) ? 'rotate-180' : ''}`} />
                  </Button>
                  {expandedItems.includes(item.key) && (
                    <div className="ml-4 mt-1 border-l-2 border-zinc-100 space-y-1">
                      {item.subItems.map((sub) => (
                        <Button
                          key={sub.key}
                          variant="ghost"
                          onClick={() => handleItemClick(sub.path)}
                          className={`w-full justify-start text-sm h-10 px-4 ${pathname === sub.path ? 'text-blue-600 bg-blue-50' : 'text-zinc-600'}`}
                        >
                          {sub.label}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <Button
                  variant="ghost"
                  onClick={() => handleItemClick(item.path)}
                  className={`w-full justify-start text-base font-semibold h-12 px-3 mb-1 ${pathname === item.path ? 'bg-blue-50 text-blue-700' : 'text-zinc-800'}`}
                >
                  {item.label}
                </Button>
              )}
            </div>
          ))}
        </nav>

        <div className="p-5 border-t bg-zinc-50 dark:bg-zinc-900/50">
          <Button variant="outline" className="w-full gap-2" onClick={toggleLanguage}>
            <Globe className="h-4 w-4" />
            {language === 'en' ? t('language.switchToKorean') : t('language.switchToEnglish')}
          </Button>
          <div className="mt-4 text-[10px] text-zinc-400 text-center leading-relaxed">
            {t('footer.lab')}<br />{t('footer.univ')}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="h-10 w-10 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => setIsOpen(true)}
        aria-label={t('nav.mobile.navigation')}
      >
        <Menu className="h-6 w-6" />
      </Button>

      {isOpen && mounted && createPortal(menuContent, document.body)}
    </>
  );
}
