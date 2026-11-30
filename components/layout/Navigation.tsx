'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ChevronDown } from 'lucide-react';
import styles from './Navigation.module.css';

interface NavigationProps {
  currentPage: string;
  currentPath?: string;
}

export function Navigation({ currentPage, currentPath }: NavigationProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const firstSubItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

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
        { key: 'pfm-ide', path: '/pfm-ide', label: t('nav.pfmIde') },
        { key: 'paper-collecting-ai', path: 'https://paper-collecting-ai-nine.vercel.app/', label: 'Paper-Collecting-AI' },
      ]
    },
  ];
  const activePath = currentPath ?? '';

  const handleMouseEnter = (key: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setOpenDropdown(key);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => setOpenDropdown(null), 150);
  };

  const handleSubItemClick = (path: string) => {
    setOpenDropdown(null);
    if (path.startsWith('https://')) {
      window.location.assign(path);
      return;
    }
    router.push(path);
  };

  const closeDropdownAndRestoreFocus = (key: string) => {
    setOpenDropdown(null);
    triggerRefs.current[key]?.focus();
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return (
    <nav className="flex items-center" data-site-header-menu="true">
      {navItems.map((item) => (
        <div
          key={item.key}
          className="relative"
          onMouseEnter={() => item.subItems && handleMouseEnter(item.key)}
          onMouseLeave={handleMouseLeave}
          onFocusCapture={() => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setOpenDropdown(null);
            }
          }}
          onKeyDownCapture={(event) => {
            if (item.subItems && event.key === 'Escape' && openDropdown === item.key) {
              event.preventDefault();
              closeDropdownAndRestoreFocus(item.key);
            }
          }}
        >
          {item.subItems ? (
            <div className="relative">
              <button
                ref={(element) => {
                  triggerRefs.current[item.key] = element;
                }}
                id={`navigation-${item.key}-trigger`}
                type="button"
                className={`flex min-h-11 items-center gap-1 whitespace-nowrap px-2 py-4 text-base font-medium transition-all duration-200 motion-reduce:transition-none min-[1440px]:px-4 min-[1440px]:text-lg ${
                  currentPage === item.key || (item.key === 'simulation' && (activePath === '/simulation2' || activePath.startsWith('/simulation2/') || activePath === '/lab-meeting' || activePath === '/experiment-board' || activePath === '/pfm-ide'))
                    ? 'text-primary border-b-2 border-primary'
                    : 'text-foreground hover:text-primary'
                }`}
                aria-expanded={openDropdown === item.key}
                aria-controls={`navigation-${item.key}-submenu`}
                onClick={() => setOpenDropdown(item.key)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setOpenDropdown(item.key);
                    requestAnimationFrame(() => firstSubItemRefs.current[item.key]?.focus());
                  }
                }}
              >
                {item.label}
                <ChevronDown className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${openDropdown === item.key ? 'rotate-180' : ''}`} />
              </button>

              <div
                id={`navigation-${item.key}-submenu`}
                role="group"
                aria-labelledby={`navigation-${item.key}-trigger`}
                data-open={openDropdown === item.key}
                aria-hidden={openDropdown !== item.key}
                ref={(element) => {
                  // React 18 does not serialize the native inert boolean attribute.
                  element?.toggleAttribute('inert', openDropdown !== item.key);
                }}
                className={`${styles.dropdown} absolute left-0 top-full z-50 min-w-48 rounded-lg border border-border bg-background py-2 shadow-lg`}
              >
                {item.subItems.map((subItem, index) => {
                  const isActiveSubItem = activePath === subItem.path;

                  return (
                    <button
                      key={subItem.key}
                      ref={index === 0 ? (element) => {
                        firstSubItemRefs.current[item.key] = element;
                      } : undefined}
                      type="button"
                      onClick={() => handleSubItemClick(subItem.path)}
                      className={`min-h-11 w-full px-4 py-3 text-left text-sm font-medium transition-colors duration-150 hover:bg-primary/5 hover:text-primary motion-reduce:transition-none ${
                        isActiveSubItem ? 'bg-primary/5 text-primary font-semibold' : ''
                      }`}
                      aria-current={isActiveSubItem ? 'page' : undefined}
                    >
                      {subItem.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <Link
              href={item.path}
              className={`block min-h-11 whitespace-nowrap px-2 py-4 text-base font-medium transition-all duration-200 motion-reduce:transition-none min-[1440px]:px-4 min-[1440px]:text-lg ${
                (currentPage === item.key || (item.key === 'home' && currentPage === ''))
                  ? 'text-primary border-b-2 border-primary'
                  : 'text-foreground hover:text-primary'
              }`}
            >
              {item.label}
            </Link>
          )}
        </div>
      ))}
    </nav>
  );
}
