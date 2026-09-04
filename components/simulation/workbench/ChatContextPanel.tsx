'use client';

import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { InputFileCodeViewer } from '@/components/simulation/InputFileCodeViewer';
import { Button } from '@/components/ui/button';
import { ContextInformationDisclosure } from './ContextInformationDisclosure';
import { ContextPanelSection } from './ContextPanelSection';
import { InputFilePreviewDialog } from './InputFilePreviewDialog';
import { InputFileCopyButton } from './InputFileCopyButton';
import { WORKBENCH_DISCLOSURE_KEYS } from './workbenchPreferencesStorage';
import type { JobEvent } from '@/lib/api/sharedTypes';
import { AA_PFM_INPUT_FILENAME } from '@/lib/api/simulations';

interface ChatContextPanelProps {
  simulationId: string | null;
  jobId: string | null;
  statusLabel: string;
  events: JobEvent[];
  inputFileContent: string | null;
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

function downloadInputFile(content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = AA_PFM_INPUT_FILENAME;
  anchor.click();
  URL.revokeObjectURL(url);
}

function RunProgressContent({
  statusLabel,
  events,
  isWorkflowPending,
  showRunProgress,
}: Pick<
  ChatContextPanelProps,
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
          <p className="text-[11px] font-medium text-[var(--pfm-text-muted,#64748b)]">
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
                      className="mt-0.5 block font-mono text-[10px] leading-4 text-[var(--pfm-text-subtle,#8492a6)]"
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

function InputFilePreviewContent({
  inputFileContent,
}: Pick<ChatContextPanelProps, 'inputFileContent'>) {
  const { t } = useOptionalLanguage();

  return (
    <>
      {inputFileContent ? (
        <InputFileCodeViewer
          content={inputFileContent}
          ariaLabel={t('simulation2.inputPreview.contentLabel')}
          className="max-h-[360px] w-full max-w-full overflow-x-hidden overflow-y-auto border-l-2 border-[var(--pfm-border-strong,#cbd5e1)] text-[10px] leading-tight"
        />
      ) : (
        <p className="text-xs text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.inputPreview.unavailable')}
        </p>
      )}
    </>
  );
}

export function ChatContextPanel({
  simulationId,
  jobId,
  statusLabel,
  events,
  inputFileContent,
  isWorkflowPending,
  showRunProgress,
  workflowError,
}: ChatContextPanelProps) {
  const { t } = useOptionalLanguage();

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <ContextInformationDisclosure
        className="shrink-0 border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3"
        heading={<h2 className="text-base font-semibold tracking-tight">{t('simulation2.context.title')}</h2>}
      >
        <dl className="space-y-2 text-xs">
          <div className="min-w-0">
            <dt className="whitespace-nowrap text-[var(--pfm-text-muted,#64748b)]">
              {t('simulation2.context.simulation')} UUID
            </dt>
            <dd className="mt-0.5 break-all font-mono leading-5">
              {simulationId ?? '-'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="whitespace-nowrap text-[var(--pfm-text-muted,#64748b)]">
              {t('simulation2.context.job')} UUID
            </dt>
            <dd className="mt-0.5 break-all font-mono leading-5">
              {jobId ?? '-'}
            </dd>
          </div>
        </dl>
      </ContextInformationDisclosure>

      <div className="min-h-0 flex-1 overflow-auto">
        <ContextPanelSection
          title={t('simulation2.context.progress')}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.chatProgress}
          titleAccessory={(
            <span className="max-w-28 truncate text-[11px] font-medium text-[var(--pfm-primary,#1d4ed8)]" title={statusLabel}>
              {statusLabel}
            </span>
          )}
        >
          <div className="space-y-3">
            <RunProgressContent
              statusLabel={statusLabel}
              events={events}
              isWorkflowPending={isWorkflowPending}
              showRunProgress={showRunProgress}
            />

            {workflowError && (
              <ApiErrorNotice error={workflowError} showDetails compact />
            )}
          </div>
        </ContextPanelSection>

        <ContextPanelSection
          title={t('simulation2.inputPreview.readOnly')}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.inputPreview}
          headerAccessory={(
            <div className="flex items-center gap-0.5">
              <InputFilePreviewDialog inputFileContent={inputFileContent} />
              <InputFileCopyButton content={inputFileContent} />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                disabled={!inputFileContent}
                title={t('simulation2.inputPreview.download')}
                aria-label={t('simulation2.inputPreview.download')}
                onClick={() => {
                  if (inputFileContent) downloadInputFile(inputFileContent);
                }}
              >
                <Download className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        >
          <InputFilePreviewContent inputFileContent={inputFileContent} />
        </ContextPanelSection>
      </div>
    </div>
  );
}
