'use client';

import { BriefcaseBusiness } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { JobStatus } from '@/lib/api/jobs';
import styles from './JobLogTargetSelect.module.css';

export interface JobLogTargetOption {
  jobId: string;
  title: string;
  status: JobStatus;
}

interface JobLogTargetSelectProps {
  options: JobLogTargetOption[];
  selectedJobId: string | null;
  automaticJobId: string | null;
  isLoading: boolean;
  error: string | null;
  disabled?: boolean;
  onSelectedJobChange: (jobId: string | null) => void;
}

const AUTOMATIC_TARGET_VALUE = '__automatic_job_log_target__';

const JOB_STATUS_LABEL_KEYS = {
  submitted: 'simulation2.jobResults.statusSubmitted',
  pending: 'simulation2.jobResults.statusPending',
  running: 'simulation2.jobResults.statusRunning',
  pausing: 'simulation2.jobResults.statusPausing',
  paused: 'simulation2.jobResults.statusPaused',
  resuming: 'simulation2.jobResults.statusResuming',
  completed: 'simulation2.jobResults.statusCompleted',
  imported: 'simulation2.jobResults.statusImported',
  failed: 'simulation2.jobResults.statusFailed',
  cancelled: 'simulation2.jobResults.statusCancelled',
} satisfies Record<JobStatus, string>;

function getShortJobId(jobId: string): string {
  return jobId.slice(0, 8);
}

/** Selects one Job log without changing the workbench Result or Job selection. */
export function JobLogTargetSelect({
  options,
  selectedJobId,
  automaticJobId,
  isLoading,
  error,
  disabled = false,
  onSelectedJobChange,
}: JobLogTargetSelectProps) {
  const { t } = useOptionalLanguage();
  const selectedOption = options.find(option => option.jobId === selectedJobId);
  const automaticOption = options.find(option => option.jobId === automaticJobId);
  const effectiveSelectedJobId = selectedOption?.jobId ?? null;
  const automaticLabel = automaticOption
    ? `${t('simulation2.jobLog.automaticJob')} · ${automaticOption.title} · ${t(JOB_STATUS_LABEL_KEYS[automaticOption.status])} · ${getShortJobId(automaticOption.jobId)}`
    : t('simulation2.jobLog.automaticJob');
  const unavailableLabel = error
    ? t('simulation2.jobLog.jobListFailed')
    : isLoading
      ? t('simulation2.jobLog.loadingJobs')
      : t('simulation2.jobLog.noJobs');
  const selectedLabel = selectedOption
    ? `${selectedOption.title} · ${t(JOB_STATUS_LABEL_KEYS[selectedOption.status])} · ${getShortJobId(selectedOption.jobId)}`
    : automaticLabel;
  const triggerLabel = options.length > 0 ? selectedLabel : unavailableLabel;
  const accessibleTriggerLabel = error && options.length > 0
    ? `${triggerLabel}. ${t('simulation2.jobLog.jobListFailed')}`
    : triggerLabel;

  return (
    <Select
      value={effectiveSelectedJobId ?? AUTOMATIC_TARGET_VALUE}
      disabled={disabled || options.length === 0}
      onValueChange={(value) => {
        onSelectedJobChange(
          value === AUTOMATIC_TARGET_VALUE ? null : value,
        );
      }}
    >
      <SelectTrigger
        className={styles.trigger}
        aria-label={`${t('simulation2.jobLog.selectJob')}: ${accessibleTriggerLabel}`}
        title={accessibleTriggerLabel}
      >
        <BriefcaseBusiness className={styles.triggerIcon} aria-hidden="true" />
        <SelectValue className={styles.value}>{triggerLabel}</SelectValue>
      </SelectTrigger>

      <SelectContent
        position="popper"
        align="end"
        sideOffset={4}
        className={styles.content}
      >
        {error && (
          <SelectGroup>
            <SelectLabel className={styles.errorLabel}>
              {t('simulation2.jobLog.jobListFailed')}
            </SelectLabel>
          </SelectGroup>
        )}

        <SelectItem
          value={AUTOMATIC_TARGET_VALUE}
          textValue={automaticLabel}
          className={styles.item}
        >
          {automaticLabel}
        </SelectItem>

        {options.map((option) => {
          const statusLabel = t(JOB_STATUS_LABEL_KEYS[option.status]);
          const visibleLabel = `${option.title} · ${statusLabel} · ${getShortJobId(option.jobId)}`;

          return (
            <SelectItem
              key={option.jobId}
              value={option.jobId}
              textValue={`${option.title}, ${statusLabel}, ${option.jobId}`}
              title={option.jobId}
              className={styles.item}
            >
              {visibleLabel}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
