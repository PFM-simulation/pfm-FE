import { Accessibility, Bell, ChevronRight, Keyboard, Monitor, PanelsTopLeft, Settings, SlidersHorizontal } from 'lucide-react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { SettingsSearch } from './SettingsSearch';
import { PREFERENCE_CATEGORIES, type PreferenceCategory } from './preferenceMetadata';

const CATEGORY_ICONS = { visualization: Monitor, general: Settings, appearance: Monitor, layout: PanelsTopLeft,
  keyboard: Keyboard, notifications: Bell, accessibility: Accessibility, advanced: SlidersHorizontal };

export function SettingsSidebar({ search, onSearch, categories, selected, onSelect, contentId }: {
  search: string; onSearch: (search: string) => void; categories: typeof PREFERENCE_CATEGORIES;
  selected?: PreferenceCategory; onSelect: (category: PreferenceCategory) => void; contentId: string;
}) {
  const { language } = useOptionalLanguage();
  const index = language === 'ko' ? 0 : 1;
  return <>
    <SettingsSearch value={search} onChange={onSearch} />
    <nav className="preferences-category-nav" aria-label={language === 'ko' ? '설정 카테고리' : 'Settings categories'}>
      {categories.map(category => {
        const Icon = CATEGORY_ICONS[category.key];
        return <button type="button" key={category.key} className="preferences-nav-item"
          aria-current={selected === category.key ? 'page' : undefined} aria-controls={contentId}
          onClick={() => onSelect(category.key)}>
          <Icon aria-hidden="true" /><span>{category.label[index]}</span>
          <ChevronRight className="preferences-nav-chevron" aria-hidden="true" />
        </button>;
      })}
    </nav>
    {search.trim() && <p className="preferences-search-status" role="status">
      {categories.length ? (language === 'ko' ? `${categories.length}개 카테고리에서 찾았습니다.` : `Found in ${categories.length} categories.`)
        : (language === 'ko' ? '일치하는 설정이 없습니다.' : 'No matching preferences.')}
    </p>}
  </>;
}
