import type { ReactNode } from 'react';
import { VisualizationSettings } from './VisualizationSettings';
import { Bell, Settings } from 'lucide-react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import { AdvancedSettings } from './AdvancedSettings';
import { PreferenceField } from './PreferenceField';
import { ShortcutSettings } from './ShortcutSettings';
import { SettingsRow } from './SettingsRow';
import { SettingsSection } from './SettingsSection';
import { PREFERENCE_FIELDS, type PreferenceCategory } from './preferenceMetadata';
import { PREFERENCE_SECTIONS, matchesPreferenceField, matchesPreferenceSection } from './preferenceSections';

/** Only the selected category is mounted; controls retain the existing preference actions. */
export function SettingsContent({ category, search, visualizationContent }: { category: PreferenceCategory; search: string; visualizationContent?: ReactNode }) {
  const { language, setLanguage } = useOptionalLanguage();
  const korean = language === 'ko';
  return <>
    {PREFERENCE_SECTIONS[category].map((section, index) => {
      const sectionMatch = Boolean(search.trim()) && matchesPreferenceSection(search, category, section);
      return <SettingsSection key={section.key} title={section.label[korean ? 0 : 1]} initiallyOpen={index === 0} highlighted={sectionMatch || section.fields.some(key => Boolean(search.trim()) && matchesPreferenceField(search, key))}>
        {section.extra === 'language' && <SettingsRow id="preferences-language" label={korean ? '표시 언어' : 'Display language'}
          description={korean ? '화면에 표시할 언어를 선택합니다.' : 'Choose the language used in the interface.'} highlighted={sectionMatch}>
          <Select value={language} onValueChange={value => { if (value === 'ko' || value === 'en') setLanguage(value); }}>
            <SelectTrigger id="preferences-language" aria-describedby="preferences-language-description"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="ko">한국어</SelectItem><SelectItem value="en">English</SelectItem></SelectContent>
          </Select>
        </SettingsRow>}
        {section.extra === 'visualization' && (visualizationContent ?? <VisualizationSettings />)}
        {section.extra === 'shortcuts' && <ShortcutSettings />}
        {section.fields.map(key => <PreferenceField key={key} field={PREFERENCE_FIELDS.find(field => field.key === key)!}
          highlighted={sectionMatch || (Boolean(search.trim()) && matchesPreferenceField(search, key))} />)}
        {section.extra === 'preview' && <div className="preferences-preview">
          <span>{korean ? '미리보기' : 'Preview'}</span><Button variant="outline"><Settings aria-hidden="true" />{korean ? '버튼' : 'Button'}</Button><code>UI 0123456789</code>
        </div>}
        {section.extra === 'toast' && <Button variant="outline" onClick={() => toast({ title: korean ? '알림 미리보기' : 'Toast preview',
          description: korean ? '현재 알림 설정이 적용됩니다.' : 'Your current toast preferences apply.' })}>
          <Bell aria-hidden="true" />{korean ? '알림 미리보기' : 'Preview toast'}
        </Button>}
        {section.extra === 'transfer' && <AdvancedSettings />}
      </SettingsSection>;
    })}
  </>;
}
