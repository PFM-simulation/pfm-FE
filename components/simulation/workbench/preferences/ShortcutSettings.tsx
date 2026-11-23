'use client';

import { useState } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useWorkbenchSettings } from '../useWorkbenchSettings';
import { WORKBENCH_SHORTCUT_KEYS, type WorkbenchShortcutKey } from '../workbenchSettingsStorage';
import { WORKBENCH_SHORTCUT_ACTIONS as ACTIONS } from '../workbenchShortcuts';
import { VIEWER_UI_TOGGLE_ENABLED } from '../viewerUiVisibility';
import { SettingsRow } from './SettingsRow';

/** Edits tab, panel and analysis shortcuts with one shared conflict check. */
export function ShortcutSettings() {
  const { language } = useOptionalLanguage();
  const { settings, setKeyboardShortcutsEnabled, setShortcutBinding, resetShortcuts } = useWorkbenchSettings();
  const [conflict, setConflict] = useState('');
  const korean = language === 'ko';
  return <div>
    <SettingsRow id="preferences-shortcuts" label={korean ? '편의 단축키 사용' : 'Enable convenience shortcuts'}>
      <Switch id="preferences-shortcuts" checked={settings.keyboardShortcutsEnabled} onCheckedChange={setKeyboardShortcutsEnabled} />
    </SettingsRow>
    <p className="text-sm text-muted-foreground">{korean
      ? '입력·한글 조합·메뉴·모달에서는 실행하지 않습니다. 분석 도구는 실행 탭의 선택된 뷰어에 적용됩니다. 로그는 실행 탭에서, 채팅 팝업과 분석 바로가기는 데스크톱에서 사용할 수 있습니다.'
      : 'Disabled while typing, composing, or using menus/dialogs. Analysis targets the selected Run viewer. Logs require Run; floating chat and analysis shortcuts require desktop.'}</p>
    {(['tabs', 'panels', 'analysis'] as const).map(group => <section key={group} className="mt-4">
      <h4 className="text-sm font-semibold">{({ tabs: korean ? '탭 전환' : 'Tabs', panels: korean ? '창과 표시' : 'Panels and visibility', analysis: korean ? '분석 도구 선택' : 'Analysis tools' })[group]}</h4>
    {ACTIONS.filter(action => action.group === group && (action.key !== 'viewerUi' || VIEWER_UI_TOGGLE_ENABLED)).map(action => <SettingsRow id={`preferences-shortcut-${action.key}`} label={korean ? action.ko : action.en} key={action.key}>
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
    </section>)}
    {conflict && <p className="preference-error" role="alert">{conflict}</p>}
    <Button type="button" variant="outline" onClick={() => { resetShortcuts(); setConflict(''); }}>
      {korean ? '단축키 기본값 복원' : 'Restore default shortcuts'}
    </Button>
  </div>;
}
