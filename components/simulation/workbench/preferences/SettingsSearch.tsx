import { useRef } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';

export function SettingsSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { language } = useOptionalLanguage();
  const input = useRef<HTMLInputElement>(null);
  const label = language === 'ko' ? '설정 검색' : 'Search preferences';
  return <div className="preferences-search">
    <Search aria-hidden="true" />
    <Input ref={input} value={value} onChange={event => onChange(event.target.value)} placeholder={label} aria-label={label} />
    {value && <Button variant="ghost" size="icon" className="preferences-search-clear"
      aria-label={language === 'ko' ? '검색 지우기' : 'Clear search'} onClick={() => { onChange(''); input.current?.focus(); }}>
      <X aria-hidden="true" />
    </Button>}
  </div>;
}
