'use client';

import React from 'react';
import { JobCheckpointControls } from './JobCheckpointControls';
import type { JobCheckpointState } from '@/lib/api/jobCheckpoints';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Loader2,
  RotateCcw,
  AlertCircle,
  PlayCircle,
  StopCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Loader,
  FlaskConical,
  Eye,
  MinusCircle,
  ChevronDown,
  FileSpreadsheet,
} from 'lucide-react';
import {
  isCancellableJobStatus,
  isTerminalJobStatus,
  type JobStatus,
  type JobSummary,
} from '@/lib/api/jobs';
import {
  type ResultSummary,
} from '@/lib/api/results';
import { formatRelativeTime } from '@/lib/utils';
import {
  useSimulationJobResults,
  type SimulationJobResultsState,
} from '@/components/simulation/sessions/useSimulationJobResults';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  getJobStatusTone,
  getResultStatusTone,
  PfmStatusPill,
  RESULT_SUBTLE_SURFACE_STYLE,
  RESULT_SURFACE_STYLE,
} from '@/components/simulation/results/ResultPresentation';

interface JobResultListCardProps {
  simulationId: string | null;
  jobResults?: SimulationJobResultsState;
  // 어떤 시뮬레이션의 잡/결과인지 사용자에게 보여주기 위한 제목.
  simulationTitle?: string | null;
  // 폴링/현재 워크플로우 진행으로 갱신이 필요할 때 부모가 키를 증가시킨다.
  refreshKey?: number;
  actionsDisabled?: boolean;
  visualizationPendingResultId?: string | null;
  // 사용자가 활성 잡 취소를 요청할 때 호출. 페이지의 stopWorkflow 와 연결된다.
  onCancelJob?: (jobId: string) => void;
  onCheckpointChanged?: (state: JobCheckpointState) => void;
  // Job 선택은 Result 선택과 독립적이다. Result가 없더라도 동기화 진입점으로 호출한다.
  onSelectJob?: (job: JobSummary) => void;
  // 사용자가 결과 행을 선택했을 때 호출. 시각화 생성과 분리한다.
  onSelectResult?: (result: ResultSummary) => void;
  // 사용자가 별도 시각화 액션을 눌렀을 때만 호출한다.
  onOpenResultVisualization?: (result: ResultSummary) => void;
  // 권한이 확인된 사용자에게 종료된 job의 feedback sheet 진입점을 보여준다.
  canOpenFeedbackSheet?: boolean;
  onOpenFeedbackSheet?: (jobId: string) => void;
  selectedResultId?: string | null;
  selectedJobId?: string | null;
  resultSyncFeedback?: JobResultSyncFeedback | null;
  // Narrow workbench context panels use a vertical summary instead of the wide table.
  compact?: boolean;
  // true 면 Card / CardHeader / CardContent 래퍼 없이 본문만 렌더한다.
  // 통합 탭 카드 (WorkspaceTabsCard) 안에서 사용한다.
  bare?: boolean;
  // 이미 표면을 가진 팝업 안에서는 내부 구획선을 중복하지 않는다.
  borderless?: boolean;
}

export interface JobResultSyncFeedback {
  jobId: string;
  state: 'syncing' | 'empty' | 'error';
}

const JOB_STATUS_META: Record<JobStatus, { labelKey: string; Icon: React.ComponentType<{ className?: string }> }> = {
  submitted: { labelKey: 'simulation2.jobResults.statusSubmitted', Icon: Clock },
  pending:   { labelKey: 'simulation2.jobResults.statusPending', Icon: Clock },
  pausing: { labelKey: 'simulation2.jobResults.statusPausing', Icon: Loader },
  paused: { labelKey: 'simulation2.jobResults.statusPaused', Icon: Clock },
  resuming: { labelKey: 'simulation2.jobResults.statusResuming', Icon: Loader },
  running:   { labelKey: 'simulation2.jobResults.statusRunning', Icon: Loader },
  completed: { labelKey: 'simulation2.jobResults.statusCompleted', Icon: CheckCircle2 },
  failed:    { labelKey: 'simulation2.jobResults.statusFailed', Icon: XCircle },
  imported: { labelKey: 'simulation2.jobResults.statusImported', Icon: CheckCircle2 },
  cancelled: { labelKey: 'simulation2.jobResults.statusCancelled', Icon: StopCircle },
};

const RESULT_STATUS_META: Record<'completed' | 'failed', { labelKey: string; Icon: React.ComponentType<{ className?: string }> }> = {
  completed: { labelKey: 'simulation2.jobResults.resultStatusCompleted', Icon: CheckCircle2 },
  failed:    { labelKey: 'simulation2.jobResults.resultStatusFailed', Icon: XCircle },
};

function getNoResultReasonKey(
  status: JobStatus,
  feedbackState: JobResultSyncFeedback['state'] | null,
) {
  if (feedbackState === 'error') return 'simulation2.jobResults.resultSyncFailedReason';
  if (feedbackState === 'empty') {
    return isTerminalJobStatus(status)
      ? 'simulation2.jobResults.resultNoArtifactsTerminal'
      : 'simulation2.jobResults.resultNoArtifactsActive';
  }
  return 'simulation2.jobResults.resultNotSynchronized';
}

function formatMpiSummary(job: JobSummary) {
  const processes = job.mpiProcesses;
  const nodes = job.mpiNodes || [];
  if (processes == null && nodes.length === 0) return null;

  const nodeLabel = nodes.length === 0
    ? null
    : nodes.length === 1
      ? nodes[0]
      : `${nodes[0]} +${nodes.length - 1}`;

  return nodeLabel
    ? `MPI ${processes ?? '-'} · ${nodeLabel}`
    : `MPI ${processes}`;
}

function JobResultListCardContent({
  simulationId,
  jobResults,
  simulationTitle,
  actionsDisabled = false,
  visualizationPendingResultId = null,
  onCancelJob,
  onCheckpointChanged,
  onSelectJob,
  onSelectResult,
  onOpenResultVisualization,
  canOpenFeedbackSheet = false,
  onOpenFeedbackSheet,
  selectedResultId = null,
  selectedJobId = null,
  resultSyncFeedback = null,
  compact = false,
  bare = false,
  borderless = false,
}: JobResultListCardProps & { jobResults: SimulationJobResultsState }) {
  const { t } = useOptionalLanguage();
  const {
    jobs,
    results,
    error,
    loading,
    jobsLoading,
    refresh,
  } = jobResults;

  const resultsByJobId = React.useMemo(() => {
    const resultMap = new Map<string, ResultSummary>();
    (results ?? []).forEach((result) => {
      if (!resultMap.has(result.jobId)) {
        resultMap.set(result.jobId, result);
      }
    });
    return resultMap;
  }, [results]);

  const refreshButton = (
    <Button
      variant="ghost"
      size="icon"
      className="h-9 w-9 flex-shrink-0 rounded-[var(--pfm-radius-control,8px)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
      onClick={refresh}
      disabled={loading || !simulationId}
      title={t('simulation2.jobResults.refresh')}
      aria-label={t('simulation2.jobResults.refresh')}
    >
      <RotateCcw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
    </Button>
  );

  // 어떤 시뮬레이션의 잡/결과를 보여주는지 명시. 길면 truncate.
  const simulationTitleRow = simulationId ? (
    <div
      className={`flex items-center gap-2 rounded-[var(--pfm-radius-control,8px)] px-3 py-2 ${
        borderless ? '' : 'border'
      }`}
      style={RESULT_SUBTLE_SURFACE_STYLE}
    >
      <FlaskConical className="h-4 w-4 flex-shrink-0 text-primary" />
      <span className="truncate text-[0.8125rem] font-medium text-[var(--pfm-text,#0f172a)]" title={simulationTitle ?? simulationId}>
        {simulationTitle || t('simulation2.jobResults.untitledSimulation')}
      </span>
    </div>
  ) : null;

  if (!simulationId) {
    const emptyBody = (
      <p className="text-[0.8125rem] leading-5 text-[var(--pfm-text-muted,#64748b)]">
        {t('simulation2.jobResults.selectSimulationPrompt')}
      </p>
    );
    if (bare) {
      return (
        <div className="space-y-2">
          {emptyBody}
        </div>
      );
    }
    return (
      <Card className="shadow-none" style={RESULT_SURFACE_STYLE}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PlayCircle className="h-4 w-4" />
            {t('simulation2.jobResults.cardTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>{emptyBody}</CardContent>
      </Card>
    );
  }

  if (compact) {
    const compactBody = (
      <div className="min-w-0 space-y-2 text-[var(--pfm-text,#0f172a)]">
        <div className="flex min-w-0 items-center gap-1">
          <div className="min-w-0 flex-1">{simulationTitleRow}</div>
          {refreshButton}
        </div>

        {error && (
          <Alert variant="destructive" className="min-w-0 py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="min-w-0 break-words text-[0.8125rem]">{error}</AlertDescription>
          </Alert>
        )}

        {jobsLoading && (!jobs || jobs.length === 0) && (
          <div className="flex items-center justify-center gap-2 py-4 text-[0.8125rem] text-[var(--pfm-text-muted,#64748b)]">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
            <span>{t('simulation2.jobResults.loadingTasks')}</span>
          </div>
        )}

        {!jobsLoading && jobs && jobs.length === 0 && (
          <p className="text-[0.8125rem] text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.jobResults.noTasks')}
          </p>
        )}

        {jobs && jobs.length > 0 && (
          <ul className="min-w-0 space-y-1.5">
            {jobs.map((job) => {
              const jobMeta = JOB_STATUS_META[job.status];
              const JobStatusIcon = jobMeta.Icon;
              const result = resultsByJobId.get(job.jobId) ?? null;
              const resultMeta = result ? RESULT_STATUS_META[result.status] : null;
              const ResultStatusIcon = resultMeta?.Icon;
              const feedbackState = resultSyncFeedback?.jobId === job.jobId
                ? resultSyncFeedback.state
                : null;
              const isResultSelected = !!result && selectedResultId === result.resultId;
              const isJobSelected = selectedJobId === job.jobId
                || (selectedJobId === null && isResultSelected);
              const canSelectJob = !!onSelectJob && !actionsDisabled;
              const canSelectResult = !!result && !!onSelectResult;
              const canOpenFeedbackForJob = canOpenFeedbackSheet
                && !!onOpenFeedbackSheet
                && isTerminalJobStatus(job.status);
              const selectJobTitle = canSelectJob
                ? t('simulation2.jobResults.selectJob')
                : actionsDisabled
                  ? t('simulation2.jobResults.requestPending')
                  : t('simulation2.jobResults.selectJobUnavailable');
              const selectResultTitle = canSelectResult
                ? t('simulation2.jobResults.selectResult')
                : t('simulation2.jobResults.selectResultUnavailable');
              const noResultReason = feedbackState === 'syncing'
                ? t('simulation2.jobResults.resultSyncing')
                : t(getNoResultReasonKey(job.status, feedbackState));
              const cancelActionTitle = actionsDisabled
                ? t('simulation2.jobResults.requestPending')
                : t('simulation2.jobResults.cancelJob');

              return (
                <li
                  key={job.jobId}
                  className={`min-w-0 overflow-hidden rounded-[var(--pfm-radius-control,8px)] ${
                    borderless ? '' : 'border'
                  }`}
                  style={isJobSelected
                    ? {
                        ...RESULT_SURFACE_STYLE,
                        backgroundColor: 'var(--pfm-primary-soft, #e0e7ff)',
                      }
                    : RESULT_SURFACE_STYLE}
                >
                  <div className="flex min-w-0 items-start gap-1 px-2.5 py-2">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#1e3a5f)] disabled:cursor-not-allowed"
                      disabled={!canSelectJob}
                      aria-pressed={isJobSelected}
                      onClick={() => onSelectJob?.(job)}
                      title={`${job.title || job.jobId}: ${selectJobTitle}`}
                    >
                      <span className={`block truncate text-[0.8125rem] font-semibold ${job.title ? '' : 'font-mono'}`}>
                        {job.title || job.jobId.slice(0, 12)}
                      </span>
                      <span className="mt-1 flex min-w-0 items-center gap-1.5">
                        <PfmStatusPill
                          label={t(jobMeta.labelKey)}
                          tone={getJobStatusTone(job.status)}
                          icon={JobStatusIcon}
                          animated={job.status === 'running'}
                        />
                        <span className="min-w-0 truncate text-[0.6875rem] text-[var(--pfm-text-muted,#64748b)]">
                          {formatRelativeTime(job.submittedAt)}
                        </span>
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {canOpenFeedbackForJob && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-[var(--pfm-radius-control,8px)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                          onClick={() => onOpenFeedbackSheet?.(job.jobId)}
                          title={t('simulation2.jobResults.openFeedback')}
                          aria-label={t('simulation2.jobResults.openFeedback')}
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--pfm-status-success,#166a4f)]" />
                        </Button>
                      )}
                      <JobCheckpointControls jobId={job.jobId} status={job.status} disabled={actionsDisabled} onChanged={state => { onCheckpointChanged?.(state); void refresh(); }} />
                      {isCancellableJobStatus(job.status) && onCancelJob && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-[var(--pfm-radius-control,8px)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                          onClick={() => onCancelJob(job.jobId)}
                          disabled={actionsDisabled}
                          title={cancelActionTitle}
                          aria-label={cancelActionTitle}
                        >
                          <StopCircle className="h-3.5 w-3.5 text-[var(--pfm-status-danger,#b23b47)]" />
                        </Button>
                      )}
                    </div>
                  </div>

                  <div
                    className={`min-w-0 px-2.5 py-1.5 ${borderless ? '' : 'border-t'}`}
                    style={RESULT_SUBTLE_SURFACE_STYLE}
                  >
                    {result && resultMeta && ResultStatusIcon ? (
                      <button
                        type="button"
                        disabled={!canSelectResult}
                        aria-pressed={isResultSelected}
                        onClick={() => onSelectResult?.(result)}
                        title={`${result.resultId}: ${selectResultTitle}`}
                        className="flex min-h-8 w-full min-w-0 items-center gap-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#1e3a5f)] disabled:cursor-default [@media(pointer:coarse)]:min-h-11"
                      >
                        <PfmStatusPill
                          label={t(resultMeta.labelKey)}
                          tone={getResultStatusTone(result.status)}
                          icon={ResultStatusIcon}
                        />
                        <span className="min-w-0 flex-1 truncate font-mono text-[0.6875rem] text-[var(--pfm-text-muted,#64748b)]">
                          {result.resultId.slice(0, 12)}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canSelectJob || feedbackState === 'syncing'}
                        onClick={() => onSelectJob?.(job)}
                        title={noResultReason}
                        className="flex min-h-8 w-full min-w-0 items-center gap-1.5 text-left text-xs text-[var(--pfm-text-muted,#64748b)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#1e3a5f)] disabled:cursor-not-allowed [@media(pointer:coarse)]:min-h-11"
                      >
                        {feedbackState === 'syncing' ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" />
                        ) : (
                          <MinusCircle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="min-w-0 truncate">
                          {feedbackState === 'syncing'
                            ? t('simulation2.jobResults.resultSyncing')
                            : feedbackState === 'empty'
                              ? t('simulation2.jobResults.resultNone')
                              : t('simulation2.jobResults.resultCheck')}
                        </span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );

    if (bare) return compactBody;

    return (
      <Card className="min-w-0 shadow-none" style={RESULT_SURFACE_STYLE}>
        <CardHeader className="p-4 md:p-5">
          <CardTitle className="flex items-center gap-2 text-base">
            <PlayCircle className="h-4 w-4" />
            {t('simulation2.jobResults.cardTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="min-w-0 p-4 pt-0 md:p-5 md:pt-0">
          {compactBody}
        </CardContent>
      </Card>
    );
  }

  const body = (
    <div className="space-y-3 text-[var(--pfm-text,#0f172a)]">
        {simulationTitleRow}
        {error && (
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-[0.8125rem]">{error}</AlertDescription>
          </Alert>
        )}

        {jobsLoading && (!jobs || jobs.length === 0) && (
          <div className="flex items-center justify-center gap-2 py-4 text-[0.8125rem] text-[var(--pfm-text-muted,#64748b)]">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
            <span>{t('simulation2.jobResults.loadingTasks')}</span>
          </div>
        )}

        <section>
          {!jobsLoading && jobs && jobs.length === 0 && (
            <p className="text-[0.8125rem] text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.jobResults.noTasks')}</p>
          )}
          {jobs && jobs.length > 0 && (
            <div
              className="overflow-x-auto rounded-[var(--pfm-radius-panel,12px)] border max-sm:overflow-visible max-sm:border-0"
              style={RESULT_SURFACE_STYLE}
            >
              <table className="w-full min-w-[760px] text-left text-[0.8125rem] max-sm:block max-sm:min-w-0">
                <thead className="border-b bg-[var(--pfm-surface-subtle,#f8fafc)] text-xs uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#64748b)] max-sm:sr-only">
                  <tr>
                    <th className="px-2.5 py-2 font-semibold">{t('simulation2.jobResults.columnTask')}</th>
                    <th className="px-2.5 py-2 font-semibold">{t('simulation2.jobResults.columnJobStatus')}</th>
                    <th className="px-2.5 py-2 font-semibold">{t('simulation2.jobResults.columnResult')}</th>
                    <th className="px-2.5 py-2 font-semibold">{t('simulation2.jobResults.columnSubmitted')}</th>
                    <th className="px-2.5 py-2 font-semibold">{t('simulation2.jobResults.columnMpi')}</th>
                    <th className="px-2.5 py-2 text-right font-semibold">{t('simulation2.jobResults.columnAction')}</th>
                    <th className="px-2.5 py-2 font-semibold sm:hidden">{t('simulation2.jobResults.columnDetails')}</th>
                  </tr>
                </thead>
                <tbody className="max-sm:block max-sm:space-y-3">
                  {jobs.map((job) => {
                    const jobMeta = JOB_STATUS_META[job.status];
                    const JobStatusIcon = jobMeta.Icon;
                    const animateJobIcon = job.status === 'running';
                    const mpiSummary = formatMpiSummary(job);
                    const result = resultsByJobId.get(job.jobId) ?? null;
                    const resultMeta = result ? RESULT_STATUS_META[result.status] : null;
                    const ResultStatusIcon = resultMeta?.Icon;
                    const feedbackState = resultSyncFeedback?.jobId === job.jobId
                      ? resultSyncFeedback.state
                      : null;
                    const isResultSelected = !!result && selectedResultId === result.resultId;
                    const isJobSelected = selectedJobId === job.jobId
                      || (selectedJobId === null && isResultSelected);
                    const hasJobSelectionHandler = !!onSelectJob;
                    const canSelectJob = hasJobSelectionHandler && !actionsDisabled;
                    const canSelectResult = !!result && !!onSelectResult;
                    // 실제 시각화 가능 여부는 Result detail의 field/file metadata를
                    // 여는 단계에서 확인한다. Result status는 진입을 제한하지 않는다.
                    const canOpenVisualization = !!result && !!onOpenResultVisualization;
                    const isVisualizationPending = !!result
                      && result.resultId === visualizationPendingResultId;
                    const canOpenFeedbackForJob = canOpenFeedbackSheet
                      && !!onOpenFeedbackSheet
                      && isTerminalJobStatus(job.status);
                    const selectJobTitle = canSelectJob
                      ? t('simulation2.jobResults.selectJob')
                      : actionsDisabled
                        ? t('simulation2.jobResults.requestPending')
                        : t('simulation2.jobResults.selectJobUnavailable');
                    const selectResultTitle = canSelectResult
                      ? t('simulation2.jobResults.selectResult')
                      : t('simulation2.jobResults.selectResultUnavailable');
                    const noResultReason = feedbackState === 'syncing'
                      ? t('simulation2.jobResults.resultSyncing')
                      : t(getNoResultReasonKey(job.status, feedbackState));
                    const cancelActionTitle = actionsDisabled
                      ? t('simulation2.jobResults.requestPending')
                      : t('simulation2.jobResults.cancelJob');
                    return (
                      <tr
                        key={job.jobId}
                        aria-selected={isJobSelected}
                        onClick={(event) => {
                          if (!canSelectJob) return;
                          const target = event.target;
                          if (target instanceof Element && target.closest('button, a, input, summary')) return;
                          onSelectJob(job);
                        }}
                        className={`border-b last:border-b-0 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:overflow-hidden max-sm:rounded-[var(--pfm-radius-panel,12px)] max-sm:border max-sm:last:border-b ${
                          canSelectJob ? 'cursor-pointer hover:bg-[var(--pfm-surface-subtle,#f8fafc)]' : ''
                        }`}
                        style={isJobSelected
                          ? {
                              ...RESULT_SURFACE_STYLE,
                              backgroundColor: 'var(--pfm-primary-soft, #e0e7ff)',
                            }
                          : RESULT_SURFACE_STYLE}
                      >
                        <td className="px-3 py-3 align-middle max-sm:min-w-0 max-sm:pb-2">
                          {/* 제출 시 입력한 제목을 우선 표시하고, 빈 제목만 jobId 로 폴백한다 (백엔드 계약과 동일). */}
                          <button
                            type="button"
                            disabled={!canSelectJob}
                            onClick={() => onSelectJob?.(job)}
                            title={`${job.title ? `${job.title} (${job.jobId})` : job.jobId}: ${selectJobTitle}`}
                            aria-label={`${job.title || job.jobId}: ${selectJobTitle}`}
                            className={`block w-full truncate text-left text-[0.8125rem] font-semibold text-[var(--pfm-text,#0f172a)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#1e3a5f)] disabled:cursor-not-allowed ${job.title ? '' : 'font-mono'}`}
                          >
                            {job.title || job.jobId.slice(0, 12)}
                          </button>
                        </td>
                        <td className="px-3 py-3 align-middle max-sm:pl-0 max-sm:pb-2">
                          <PfmStatusPill
                            label={t(jobMeta.labelKey)}
                            tone={getJobStatusTone(job.status)}
                            icon={JobStatusIcon}
                            animated={animateJobIcon}
                          />
                        </td>
                        <td className="px-3 py-3 align-middle max-sm:col-span-2 max-sm:border-t max-sm:py-2.5">
                          {result && resultMeta && ResultStatusIcon ? (
                            <button
                              type="button"
                              disabled={!canSelectResult}
                              aria-pressed={isResultSelected}
                              onClick={() => onSelectResult?.(result)}
                              title={selectResultTitle}
                              aria-label={selectResultTitle}
                              className={`group flex min-h-9 min-w-0 items-center gap-2 text-left [@media(pointer:coarse)]:min-h-11 ${
                                canSelectResult ? 'hover:text-[var(--pfm-primary,#1e3a5f)]' : 'cursor-default'
                              }`}
                            >
                              <PfmStatusPill
                                label={t(resultMeta.labelKey)}
                                tone={getResultStatusTone(result.status)}
                                icon={ResultStatusIcon}
                              />
                              <span className="block max-w-[160px] truncate font-mono text-xs text-[var(--pfm-text-muted,#64748b)] group-hover:text-[var(--pfm-primary,#1e3a5f)]" title={result.resultId}>
                                {result.resultId.slice(0, 12)}
                              </span>
                            </button>
                          ) : (
                            <div className="flex min-w-0 flex-col gap-1">
                              <button
                                type="button"
                                disabled={!canSelectJob || feedbackState === 'syncing'}
                                onClick={() => onSelectJob?.(job)}
                                title={feedbackState === 'syncing' ? noResultReason : selectJobTitle}
                                aria-label={feedbackState === 'syncing' ? noResultReason : selectJobTitle}
                                className="inline-flex min-h-9 items-center gap-1.5 text-left text-[0.8125rem] font-medium text-[var(--pfm-text-muted,#64748b)] hover:text-[var(--pfm-primary,#1e3a5f)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#1e3a5f)] disabled:cursor-not-allowed disabled:hover:text-[var(--pfm-text-muted,#64748b)] [&:not(:disabled):hover>svg]:text-primary [@media(pointer:coarse)]:min-h-11"
                              >
                                {feedbackState === 'syncing' ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                                ) : (
                                  <MinusCircle className="h-3.5 w-3.5" />
                                )}
                                {feedbackState === 'syncing'
                                  ? t('simulation2.jobResults.resultSyncing')
                                  : feedbackState === 'empty'
                                    ? t('simulation2.jobResults.resultNone')
                                    : t('simulation2.jobResults.resultCheck')}
                              </button>
                              <span className="max-w-[240px] truncate text-xs text-[var(--pfm-text-muted,#64748b)]" title={noResultReason}>
                                {noResultReason}
                              </span>
                            </div>
                          )}
                        </td>
                        <td
                          className="whitespace-nowrap px-3 py-3 align-middle text-xs text-[var(--pfm-text-muted,#64748b)] max-sm:py-2.5"
                        >
                          {formatRelativeTime(job.submittedAt)}
                        </td>
                        <td
                          className="px-3 py-3 align-middle text-xs text-[var(--pfm-text-muted,#64748b)] max-sm:hidden"
                        >
                          <span className="block max-w-[130px] truncate" title={mpiSummary ?? '-'}>
                            {mpiSummary ?? '-'}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-middle max-sm:py-2.5 max-sm:pl-0">
                          <div className="flex justify-end gap-1">
                            {canOpenFeedbackForJob && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 rounded-[var(--pfm-radius-control,8px)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                                onClick={() => onOpenFeedbackSheet?.(job.jobId)}
                                title={t('simulation2.jobResults.openFeedback')}
                                aria-label={t('simulation2.jobResults.openFeedback')}
                              >
                                <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--pfm-status-success,#166a4f)]" />
                              </Button>
                            )}
                            <JobCheckpointControls jobId={job.jobId} status={job.status} disabled={actionsDisabled} onChanged={state => { onCheckpointChanged?.(state); void refresh(); }} />
                      {isCancellableJobStatus(job.status) && onCancelJob && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 rounded-[var(--pfm-radius-control,8px)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                                onClick={() => onCancelJob(job.jobId)}
                                disabled={actionsDisabled}
                                title={cancelActionTitle}
                                aria-label={cancelActionTitle}
                              >
                                <StopCircle className="h-3.5 w-3.5 text-[var(--pfm-status-danger,#b23b47)]" />
                              </Button>
                            )}
                            {onOpenResultVisualization && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 flex-shrink-0 rounded-[var(--pfm-radius-control,8px)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                                onClick={() => result && canOpenVisualization && onOpenResultVisualization(result)}
                                disabled={actionsDisabled || !canOpenVisualization || isVisualizationPending}
                                title={
                                  isVisualizationPending
                                    ? '시각화 요청 중'
                                    : actionsDisabled
                                      ? '요청 처리 중'
                                    : canOpenVisualization
                                      ? '결과 시각화 열기'
                                      : '연결된 결과가 없습니다'
                                }
                              >
                                <span className="relative grid place-items-center">
                                  <Eye className={`h-3.5 w-3.5 text-primary transition-opacity motion-reduce:transition-none ${isVisualizationPending ? 'opacity-20' : 'opacity-100'}`} />
                                  {isVisualizationPending && (
                                    <Loader2 className="absolute h-5 w-5 animate-spin text-primary motion-reduce:animate-none" />
                                  )}
                                </span>
                              </Button>
                            )}
                          </div>
                        </td>
                        <td className="col-span-2 border-t p-0 sm:hidden">
                          <details className="group" style={RESULT_SUBTLE_SURFACE_STYLE}>
                            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 text-[0.8125rem] font-semibold text-[var(--pfm-primary,#1e3a5f)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#1e3a5f)] [&::-webkit-details-marker]:hidden">
                              {t('simulation2.jobResults.technicalDetails')}
                              <ChevronDown aria-hidden="true" className="h-4 w-4 text-primary transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                            </summary>
                            <dl className="space-y-2 border-t px-3 py-3 text-xs">
                              <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
                                <dt className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.jobResults.taskId')}</dt>
                                <dd className="truncate font-mono text-[var(--pfm-text,#0f172a)]">{job.jobId}</dd>
                              </div>
                              <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
                                <dt className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.jobResults.resultId')}</dt>
                                <dd className="truncate font-mono text-[var(--pfm-text,#0f172a)]">{result?.resultId ?? '-'}</dd>
                              </div>
                              <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
                                <dt className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.jobResults.columnMpi')}</dt>
                                <dd className="truncate text-[var(--pfm-text,#0f172a)]" title={mpiSummary ?? '-'}>{mpiSummary ?? '-'}</dd>
                              </div>
                            </dl>
                          </details>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
    </div>
  );

  if (bare) {
    return (
      <div className="space-y-2">
        {body}
      </div>
    );
  }

  return (
    <Card className="min-w-0 shadow-none" style={RESULT_SURFACE_STYLE}>
      <CardHeader className="p-4 md:p-5">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <PlayCircle className="h-4 w-4" />
            {t('simulation2.jobResults.cardTitle')}
          </CardTitle>
          {refreshButton}
        </div>
      </CardHeader>
      <CardContent className="min-w-0 p-4 pt-0 md:p-5 md:pt-0">{body}</CardContent>
    </Card>
  );
}

function JobResultListCardWithLocalData(props: JobResultListCardProps) {
  const jobResults = useSimulationJobResults({
    simulationId: props.simulationId,
    refreshKey: props.refreshKey,
  });

  return <JobResultListCardContent {...props} jobResults={jobResults} />;
}

export function JobResultListCard(props: JobResultListCardProps) {
  if (props.jobResults) {
    return <JobResultListCardContent {...props} jobResults={props.jobResults} />;
  }

  return <JobResultListCardWithLocalData {...props} />;
}
