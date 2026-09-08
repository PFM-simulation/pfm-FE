'use client';

import { useState, type ReactNode } from 'react';
import { Settings } from 'lucide-react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { SettingsWorkspace } from './preferences/SettingsWorkspace';
import './preferences/settings.css';
import type { PreferenceCategory } from './preferences/preferenceMetadata';

/** IDE modal/page entry points share category navigation and existing settings. */
export function WorkbenchSettingsDialog({ presentation = 'dialog', initialCategory = 'general', trigger, visualizationContent }: { presentation?: 'dialog' | 'page'; initialCategory?: PreferenceCategory; trigger?: ReactNode; visualizationContent?: ReactNode }) {
  const { language } = useOptionalLanguage();
  const [open, setOpen] = useState(false);
  const title = language === 'ko' ? '환경설정' : 'Preferences';
  const description = language === 'ko' ? '나에게 편한 화면과 조작 방식으로 설정하세요.' : 'Make the interface feel right for you.';
  if (presentation === 'page') return <section className="preferences-page" data-ui-preferences-surface="true">
    <header className="preferences-header"><h1>{title}</h1><p>{description}</p></header><SettingsWorkspace initialCategory={initialCategory} visualizationContent={visualizationContent} />
    <footer className="preferences-footer">{language === 'ko' ? '시뮬레이션에만 적용되며 이 브라우저에 자동 저장됩니다.' : 'Applies only to simulation and is saved in this browser.'}</footer>
  </section>;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>{trigger ?? <Button type="button" variant="ghost" size="icon" title={title} aria-label={title}><Settings /></Button>}</DialogTrigger>
    <DialogContent className="preferences-dialog" data-ui-preferences-surface="true">
      <DialogHeader className="preferences-header"><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <SettingsWorkspace initialCategory={initialCategory} visualizationContent={visualizationContent} />
      <DialogFooter className="preferences-footer"><span>{language === 'ko' ? '시뮬레이션 전용 · 이 브라우저에 자동 저장' : 'Simulation only · Saved in this browser'}</span>
        <DialogClose asChild><Button variant="outline">{language === 'ko' ? '닫기' : 'Close'}</Button></DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function WorkbenchSettingsPage() { return <WorkbenchSettingsDialog presentation="page" />; }
