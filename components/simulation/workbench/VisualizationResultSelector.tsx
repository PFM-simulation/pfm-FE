'use client';

import { useId, type ReactNode } from 'react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import styles from './VisualizationResultSelector.module.css';

export interface VisualizationJobOption {
  jobId: string;
  jobTitle: string;
  submittedAt: string;
  resultId: string | null;
}

export interface VisualizationResultSelectorProps {
  options: VisualizationJobOption[];
  selectedJobId: string | null;
  currentJobId: string | null;
  isLoadingJobs: boolean;
  hasJobsError: boolean;
  secondaryAction?: ReactNode;
  layout?: 'bar' | 'panel';
  showLabel?: boolean;
  disabled?: boolean;
  onSelectedJobChange: (jobId: string) => void;
}

function getShortJobId(jobId: string): string {
  return jobId.slice(0, 8);
}

/** Selects a Job and lets the page controller resolve its latest Result automatically. */
export function VisualizationResultSelector({
  options,
  selectedJobId,
  currentJobId,
  isLoadingJobs,
  hasJobsError,
  secondaryAction = null,
  layout = 'bar',
  showLabel = true,
  disabled = false,
  onSelectedJobChange,
}: VisualizationResultSelectorProps) {
  const { language, t } = useOptionalLanguage();
  const selectId = useId();
  const selectedOption = options.find(option => option.jobId === selectedJobId) ?? null;
  const currentOption = options.find(option => option.jobId === currentJobId) ?? null;
  const unavailableLabel = hasJobsError
    ? t('simulation2.visualization.resultSelectorError')
    : isLoadingJobs
      ? t('simulation2.visualization.resultSelectorLoading')
      : t('simulation2.visualization.resultSelectorEmpty');
  const triggerLabel = selectedOption
    ? `${selectedOption.jobTitle} · ${getShortJobId(selectedOption.jobId)}`
    : unavailableLabel;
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
          value={selectedOption?.jobId ?? ''}
          disabled={disabled || options.length === 0}
          onValueChange={onSelectedJobChange}
        >
          <SelectTrigger
            id={selectId}
            className={styles.trigger}
            aria-label={`${t('simulation2.visualization.resultSelectorLabel')}: ${triggerLabel}`}
            title={selectedOption?.jobId ?? triggerLabel}
            data-visualization-job-selector="true"
          >
            <SelectValue placeholder={unavailableLabel}>{triggerLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent position="popper" align="start" sideOffset={4} className={styles.content}>
            {options.map(option => {
              const submittedAt = new Date(option.submittedAt);
              const submittedAtLabel = Number.isNaN(submittedAt.getTime())
                ? option.submittedAt
                : dateFormatter.format(submittedAt);
              const availabilityLabel = option.resultId
                ? t('simulation2.visualization.jobResultReady')
                : t('simulation2.visualization.jobResultPending');
              const visibleLabel = `${option.jobTitle} · ${getShortJobId(option.jobId)} · ${availabilityLabel} · ${submittedAtLabel}`;

              return (
                <SelectItem
                  key={option.jobId}
                  value={option.jobId}
                  textValue={`${option.jobTitle}, ${option.jobId}, ${availabilityLabel}, ${submittedAtLabel}`}
                  title={option.jobId}
                  className={styles.item}
                  data-result-ready={option.resultId ? 'true' : 'false'}
                >
                  {visibleLabel}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>

        {currentOption && (
          <span className={styles.currentResult} title={currentOption.jobId}>
            {t('simulation2.visualization.currentJobPrefix')}
            {' · '}
            {currentOption.jobTitle}
            {' · '}
            {getShortJobId(currentOption.jobId)}
          </span>
        )}
      </div>

      {secondaryAction ? <div className={styles.actionGroup}>{secondaryAction}</div> : null}
    </div>
  );
}
