'use client';

import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderSearch,
  Loader2,
  Play,
  SlidersHorizontal,
  StopCircle,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { JobEvent } from '@/lib/api/sharedTypes';
import { AA_PFM_INPUT_FILENAME } from '@/lib/api/simulations';

interface ChatContextPanelProps {
  simulationId: string | null;
  jobId: string | null;
  statusLabel: string;
  currentStep: string;
  progress: number;
  events: JobEvent[];
  inputFileContent: string | null;
  isWorkflowPending: boolean;
  showRunProgress: boolean;
  showParameterReview: boolean;
  missingFields: string[];
  needsLlmValidationReview: boolean;
  workflowError: unknown | null;
  canStartSimulation: boolean;
  isStartSimulationPending: boolean;
  onStartSimulation: () => void | Promise<void>;
  onShowParameters: () => void;
  canStopJob: boolean;
  isStopJobDisabled: boolean;
  stopJobButtonTitle: string;
  stopJobButtonLabel: string;
  isCancelJobPending: boolean;
  onStopWorkflow: () => void | Promise<unknown>;
  canShowOpenViz: boolean;
  canOpenViz: boolean;
  openVizButtonTitle: string;
  isBackendActionPending: boolean;
  isOpenVizPending: boolean;
  onOpenLatestResultVisualization: () => void | Promise<void>;
  canCloseViz: boolean;
  isCloseVizPending: boolean;
  onCloseCurrentVisualization: () => void | Promise<void>;
  onShowVisualizationTab: () => void;
  onShowResultExplorerTab: () => void;
}

function clampProgressValue(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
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

function RunProgressPanel({
  statusLabel,
  currentStep,
  progress,
  events,
  isWorkflowPending,
  showRunProgress,
}: Pick<
  ChatContextPanelProps,
  | 'statusLabel'
  | 'currentStep'
  | 'progress'
  | 'events'
  | 'isWorkflowPending'
  | 'showRunProgress'
>) {
  const { t } = useOptionalLanguage();
  const progressValue = clampProgressValue(progress);

  return (
    <section
      className="space-y-3 rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3"
      aria-label={t('simulation2.context.progress')}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold text-[var(--pfm-text,#0f172a)]">
          {t('simulation2.context.progress')}
        </p>
        <span className="max-w-[60%] truncate rounded-full bg-[var(--pfm-primary-soft,#eff6ff)] px-2 py-1 text-[11px] font-medium text-[var(--pfm-primary,#1d4ed8)]">
          {statusLabel}
        </span>
      </div>

      <div className="flex items-start gap-2 text-xs text-[var(--pfm-text-muted,#64748b)]" aria-live="polite">
        {(isWorkflowPending || showRunProgress) && (
          <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[var(--pfm-primary,#1d4ed8)] motion-reduce:animate-none" />
        )}
        <span className="min-w-0 break-words [overflow-wrap:anywhere]">
          {currentStep || statusLabel}
        </span>
      </div>

      {showRunProgress && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--pfm-text-muted,#64748b)]">
            <span>{t('simulation2.context.progressValue')}</span>
            <span className="font-medium tabular-nums text-[var(--pfm-text,#0f172a)]">
              {Math.round(progressValue)}%
            </span>
          </div>
          <Progress
            value={progressValue}
            className="h-2 bg-[var(--pfm-surface-inset,#e2e8f0)]"
            aria-label={t('simulation2.context.progressValue')}
          />
        </div>
      )}

      {events.length > 0 && (
        <div className="space-y-2 border-t border-[var(--pfm-border,#e2e8f0)] pt-3">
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
              return (
                <div key={event.eventId} className="flex min-w-0 items-start gap-2 text-xs">
                  {isFailed ? (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--pfm-status-danger,#b23b47)]" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--pfm-status-success,#166a4f)]" />
                  )}
                  <span className={`min-w-0 break-words [overflow-wrap:anywhere] ${isFailed ? 'text-[var(--pfm-status-danger,#b23b47)]' : 'text-[var(--pfm-text-muted,#64748b)]'}`}>
                    {event.message}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function ParameterReviewPanel({
  missingFields,
  needsLlmValidationReview,
  onShowParameters,
}: Pick<
  ChatContextPanelProps,
  'missingFields' | 'needsLlmValidationReview' | 'onShowParameters'
>) {
  const { t } = useOptionalLanguage();

  return (
    <section className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-warning,#a15c07)_35%,transparent)] bg-[var(--pfm-status-warning-soft,#fef3c7)] p-3">
      <p className="text-xs font-semibold text-[var(--pfm-status-warning,#a15c07)]">
        {t('simulation2.context.parameterReview')}
      </p>
      {missingFields.length > 0 && (
        <p className="mt-2 break-words text-xs text-[var(--pfm-status-warning,#a15c07)] [overflow-wrap:anywhere]">
          {t('simulation2.context.missingParameters')}: {missingFields.join(', ')}
        </p>
      )}
      <p className="mt-2 text-xs leading-5 text-[var(--pfm-status-warning,#a15c07)]">
        {needsLlmValidationReview && missingFields.length === 0
          ? t('simulation2.context.parameterValidationReviewDescription')
          : t('simulation2.context.parameterReviewDescription')}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3 h-9 border-[color:color-mix(in_srgb,var(--pfm-status-warning,#a15c07)_55%,transparent)] bg-[var(--pfm-surface,#fff)] text-xs font-semibold text-[var(--pfm-status-warning,#a15c07)] [@media(pointer:coarse)]:h-11"
        onClick={onShowParameters}
      >
        <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
        {t('simulation2.context.parameters')}
      </Button>
    </section>
  );
}

function InputFilePreviewPanel({
  inputFileContent,
}: Pick<ChatContextPanelProps, 'inputFileContent'>) {
  const { t } = useOptionalLanguage();

  return (
    <section
      className="space-y-3 rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3"
      aria-label={t('simulation2.inputPreview.readOnly')}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-[var(--pfm-primary,#1d4ed8)]" />
          <p className="min-w-0 truncate text-xs font-semibold text-[var(--pfm-text,#0f172a)]">
            {t('simulation2.inputPreview.readOnly')}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8 shrink-0 border-[var(--pfm-border,#e2e8f0)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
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

      {inputFileContent ? (
        <pre className="max-h-[360px] max-w-full overflow-auto whitespace-pre rounded bg-[var(--pfm-surface,#fff)] p-2 font-mono text-[10px] leading-tight text-[var(--pfm-text,#0f172a)]">
          {inputFileContent}
        </pre>
      ) : (
        <p className="text-xs text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.inputPreview.unavailable')}
        </p>
      )}
    </section>
  );
}

export function ChatContextPanel({
  simulationId,
  jobId,
  statusLabel,
  currentStep,
  progress,
  events,
  inputFileContent,
  isWorkflowPending,
  showRunProgress,
  showParameterReview,
  missingFields,
  needsLlmValidationReview,
  workflowError,
  canStartSimulation,
  isStartSimulationPending,
  onStartSimulation,
  onShowParameters,
  canStopJob,
  isStopJobDisabled,
  stopJobButtonTitle,
  stopJobButtonLabel,
  isCancelJobPending,
  onStopWorkflow,
  canShowOpenViz,
  canOpenViz,
  openVizButtonTitle,
  isBackendActionPending,
  isOpenVizPending,
  onOpenLatestResultVisualization,
  canCloseViz,
  isCloseVizPending,
  onCloseCurrentVisualization,
  onShowVisualizationTab,
  onShowResultExplorerTab,
}: ChatContextPanelProps) {
  const { t } = useOptionalLanguage();

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <div className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3">
        <h2 className="text-base font-semibold tracking-tight">{t('simulation2.context.title')}</h2>
        <p className="mt-0.5 text-xs text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.context.simulation')}
        </p>
      </div>

      <div className="space-y-4 p-4">
        <section className="space-y-2" aria-label={t('simulation2.context.title')}>
          <div className="rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3 text-xs">
            <div className="flex min-h-7 items-center justify-between gap-3">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.status')}</span>
              <span className="min-w-0 truncate rounded-full bg-[var(--pfm-primary-soft,#eff6ff)] px-2 py-1 text-right font-medium text-[var(--pfm-primary,#1d4ed8)]">
                {statusLabel}
              </span>
            </div>
            <div className="flex min-h-7 items-center justify-between gap-3">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.simulation')}</span>
              <span className="min-w-0 truncate text-right font-mono" title={simulationId ?? '-'}>
                {simulationId ?? '-'}
              </span>
            </div>
            <div className="flex min-h-7 items-center justify-between gap-3">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.job')}</span>
              <span className="min-w-0 truncate text-right font-mono" title={jobId ?? '-'}>
                {jobId ?? '-'}
              </span>
            </div>
          </div>
        </section>

        <RunProgressPanel
          statusLabel={statusLabel}
          currentStep={currentStep}
          progress={progress}
          events={events}
          isWorkflowPending={isWorkflowPending}
          showRunProgress={showRunProgress}
        />

        {showParameterReview && (
          <ParameterReviewPanel
            missingFields={missingFields}
            needsLlmValidationReview={needsLlmValidationReview}
            onShowParameters={onShowParameters}
          />
        )}

        {workflowError && (
          <ApiErrorNotice error={workflowError} showDetails compact />
        )}

        <InputFilePreviewPanel inputFileContent={inputFileContent} />

        <section className="space-y-2 border-t border-[var(--pfm-border,#e2e8f0)] pt-4" aria-label={t('simulation2.context.actions')}>
          <p className="text-xs font-medium text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.context.actions')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              size="sm"
              className="h-9 text-xs [@media(pointer:coarse)]:h-11"
              disabled={isStartSimulationPending || !canStartSimulation}
              onClick={() => void onStartSimulation()}
            >
              {isStartSimulationPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <Play className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t('simulation2.toolbar.start')}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
              onClick={onShowParameters}
            >
              <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
              {t('simulation2.context.parameters')}
            </Button>

            {canStopJob && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-9 text-xs [@media(pointer:coarse)]:h-11"
                disabled={isStopJobDisabled}
                title={stopJobButtonTitle}
                onClick={() => void onStopWorkflow()}
              >
                {isCancelJobPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <StopCircle className="mr-1.5 h-3.5 w-3.5" />
                )}
                {stopJobButtonLabel}
              </Button>
            )}

            {canShowOpenViz && (
              <Button
                type="button"
                variant={canOpenViz ? 'default' : 'secondary'}
                size="sm"
                className={`h-9 text-xs [@media(pointer:coarse)]:h-11 ${canOpenViz && !isBackendActionPending ? '' : 'cursor-not-allowed opacity-60'}`}
                disabled={isBackendActionPending || !canOpenViz}
                title={isBackendActionPending ? t('simulation2.requestPending') : openVizButtonTitle}
                onClick={() => void onOpenLatestResultVisualization()}
              >
                {isOpenVizPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                ) : canOpenViz ? (
                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="mr-1.5 h-3.5 w-3.5" />
                )}
                {t('simulation2.openVisualization')}
              </Button>
            )}

            {canCloseViz && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
                disabled={isBackendActionPending}
                title={isBackendActionPending ? t('simulation2.requestPending') : t('simulation2.closeVisualization')}
                onClick={() => void onCloseCurrentVisualization()}
              >
                {isCloseVizPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <EyeOff className="mr-1.5 h-3.5 w-3.5" />
                )}
                {t('simulation2.closeVisualization')}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
              onClick={onShowVisualizationTab}
            >
              <Eye className="mr-1.5 h-3.5 w-3.5" />
              {t('simulation2.tabs.visualization')}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
              onClick={onShowResultExplorerTab}
            >
              <FolderSearch className="mr-1.5 h-3.5 w-3.5" />
              {t('simulation2.context.result')}
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
