'use client';

import { useEffect, useId, useState } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { encodeCustomFieldSelection } from './vtkCustomField';
import { interfaceOverlayExpression } from './vtkInterfaceOverlay';

export function InterfaceOverlayControl({ baseField, enabled, threshold, onFieldChange }: {
  baseField: string; enabled: boolean; threshold: number; onFieldChange: (field: string) => void;
}) {
  const id = useId();
  const { language } = useOptionalLanguage();
  const en = language === 'en';
  const [draft, setDraft] = useState(String(threshold));
  useEffect(() => { setDraft(String(threshold)); }, [threshold]);
  const value = Number(draft);
  const valid = draft.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 0.5;
  const apply = () => { if (valid) onFieldChange(encodeCustomFieldSelection(interfaceOverlayExpression(baseField, value))); };
  return <div className="min-w-0 space-y-1.5 text-xs" data-testid="interface-overlay-control">
    <label className="flex min-h-9 items-center gap-2 [@media(pointer:coarse)]:min-h-11">
      <input type="checkbox" checked={enabled} onChange={event => {
        onFieldChange(event.target.checked ? encodeCustomFieldSelection(interfaceOverlayExpression(baseField, threshold)) : baseField);
      }} />
      {en ? 'Black rP2 interfaces' : 'rP2 계면을 검정색으로 표시'}
    </label>
    {enabled && <>
      <label htmlFor={id}>{en ? 'rP2 threshold' : 'rP2 임계값'}</label>
      <div className="flex min-w-0 gap-1">
        <Input id={id} type="number" min="0" max="0.5" step="0.01" value={draft}
          className="h-9 min-w-0 [@media(pointer:coarse)]:h-11" aria-invalid={!valid}
          onChange={event => setDraft(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); apply(); }
          }} />
        <Button type="button" size="sm" className="h-9 [@media(pointer:coarse)]:h-11" disabled={!valid} onClick={apply}>
          {en ? 'Apply' : '적용'}
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">{en
        ? 'Above threshold: black. Else: show the ID field. Colors denote IDs, not phase fractions.'
        : '임계값 초과 영역은 검정색, 나머지는 ID 색을 표시합니다. 색은 상분율을 뜻하지 않습니다.'}</p>
      {!valid && <p role="alert">{en ? 'Enter a value from 0 to 0.5.' : '0부터 0.5 사이 값을 입력하세요.'}</p>}
    </>}
  </div>;
}
