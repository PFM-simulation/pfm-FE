'use client';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { SettingsSidebar } from './SettingsSidebar';
import { SettingsContent } from './SettingsContent';
import { filterPreferenceCategories } from './preferenceSections';
import type { PreferenceCategory } from './preferenceMetadata';

/** Local navigation/search state; the shared provider still owns persistent preferences. */
export function SettingsWorkspace({ initialCategory = 'general', visualizationContent }: { initialCategory?: PreferenceCategory; visualizationContent?: ReactNode }) {
  const { language } = useOptionalLanguage();
  const contentId = useId();
  const [selected, setSelected] = useState<PreferenceCategory>(initialCategory);
  const [search, setSearch] = useState('');
  const [mobileDetail, setMobileDetail] = useState(initialCategory !== 'general');
  const categories = useMemo(() => filterPreferenceCategories(search), [search]);
  const active = categories.find(category => category.key === selected) ?? categories[0];
  const sidebar = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const focusTarget = useRef<'content' | 'sidebar' | null>(null);

  useEffect(() => {
    if (focusTarget.current === 'content') heading.current?.focus({ preventScroll: true });
    if (focusTarget.current === 'sidebar') sidebar.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')?.focus();
    focusTarget.current = null;
    const matched = scroll.current?.querySelector<HTMLElement>('[data-search-match="true"]');
    if (matched && search.trim()) matched.scrollIntoView?.({ block: 'nearest' });
    else if (scroll.current) scroll.current.scrollTop = 0;
  }, [active?.key, mobileDetail, search]);

  return <div className="preferences-body" data-mobile-detail={mobileDetail}>
    <aside className="preferences-sidebar" ref={sidebar}>
      <SettingsSidebar search={search} onSearch={setSearch} categories={categories} selected={active?.key} contentId={contentId}
        onSelect={category => { focusTarget.current = 'content'; setSelected(category); setMobileDetail(true); }} />
    </aside>
    <section id={contentId} className="preferences-detail" aria-labelledby={`${contentId}-title`}>
      <header className="preferences-content-header">
        <Button variant="ghost" className="preferences-back" onClick={() => { focusTarget.current = 'sidebar'; setMobileDetail(false); }}>
          <ArrowLeft aria-hidden="true" />{language === 'ko' ? '카테고리 목록' : 'All categories'}
        </Button>
        <h2 id={`${contentId}-title`} ref={heading} tabIndex={-1}>
          {active ? active.label[language === 'ko' ? 0 : 1] : (language === 'ko' ? '검색 결과' : 'Search results')}
        </h2>
        {active && <p>{active.description[language === 'ko' ? 0 : 1]}</p>}
      </header>
      <div className="preferences-content-scroll" ref={scroll} key={active?.key}>
        {active ? <SettingsContent category={active.key} search={search} visualizationContent={visualizationContent} />
          : <p className="preferences-empty">{language === 'ko' ? '다른 검색어로 찾아보세요.' : 'Try another search term.'}</p>}
      </div>
    </section>
  </div>;
}
