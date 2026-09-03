'use client';

import { BarChart3, Database, Play, SlidersHorizontal } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface WorkbenchHelpDescriptionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const HELP_SECTIONS = [
  { icon: SlidersHorizontal, titleKey: 'simulation2.help.description.parametersTitle', bodyKey: 'simulation2.help.description.parametersBody' },
  { icon: Play, titleKey: 'simulation2.help.description.runTitle', bodyKey: 'simulation2.help.description.runBody' },
  { icon: BarChart3, titleKey: 'simulation2.help.description.viewerTitle', bodyKey: 'simulation2.help.description.viewerBody' },
  { icon: Database, titleKey: 'simulation2.help.description.cacheTitle', bodyKey: 'simulation2.help.description.cacheBody' },
];

export function WorkbenchHelpDescriptionDialog({
  open,
  onOpenChange,
}: WorkbenchHelpDescriptionDialogProps) {
  const { t } = useOptionalLanguage();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(720px,calc(100dvh-32px))] overflow-y-auto border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('simulation2.help.description.title')}</DialogTitle>
          <DialogDescription>{t('simulation2.help.description.intro')}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 py-2 sm:grid-cols-2">
          {HELP_SECTIONS.map(section => {
            const Icon = section.icon;
            return (
              <section
                key={section.titleKey}
                className="rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-4"
              >
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary-soft,#e7f1fb)] text-[var(--pfm-primary,#07539a)]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-[var(--pfm-text,#132238)]">
                  {t(section.titleKey)}
                </h3>
                <p className="mt-1.5 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
                  {t(section.bodyKey)}
                </p>
              </section>
            );
          })}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {t('simulation2.help.close')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
