'use client';

import { Check, ChevronDown } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import type { ParameterSectionTabItem } from './ParameterSectionTabs';

interface ParameterSectionSelectorProps {
  sections: ParameterSectionTabItem[];
  activeSectionId: string;
  onSectionChange: (sectionId: string) => void;
}

/**
 * Mobile presentation for the same parameter section state used by the
 * desktop vertical rail.
 */
export function ParameterSectionSelector({
  sections,
  activeSectionId,
  onSectionChange,
}: ParameterSectionSelectorProps) {
  const { t } = useOptionalLanguage();
  const activeSection = sections.find(section => section.id === activeSectionId) ?? sections[0];

  return (
    <div className="hidden border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-[var(--page-gutter)] py-[var(--spacing-xs)] max-md:block">
      <Sheet>
        <SheetTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="w-full min-w-0 justify-between rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] px-3 text-sm font-medium text-[var(--pfm-text,#132238)]"
            aria-label={t('simulation2.parameters.sectionSelector')}
            data-mobile-parameter-section-selector="true"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate">
                {activeSection?.label ?? t('simulation2.parameters.sectionSelector')}
              </span>
              {activeSection?.hasAiReviewRequired ? (
                <span className="shrink-0 rounded-full border border-[color:color-mix(in_srgb,var(--pfm-primary,#07539a)_42%,transparent)] bg-[var(--pfm-primary-soft,#e7f1fb)] px-1.5 py-0.5 text-[0.625rem] font-bold leading-none text-[var(--pfm-primary-strong,#053f76)]">
                  {t('simulation2.parameters.aiReviewRequired')}
                </span>
              ) : null}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--pfm-text-muted,#5d6b7c)]" aria-hidden="true" />
          </Button>
        </SheetTrigger>
        <SheetContent
          side="bottom"
          className="flex max-h-[76dvh] flex-col overflow-hidden rounded-none border-x-0 border-b-0 border-t border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] p-0 shadow-[0_-16px_40px_rgb(15_23_42_/_18%)]"
          overlayClassName="bg-slate-950/40 backdrop-blur-none"
        >
          <SheetHeader className="shrink-0 border-b border-[var(--pfm-border,#d9e2ec)] p-[var(--card-padding)] pr-12 text-left">
            <SheetTitle className="text-base">{t('simulation2.parameters.sectionSelector')}</SheetTitle>
            <SheetDescription className="text-xs">
              {t('simulation2.parameters.sectionSelectorDescription')}
            </SheetDescription>
          </SheetHeader>
          <div
            role="listbox"
            aria-label={t('simulation2.parameters.sectionSelector')}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[calc(8px+env(safe-area-inset-bottom))] pt-2"
          >
            {sections.map(section => {
              const isActive = section.id === activeSectionId;
              const sectionLabel = section.hasAiReviewRequired
                ? `${section.label}, ${t('simulation2.parameters.aiReviewRequiredSection')}`
                : section.label;

              return (
                <SheetClose asChild key={section.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    aria-label={sectionLabel}
                    className={`flex min-h-11 w-full min-w-0 items-center gap-3 border-0 border-b border-[var(--pfm-border,#d9e2ec)] px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#07539a)] ${
                      isActive
                        ? 'bg-[var(--pfm-primary-soft,#e7f1fb)] font-semibold text-[var(--pfm-primary-strong,#053f76)]'
                        : 'bg-transparent text-[var(--pfm-text,#132238)] hover:bg-[var(--pfm-surface-subtle,#f7f9fc)]'
                    }`}
                    onClick={() => onSectionChange(section.id)}
                  >
                    <Check className={`h-4 w-4 shrink-0 ${isActive ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{section.label}</span>
                    {section.hasAiReviewRequired ? (
                      <span className="shrink-0 rounded-full border border-[color:color-mix(in_srgb,var(--pfm-primary,#07539a)_42%,transparent)] bg-[var(--pfm-primary-soft,#e7f1fb)] px-1.5 py-0.5 text-[0.625rem] font-bold leading-none text-[var(--pfm-primary-strong,#053f76)]">
                        {t('simulation2.parameters.aiReviewRequired')}
                      </span>
                    ) : null}
                  </button>
                </SheetClose>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
