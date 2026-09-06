'use client';

import { useRef, useState } from 'react';
import { Download, Upload, RotateCcw } from 'lucide-react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useWorkbenchSettings } from '../useWorkbenchSettings';
import { parseUIPreferences, serializeUIPreferences } from './uiPreferenceTransfer';

/** Transfers only validated UI preferences; reset keeps renderer/cache settings and resource data intact. */
export function AdvancedSettings() {
  const { language, setLanguage } = useOptionalLanguage();
  const controller = useWorkbenchSettings();
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<'imported' | 'invalid' | 'reset' | 'exportError' | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const korean = language === 'ko';
  const exportSettings = () => {
    try {
      const serialized = serializeUIPreferences({ language, ui: controller.settings.uiPreferences,
        keyboardShortcutsEnabled: controller.settings.keyboardShortcutsEnabled, shortcutBindings: controller.settings.shortcutBindings });
      const url = URL.createObjectURL(new Blob([serialized], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pfm-ui-preferences.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch { setMessage('exportError'); }
  };
  const importSettings = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 32_768) throw new Error('oversized');
      const preferences = parseUIPreferences(await file.text());
      controller.importUIPreferences(preferences);
      setLanguage(preferences.language);
      setMessage('imported');
    } catch { setMessage('invalid'); }
    if (fileInput.current) fileInput.current.value = '';
  };
  return <div className="preference-transfer">
    <p>{korean ? '이 브라우저의 UI 설정을 JSON 파일로 옮길 수 있습니다.' : 'Transfer this browser’s UI preferences as a JSON file.'}</p>
    <div className="preference-actions">
      <Button variant="outline" onClick={exportSettings}><Download />{korean ? '내보내기' : 'Export'}</Button>
      <Button variant="outline" onClick={() => fileInput.current?.click()}><Upload />{korean ? '가져오기' : 'Import'}</Button>
      <Button variant="outline" onClick={() => setConfirmReset(true)}><RotateCcw />{korean ? 'UI 설정 초기화' : 'Reset UI settings'}</Button>
      <input ref={fileInput} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1}
        aria-label={korean ? 'UI 설정 JSON 파일' : 'UI preferences JSON file'} onChange={event => void importSettings(event.target.files?.[0])} />
    </div>
    {confirmReset && <div className="preference-reset-confirm">
      <p>{korean ? 'UI 설정과 단축키, 언어를 기본값으로 되돌릴까요?' : 'Restore default UI preferences, shortcuts and language?'}</p>
      <div className="preference-actions">
        <Button onClick={() => { controller.resetUIPreferences(); setLanguage('ko'); setConfirmReset(false); setMessage('reset'); }}>{korean ? '기본값 복원' : 'Restore defaults'}</Button>
        <Button variant="ghost" onClick={() => setConfirmReset(false)}>{korean ? '취소' : 'Cancel'}</Button>
      </div>
    </div>}
    {message && <p role={message === 'invalid' || message === 'exportError' ? 'alert' : 'status'} className={message === 'invalid' || message === 'exportError' ? 'preference-error' : ''}>
      {message === 'invalid' ? (korean ? '유효한 PFM UI 설정 파일이 아닙니다. 기존 설정을 유지했습니다.' : 'Invalid PFM UI preferences file. Existing settings were kept.')
        : message === 'exportError' ? (korean ? '설정 파일을 만들 수 없습니다.' : 'Unable to export the preferences file.')
          : message === 'imported' ? (korean ? 'UI 설정을 가져왔습니다.' : 'UI preferences imported.') : (korean ? 'UI 설정을 초기화했습니다.' : 'UI preferences restored.')}
    </p>}
  </div>;
}
