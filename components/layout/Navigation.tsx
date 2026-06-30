'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ChevronDown, Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface NavigationProps {
  currentPage: string;
}

export function Navigation({ currentPage }: NavigationProps) {
  const router = useRouter();
  const { language, t, toggleLanguage } = useLanguage();
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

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
      label: t('nav.pfm_tools'),
      subItems: [
        { key: 'simulation2', path: '/simulation2', label: t('nav.pfm_ai_chat') },
        { key: 'dev-login', path: '/pfm_chat/login', label: t('nav.login') },
      ]
    },
  ];

  const handleMouseEnter = (key: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setOpenDropdown(key);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => setOpenDropdown(null), 150);
  };

  const handleSubItemClick = (path: string) => {
    router.push(path);
    setOpenDropdown(null);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return (
    <nav className="flex items-center">
      {navItems.map((item) => (
        <div
          key={item.key}
          className="relative"
          onMouseEnter={() => item.subItems && handleMouseEnter(item.key)}
          onMouseLeave={handleMouseLeave}
        >
          {item.subItems ? (
            <div className="relative">
              <div
                className={`px-4 py-4 text-lg font-medium cursor-pointer transition-all duration-200 flex items-center gap-1 ${
                  currentPage === item.key
                    ? 'text-primary bg-primary/5 border-b-2 border-primary'
                    : 'text-foreground hover:text-primary hover:bg-primary/5'
                }`}
              >
                {item.label}
                <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${openDropdown === item.key ? 'rotate-180' : ''}`} />
              </div>

              {openDropdown === item.key && (
                <div className="absolute top-full left-0 min-w-48 bg-background border border-border rounded-lg shadow-lg z-50 py-2 animate-in slide-in-from-top-2 duration-200">
                  {item.subItems.map((subItem) => (
                    <button
                      key={subItem.key}
                      onClick={() => handleSubItemClick(subItem.path)}
                      className="w-full text-left px-4 py-3 text-sm font-medium hover:bg-primary/5 hover:text-primary transition-colors duration-150"
                    >
                      {subItem.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <Link
              href={item.path}
              className={`px-4 py-4 text-lg font-medium cursor-pointer transition-all duration-200 block ${
                (currentPage === item.key || (item.key === 'home' && currentPage === ''))
                  ? 'text-primary bg-primary/5 border-b-2 border-primary'
                  : 'text-foreground hover:text-primary hover:bg-primary/5'
              }`}
            >
              {item.label}
            </Link>
          )}
        </div>
      ))}

      <div className="ml-4 pl-4 border-l h-6 flex items-center">
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleLanguage}
          className="font-semibold text-muted-foreground hover:text-primary gap-1 px-2"
          title={language === 'en' ? t('mobile.switch_to_korean') : t('mobile.switch_to_english')}
        >
          <Globe className="w-4 h-4" />
          {language === 'en' ? 'KO' : 'EN'}
        </Button>
      </div>
    </nav>
  );
}
