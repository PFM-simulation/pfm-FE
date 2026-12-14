'use client';

import { useEffect, useState } from 'react';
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
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';

const HELP_BUTTON_CLASS_NAME = 'h-9 w-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11';

export interface WorkbenchTutorialDisplayState {
  ready: boolean;
  blocking: boolean;
}

interface WorkbenchHelpMenuProps {
  onTutorialDisplayStateChange?: (state: WorkbenchTutorialDisplayState) => void;
}

function MobileWorkbenchHelpMenu({
  onTutorialDisplayStateChange,
}: WorkbenchHelpMenuProps) {
  const { t } = useOptionalLanguage();
  const [descriptionOpen, setDescriptionOpen] = useState(false);

  useEffect(() => {
    onTutorialDisplayStateChange?.({ ready: true, blocking: false });
    return () => onTutorialDisplayStateChange?.({ ready: false, blocking: false });
  }, [onTutorialDisplayStateChange]);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={HELP_BUTTON_CLASS_NAME}
        title={t('simulation2.help.description.menuLabel')}
        aria-label={t('simulation2.help.description.menuLabel')}
        onClick={() => setDescriptionOpen(true)}
      >
        <BookOpen className="h-4 w-4" aria-hidden="true" />
      </Button>
      <WorkbenchHelpDescriptionDialog open={descriptionOpen} onOpenChange={setDescriptionOpen} />
    </>
  );
}

function DesktopWorkbenchHelpMenu({
  onTutorialDisplayStateChange,
}: WorkbenchHelpMenuProps) {
  const { t } = useOptionalLanguage();
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);

  useEffect(() => {
    onTutorialDisplayStateChange?.({ ready: true, blocking: tutorialOpen });
  }, [onTutorialDisplayStateChange, tutorialOpen]);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={HELP_BUTTON_CLASS_NAME}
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

/**
 * Desktop keeps the interactive tutorial entry. Mobile renders only the
 * description action, so tutorial state and its mock workbench never mount.
 */
export function WorkbenchHelpMenu({
  onTutorialDisplayStateChange,
}: WorkbenchHelpMenuProps) {
  const isMobilePresentation = useMobileWorkbenchPresentation();

  return isMobilePresentation === false
    ? (
      <DesktopWorkbenchHelpMenu
        onTutorialDisplayStateChange={onTutorialDisplayStateChange}
      />
    )
    : (
      <MobileWorkbenchHelpMenu
        onTutorialDisplayStateChange={onTutorialDisplayStateChange}
      />
    );
}
