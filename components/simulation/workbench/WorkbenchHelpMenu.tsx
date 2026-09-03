'use client';

import { useState } from 'react';
import { BookOpen, CircleHelp, GraduationCap } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { WorkbenchHelpDescriptionDialog } from './WorkbenchHelpDescriptionDialog';
import { WorkbenchTutorialDialog } from './WorkbenchTutorialDialog';

export function WorkbenchHelpMenu() {
  const { t } = useOptionalLanguage();
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            title={t('simulation2.help.open')}
            aria-label={t('simulation2.help.open')}
          >
            <CircleHelp className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-52 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-1.5 shadow-[var(--pfm-shadow-overlay)]"
        >
          <DropdownMenuItem
            className="min-h-10 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
            onSelect={() => setTutorialOpen(true)}
          >
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            {t('simulation2.help.tutorial.menuLabel')}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-10 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
            onSelect={() => setDescriptionOpen(true)}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            {t('simulation2.help.description.menuLabel')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <WorkbenchTutorialDialog open={tutorialOpen} onOpenChange={setTutorialOpen} />
      <WorkbenchHelpDescriptionDialog open={descriptionOpen} onOpenChange={setDescriptionOpen} />
    </>
  );
}
