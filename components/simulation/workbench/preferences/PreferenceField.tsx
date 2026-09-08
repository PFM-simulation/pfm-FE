'use client';

import { useEffect, useId, useState } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useWorkbenchSettings } from '../useWorkbenchSettings';
import { PREFERENCE_OPTION_LABELS, type PreferenceField as FieldDefinition } from './preferenceMetadata';
import { UI_CHOICES, UI_NUMBER_RANGES, type UIPreferences } from './uiPreferences';
import { SettingsRow } from './SettingsRow';

/** Numeric fields keep incomplete typing local and only commit bounded values on blur/Enter. */
function NumericPreference({ id, value, range, onChange, describedBy }: {
  id: string; value: number; range: readonly [number, number, number]; onChange: (value: number) => void; describedBy?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const next = Number(draft);
    if (draft.trim() && Number.isFinite(next) && next >= range[0] && next <= range[1]) onChange(next);
    else setDraft(String(value));
  };
  return <Input id={id} type="number" min={range[0]} max={range[1]} step={range[2]} value={draft} aria-describedby={describedBy}
    onChange={event => setDraft(event.target.value)} onBlur={commit}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />;
}

export function PreferenceField({ field, highlighted = false }: { field: FieldDefinition; highlighted?: boolean }) {
  const id = useId();
  const { language } = useOptionalLanguage();
  const labelIndex = language === 'ko' ? 0 : 1;
  const { settings, setUIPreference } = useWorkbenchSettings();
  const value = settings.uiPreferences[field.key];
  const describedBy = field.hint ? `${id}-description` : undefined;
  let control;
  if (typeof value === 'boolean') {
    control = <Switch id={id} checked={value} aria-describedby={describedBy} onCheckedChange={next => setUIPreference(field.key, next)} />;
  } else if (field.key === 'scale') {
    const presets = [0.8, 0.9, 1, 1.1, 1.25, 1.5];
    control = <div className="preference-scale-controls">
      <Select value={String(value)} onValueChange={next => setUIPreference('scale', next === 'auto' ? 'auto' : Number(next))}>
        <SelectTrigger id={id} aria-describedby={describedBy}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">Auto</SelectItem>
          {presets.map(scale => <SelectItem key={scale} value={String(scale)}>{scale * 100}%</SelectItem>)}
          {typeof value === 'number' && !presets.includes(value) && <SelectItem value={String(value)}>{Math.round(value * 100)}%</SelectItem>}
        </SelectContent>
      </Select>
      <label className="preference-custom-scale">
        <span>{language === 'ko' ? '직접 지정 (%)' : 'Custom (%)'}</span>
        <NumericPreference id={`${id}-custom`} value={typeof value === 'number' ? Math.round(value * 100) : 100}
          range={[80, 150, 5]} onChange={next => setUIPreference('scale', next / 100)} />
      </label>
    </div>;
  } else if (field.key in UI_CHOICES) {
    const choices = UI_CHOICES[field.key as keyof typeof UI_CHOICES];
    control = <Select value={String(value)} onValueChange={next => setUIPreference(field.key, next as UIPreferences[typeof field.key])}>
      <SelectTrigger id={id} aria-describedby={describedBy}><SelectValue /></SelectTrigger>
      <SelectContent>{choices.map(choice => <SelectItem key={choice} value={choice}>{PREFERENCE_OPTION_LABELS[choice]?.[labelIndex] ?? choice}</SelectItem>)}</SelectContent>
    </Select>;
  } else {
    control = <NumericPreference id={id} value={Number(value)} describedBy={describedBy} range={UI_NUMBER_RANGES[field.key as keyof typeof UI_NUMBER_RANGES]}
      onChange={next => setUIPreference(field.key, next)} />;
  }
  return <SettingsRow id={id} label={field.label[labelIndex]} description={field.hint?.[labelIndex]}
    preferenceKey={field.key} highlighted={highlighted}>{control}</SettingsRow>;
}
