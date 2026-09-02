'use client';

import { useId, type ReactNode } from 'react';
import { Eye, EyeOff, Loader2, StopCircle } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import styles from './VisualizationResultSelector.module.css';

export interface VisualizationResultOption {
  resultId: string;
  jobTitle: string;
  createdAt: string;
}

export interface VisualizationResultSelectorProps {
  options: VisualizationResultOption[];
  selectedResultId: string | null;
  currentResultId: string | null;
  isVisualizationActive: boolean;
  isLoadingResults: boolean;
  hasResultsError: boolean;
  visualizationPending: boolean;
  isCloseVisualizationPending: boolean;
  canCancelVisualizationPreparation: boolean;
  secondaryAction?: ReactNode;
  layout?: 'bar' | 'panel';
  showLabel?: boolean;
  disabled?: boolean;
  onSelectedResultChange: (resultId: string) => void;
  onOpenSelectedResult: () => void | Promise<void>;
  onCloseVisualization: () => void | Promise<void>;
  onCancelVisualizationPreparation: () => void | Promise<void>;
}

function getShortResultId(resultId: string): string {
  return resultId.slice(0, 8);
}

/** Selects a visualization source without mutating the Result Explorer selection. */
export function VisualizationResultSelector({
  options,
  selectedResultId,
  currentResultId,
  isVisualizationActive,
  isLoadingResults,
  hasResultsError,
  visualizationPending,
  isCloseVisualizationPending,
  canCancelVisualizationPreparation,
  secondaryAction = null,
  layout = 'bar',
  showLabel = true,
  disabled = false,
  onSelectedResultChange,
  onOpenSelectedResult,
  onCloseVisualization,
  onCancelVisualizationPreparation,
}: VisualizationResultSelectorProps) {
  const { language, t } = useOptionalLanguage();
  const selectId = useId();
  const selectedOption = options.find(option => option.resultId === selectedResultId) ?? null;
  const currentOption = options.find(option => option.resultId === currentResultId) ?? null;
  const unavailableLabel = hasResultsError
    ? t('simulation2.visualization.resultSelectorError')
    : isLoadingResults
      ? t('simulation2.visualization.resultSelectorLoading')
      : t('simulation2.visualization.resultSelectorEmpty');
  const triggerLabel = selectedOption
    ? `${selectedOption.jobTitle} · ${getShortResultId(selectedOption.resultId)}`
    : unavailableLabel;
  const actionLabel = isVisualizationActive
    ? t('simulation2.closeVisualization')
    : t('simulation2.openVisualization');
  const isActionPending = isVisualizationActive
    ? isCloseVisualizationPending
    : visualizationPending;
  const dateFormatter = new Intl.DateTimeFormat(language === 'ko' ? 'ko-KR' : 'en-US', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  return (
    <div className={layout === 'panel' ? styles.selectorPanel : styles.selectorBar}>
      <div className={styles.selectorGroup}>
        {showLabel && (
          <label className={styles.label} htmlFor={selectId}>
            {t('simulation2.visualization.resultSelectorLabel')}
          </label>
        )}
        <Select
          value={selectedOption?.resultId ?? ''}
          disabled={disabled || visualizationPending || options.length === 0}
          onValueChange={onSelectedResultChange}
        >
          <SelectTrigger
            id={selectId}
            className={styles.trigger}
            aria-label={`${t('simulation2.visualization.resultSelectorLabel')}: ${triggerLabel}`}
            title={selectedOption?.resultId ?? triggerLabel}
          >
            <SelectValue placeholder={unavailableLabel}>{triggerLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent
            position="popper"
            align="start"
            sideOffset={4}
            className={styles.content}
          >
            {options.map(option => {
              const createdAt = new Date(option.createdAt);
              const createdAtLabel = Number.isNaN(createdAt.getTime())
                ? option.createdAt
                : dateFormatter.format(createdAt);
              const visibleLabel = `${option.jobTitle} · ${getShortResultId(option.resultId)} · ${createdAtLabel}`;

              return (
                <SelectItem
                  key={option.resultId}
                  value={option.resultId}
                  textValue={`${option.jobTitle}, ${option.resultId}, ${createdAtLabel}`}
                  title={option.resultId}
                  className={styles.item}
                >
                  {visibleLabel}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>

        {isVisualizationActive && currentResultId && (
          <span className={styles.currentResult} title={currentResultId}>
            {t('simulation2.visualization.currentResultPrefix')}
            {' · '}
            {currentOption?.jobTitle ?? t('simulation2.visualization.untitledJob')}
            {' · '}
            {getShortResultId(currentResultId)}
          </span>
        )}
      </div>

      <div className={styles.actionGroup}>
        {canCancelVisualizationPreparation ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={styles.cancelButton}
            title={t('simulation2.visualization.cancelPreparation')}
            onClick={() => void onCancelVisualizationPreparation()}
          >
            <StopCircle className="mr-1.5 h-3.5 w-3.5" />
            {t('simulation2.visualization.cancelPreparation')}
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            className={styles.actionButton}
            disabled={disabled || isActionPending || (!isVisualizationActive && !selectedOption)}
            title={actionLabel}
            onClick={() => void (
              isVisualizationActive
                ? onCloseVisualization()
                : onOpenSelectedResult()
            )}
          >
            {isActionPending ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : isVisualizationActive ? (
              <EyeOff className="mr-1.5 h-3.5 w-3.5" />
            ) : (
              <Eye className="mr-1.5 h-3.5 w-3.5" />
            )}
            {isActionPending && !isVisualizationActive
              ? t('simulation2.visualization.requestPending')
              : actionLabel}
          </Button>
        )}
        {secondaryAction}
      </div>
    </div>
  );
}
