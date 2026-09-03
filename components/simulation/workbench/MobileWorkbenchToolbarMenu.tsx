'use client';

import type { ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import styles from './MobileWorkbenchToolbarMenu.module.css';

interface MobileWorkbenchToolbarMenuProps {
  children: ReactNode;
}

/**
 * Keeps secondary workbench commands available on phones without spending the
 * compact top bar on a horizontal list of icon buttons.
 */
export function MobileWorkbenchToolbarMenu({
  children,
}: MobileWorkbenchToolbarMenuProps) {
  const { t } = useOptionalLanguage();

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary"
          title={t('simulation2.mobile.moreActions')}
          aria-label={t('simulation2.mobile.moreActions')}
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        className="max-h-[72dvh] overflow-hidden rounded-none border-x-0 border-b-0 border-t border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] p-0 shadow-[0_-16px_40px_rgb(15_23_42_/_18%)]"
        overlayClassName="bg-slate-950/40 backdrop-blur-none"
      >
        <SheetHeader className="border-b border-[var(--pfm-border,#d9e2ec)] px-4 pb-3 pt-4 pr-12 text-left">
          <SheetTitle className="text-base">{t('simulation2.mobile.moreActions')}</SheetTitle>
          <SheetDescription className="text-xs">
            {t('simulation2.mobile.moreActionsDescription')}
          </SheetDescription>
        </SheetHeader>
        <div className={styles.actionList}>
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
