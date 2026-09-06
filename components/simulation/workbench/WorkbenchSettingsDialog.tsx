'use client';

import { useState } from 'react';
import { Settings } from 'lucide-react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { SettingsWorkspace } from './preferences/SettingsWorkspace';
import './preferences/settings.css';

/** IDE modal/page entry points share category navigation and existing settings. */
export function WorkbenchSettingsDialog({ presentation = 'dialog' }: { presentation?: 'dialog' | 'page' }) {
  const { language } = useOptionalLanguage();
  const [open, setOpen] = useState(false);
  const title = language === 'ko' ? '환경설정' : 'Preferences';
  const description = language === 'ko' ? '나에게 편한 화면과 조작 방식으로 설정하세요.' : 'Make the interface feel right for you.';
  if (presentation === 'page') return <section className="preferences-page" data-ui-preferences-surface="true">
    <header className="preferences-header"><h1>{title}</h1><p>{description}</p></header><SettingsWorkspace />
    <footer className="preferences-footer">{language === 'ko' ? '변경사항은 이 브라우저에 자동 저장됩니다.' : 'Changes are saved automatically in this browser.'}</footer>
  </section>;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button type="button" variant="ghost" size="icon" title={title} aria-label={title}><Settings /></Button></DialogTrigger>
    <DialogContent className="preferences-dialog" data-ui-preferences-surface="true">
      <DialogHeader className="preferences-header"><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <SettingsWorkspace />
      <DialogFooter className="preferences-footer"><span>{language === 'ko' ? '이 브라우저에 자동 저장' : 'Saved in this browser'}</span>
        <DialogClose asChild><Button variant="outline">{language === 'ko' ? '닫기' : 'Close'}</Button></DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function WorkbenchSettingsPage() { return <WorkbenchSettingsDialog presentation="page" />; }
