'use client';

import { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Files,
  Loader2,
  StopCircle,
} from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { VisualizationResultSelectorProps } from './VisualizationResultSelector';

type MobileVisualizationResultSelectorProps = Omit<
  VisualizationResultSelectorProps,
  'layout' | 'secondaryAction' | 'showLabel'
>;

function getShortResultId(resultId: string): string {
  return resultId.slice(0, 8);
}

/** Mobile result picker that keeps the desktop selector's draft-then-open contract. */
export function MobileVisualizationResultSelector({
  options,
  selectedResultId,
  currentResultId,
  isVisualizationActive,
  isLoadingResults,
  hasResultsError,
  visualizationPending,
  isCloseVisualizationPending,
  canCancelVisualizationPreparation,
  disabled = false,
  onSelectedResultChange,
  onOpenSelectedResult,
  onCloseVisualization,
  onCancelVisualizationPreparation,
}: MobileVisualizationResultSelectorProps) {
  const { language, t } = useOptionalLanguage();
  const [open, setOpen] = useState(false);
  const selectedOption = options.find(option => option.resultId === selectedResultId) ?? null;
  const actionLabel = isVisualizationActive
    ? t('simulation2.closeVisualization')
    : t('simulation2.openVisualization');
  const isActionPending = isVisualizationActive
    ? isCloseVisualizationPending
    : visualizationPending;
  const unavailableLabel = hasResultsError
    ? t('simulation2.visualization.resultSelectorError')
    : isLoadingResults
      ? t('simulation2.visualization.resultSelectorLoading')
      : t('simulation2.visualization.resultSelectorEmpty');
  const dateFormatter = useMemo(() => new Intl.DateTimeFormat(
    language === 'ko' ? 'ko-KR' : 'en-US',
    { dateStyle: 'short', timeStyle: 'short' },
  ), [language]);

  const runAction = async (action: () => void | Promise<void>) => {
    await action();
    setOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-9 w-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] md:hidden [@media(max-width:932px)_and_(max-height:536px)_and_(orientation:landscape)]:inline-flex"
          title={t('simulation2.visualization.resultSelectorLabel')}
          aria-label={t('simulation2.visualization.resultSelectorLabel')}
          disabled={disabled}
          data-mobile-result-selector-trigger="true"
        >
          <Files className="h-4 w-4" aria-hidden="true" />
        </Button>
      </SheetTrigger>

      <SheetContent
        side="bottom"
        className="flex max-h-[min(78dvh,38rem)] flex-col gap-0 rounded-none border-x-0 bg-[var(--pfm-surface,#fff)] p-0 pb-[env(safe-area-inset-bottom)] [&>button:last-child]:hidden"
        overlayClassName="bg-slate-950/40 backdrop-blur-none"
      >
        <SheetHeader className="shrink-0 space-y-1 border-b border-[var(--pfm-border,#d9e2ec)] px-4 py-3 text-left">
          <div className="flex items-center justify-between gap-3">
            <SheetTitle className="flex items-center gap-2 text-sm font-semibold text-[var(--pfm-text,#132238)]">
              <Files className="h-4 w-4 text-[var(--pfm-primary,#07539a)]" aria-hidden="true" />
              {t('simulation2.visualization.resultSelectorLabel')}
            </SheetTitle>
            <SheetClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 rounded-[var(--pfm-radius-control,8px)]"
                title={t('simulation2.close')}
                aria-label={t('simulation2.close')}
              >
                <span aria-hidden="true">×</span>
              </Button>
            </SheetClose>
          </div>
          <SheetDescription className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.visualization.mobileResultSelectorDescription')}
          </SheetDescription>
        </SheetHeader>

        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-3"
          role="listbox"
          aria-label={t('simulation2.visualization.resultSelectorLabel')}
        >
          {options.length === 0 ? (
            <div className="flex min-h-28 items-center justify-center border border-dashed border-[var(--pfm-border,#d9e2ec)] px-4 text-center text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
              {isLoadingResults && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {unavailableLabel}
            </div>
          ) : (
            <div className="divide-y divide-[var(--pfm-border,#d9e2ec)] border-y border-[var(--pfm-border,#d9e2ec)]">
              {options.map(option => {
                const createdAt = new Date(option.createdAt);
                const createdAtLabel = Number.isNaN(createdAt.getTime())
                  ? option.createdAt
                  : dateFormatter.format(createdAt);
                const isSelected = option.resultId === selectedResultId;
                const isCurrent = option.resultId === currentResultId;

                return (
                  <button
                    key={option.resultId}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    title={option.resultId}
                    className={cn(
                      'flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors motion-reduce:transition-none',
                      isSelected
                        ? 'bg-[var(--pfm-primary-soft,#e7f1fb)]'
                        : 'bg-[var(--pfm-surface,#fff)] hover:bg-[var(--pfm-surface-subtle,#f7f9fc)]',
                    )}
                    disabled={disabled || visualizationPending}
                    onClick={() => onSelectedResultChange(option.resultId)}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[var(--pfm-border,#d9e2ec)] bg-white text-[var(--pfm-primary,#07539a)]">
                      {isSelected ? <Check className="h-4 w-4" aria-hidden="true" /> : <Files className="h-3.5 w-3.5" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[var(--pfm-text,#132238)]">
                        {option.jobTitle || t('simulation2.visualization.untitledJob')}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[11px] text-[var(--pfm-text-muted,#5d6b7c)]">
                        {getShortResultId(option.resultId)} · {createdAtLabel}
                      </span>
                    </span>
                    {isCurrent && (
                      <span className="shrink-0 border border-[color-mix(in_srgb,var(--pfm-primary,#07539a)_24%,transparent)] bg-white px-1.5 py-1 text-[10px] font-semibold text-[var(--pfm-primary,#07539a)]">
                        {t('simulation2.visualization.currentResultPrefix')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <SheetFooter className="shrink-0 border-t border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-3">
          {canCancelVisualizationPreparation ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full rounded-[var(--pfm-radius-control,8px)] text-xs"
              onClick={() => void runAction(onCancelVisualizationPreparation)}
            >
              <StopCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {t('simulation2.visualization.cancelPreparation')}
            </Button>
          ) : (
            <Button
              type="button"
              className="h-11 w-full rounded-[var(--pfm-radius-control,8px)] text-xs"
              disabled={disabled || isActionPending || (!isVisualizationActive && !selectedOption)}
              onClick={() => void runAction(
                isVisualizationActive ? onCloseVisualization : onOpenSelectedResult,
              )}
            >
              {isActionPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : isVisualizationActive ? (
                <EyeOff className="mr-1.5 h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="mr-1.5 h-4 w-4" aria-hidden="true" />
              )}
              {isActionPending && !isVisualizationActive
                ? t('simulation2.visualization.requestPending')
                : actionLabel}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
