'use client';

import {
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { ContextInformationDisclosure } from './ContextInformationDisclosure';
import { ContextPanelSection } from './ContextPanelSection';
import { WORKBENCH_DISCLOSURE_KEYS } from './workbenchPreferencesStorage';
import type { JobEvent } from '@/lib/api/sharedTypes';

export interface RunProgressSectionProps {
  simulationId: string | null;
  jobId: string | null;
  clusterDirectory?: string | null;
  statusLabel: string;
  events: JobEvent[];
  isWorkflowPending: boolean;
  showRunProgress: boolean;
  workflowError: unknown | null;
}

function formatJobEventDateTime(value: string, language: 'en' | 'ko'): string {
  if (!value) return '-';

  const hasExplicitTimezone = value.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(value);
  const date = new Date(hasExplicitTimezone ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(language === 'ko' ? 'ko-KR' : 'en-US', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(date);
}

function RunProgressContent({
  statusLabel,
  events,
  isWorkflowPending,
  showRunProgress,
}: Pick<
  RunProgressSectionProps,
  | 'statusLabel'
  | 'events'
  | 'isWorkflowPending'
  | 'showRunProgress'
>) {
  const { language, t } = useOptionalLanguage();
  const hasLiveProgress = isWorkflowPending || showRunProgress;

  return (
    <div className="space-y-3">
      {!hasLiveProgress && events.length === 0 && (
        <p className="text-xs text-[var(--pfm-text-muted,#64748b)]">
          {statusLabel}
        </p>
      )}

      {hasLiveProgress && (
        <div className="flex items-start gap-2 text-xs text-[var(--pfm-text-muted,#64748b)]" aria-live="polite">
          <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-primary motion-reduce:animate-none" />
          <span className="min-w-0 break-words [overflow-wrap:anywhere]">
            {statusLabel}
          </span>
        </div>
      )}

      {events.length > 0 && (
        <div className={`space-y-2 ${hasLiveProgress ? 'border-t border-[var(--pfm-border,#e2e8f0)] pt-3' : ''}`}>
          <p className="text-[0.6875rem] font-medium text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.context.recentEvents')}
          </p>
          <div
            className="space-y-2"
            role="log"
            aria-live="polite"
            aria-relevant="additions"
          >
            {events.slice(-5).map((event) => {
              const isFailed = event.type.toLowerCase().includes('fail');
              const eventMessage = isFailed
                ? t('simulation2.status.failed')
                : event.message;
              const eventDateTime = formatJobEventDateTime(event.createdAt, language);
              return (
                <div key={event.eventId} className="flex min-w-0 items-start gap-2 text-xs">
                  {isFailed ? (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--pfm-status-danger,#b23b47)]" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--pfm-status-success,#166a4f)]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className={`block break-words [overflow-wrap:anywhere] ${isFailed ? 'text-[var(--pfm-status-danger,#b23b47)]' : 'text-[var(--pfm-text-muted,#64748b)]'}`}>
                      {eventMessage}
                    </span>
                    <time
                      dateTime={event.createdAt}
                      className="mt-0.5 block font-mono text-[0.625rem] leading-4 text-[var(--pfm-text-subtle,#8492a6)]"
                      aria-label={`${t('simulation2.context.eventOccurredAt')}: ${eventDateTime}`}
                    >
                      {eventDateTime}
                    </time>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Existing workflow status and events, displayed only in the Run sidebar. */
export function RunProgressSection({
  simulationId, jobId, statusLabel, events, isWorkflowPending, showRunProgress, workflowError,
  clusterDirectory = null,
}: RunProgressSectionProps) {
  const { t } = useOptionalLanguage();

  return (
    <ContextPanelSection
      title={t('simulation2.context.progress')}
      persistenceKey={WORKBENCH_DISCLOSURE_KEYS.chatProgress}
      titleAccessory={(
        <span className="max-w-28 truncate text-[0.6875rem] font-medium text-[var(--pfm-primary,#1d4ed8)]" title={statusLabel}>
          {statusLabel}
        </span>
      )}
      headerAccessory={(
        <ContextInformationDisclosure>
          <dl className="space-y-2 text-xs">
            <div>
              <dt>{t('simulation2.context.simulation')} UUID</dt>
              <dd className="mt-0.5 break-all font-mono">{simulationId ?? '-'}</dd>
            </div>
            <div>
              <dt>{t('simulation2.context.job')} UUID</dt>
              <dd className="mt-0.5 break-all font-mono">{jobId ?? '-'}</dd>
            </div>
            <div>
              <dt>{t('simulation2.context.clusterDirectory')}</dt>
              <dd className="mt-0.5 break-all font-mono">{clusterDirectory ?? '-'}</dd>
            </div>
          </dl>
        </ContextInformationDisclosure>
      )}
    >
      <div className="space-y-3" data-run-progress="true">
        <RunProgressContent statusLabel={statusLabel} events={events}
          isWorkflowPending={isWorkflowPending} showRunProgress={showRunProgress} />
        {workflowError && <ApiErrorNotice error={workflowError} showDetails compact />}
      </div>
    </ContextPanelSection>
  );
}
