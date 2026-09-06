'use client';

import { useState } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useWorkbenchSettings } from '../useWorkbenchSettings';
import { WORKBENCH_SHORTCUT_KEYS, type WorkbenchShortcutKey } from '../workbenchSettingsStorage';
import type { WorkbenchTab } from '../types';
import { SettingsRow } from './SettingsRow';

const ACTIONS: Array<{ key: WorkbenchTab; ko: string; en: string }> = [
  { key: 'chat', ko: 'Chat / Parameters', en: 'Chat / Parameters' },
  { key: 'parameters', ko: 'Parameters (모바일)', en: 'Parameters (mobile)' },
  { key: 'results', ko: '실행', en: 'Run' },
  { key: 'nodeMonitoring', ko: '컴퓨팅 자원', en: 'Computing resources' },
];

/** Edits the existing Alt+number bindings while preventing silent reassignment of an occupied key. */
export function ShortcutSettings() {
  const { language } = useOptionalLanguage();
  const { settings, setKeyboardShortcutsEnabled, setShortcutBinding, resetShortcuts } = useWorkbenchSettings();
  const [conflict, setConflict] = useState('');
  const korean = language === 'ko';
  return <div>
    <SettingsRow id="preferences-shortcuts" label={korean ? 'Alt + 숫자 단축키 사용' : 'Enable Alt + number shortcuts'}>
      <Switch id="preferences-shortcuts" checked={settings.keyboardShortcutsEnabled} onCheckedChange={setKeyboardShortcutsEnabled} />
    </SettingsRow>
    {ACTIONS.map(action => <SettingsRow id={`preferences-shortcut-${action.key}`} label={korean ? action.ko : action.en} key={action.key}>
      <div className="preference-shortcut-control"><kbd>Alt +</kbd>
        <Select disabled={!settings.keyboardShortcutsEnabled} value={settings.shortcutBindings[action.key] ?? 'none'} onValueChange={value => {
          const occupied = value !== 'none' && ACTIONS.find(other => other.key !== action.key && settings.shortcutBindings[other.key] === value);
          if (occupied) { setConflict(korean ? `Alt + ${value}: ${occupied.ko}에서 사용 중입니다.` : `Alt + ${value} is assigned to ${occupied.en}.`); return; }
          setConflict('');
          setShortcutBinding(action.key, value === 'none' ? null : value as WorkbenchShortcutKey);
        }}>
          <SelectTrigger id={`preferences-shortcut-${action.key}`}><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="none">{korean ? '없음' : 'None'}</SelectItem>
            {WORKBENCH_SHORTCUT_KEYS.map(key => <SelectItem key={key} value={key}>{key}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </SettingsRow>)}
    {conflict && <p className="preference-error" role="alert">{conflict}</p>}
    <Button type="button" variant="outline" onClick={() => { resetShortcuts(); setConflict(''); }}>
      {korean ? '단축키 기본값 복원' : 'Restore default shortcuts'}
    </Button>
  </div>;
}
