'use client';

import React from 'react';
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
  // 사용자가 결과 행을 선택했을 때 호출. 시각화 생성과 분리한다.
  onSelectResult?: (result: ResultSummary) => void;
  // 사용자가 별도 시각화 액션을 눌렀을 때만 호출한다.
  onOpenResultVisualization?: (result: ResultSummary) => void;
  // 권한이 확인된 사용자에게 종료된 job의 feedback sheet 진입점을 보여준다.
  canOpenFeedbackSheet?: boolean;
  onOpenFeedbackSheet?: (jobId: string) => void;
  selectedResultId?: string | null;
  // true 면 Card / CardHeader / CardContent 래퍼 없이 본문만 렌더한다.
  // 통합 탭 카드 (WorkspaceTabsCard) 안에서 사용한다.
  bare?: boolean;
}

const JOB_STATUS_META: Record<JobStatus, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  submitted: { label: '제출됨', Icon: Clock },
  pending:   { label: '대기',   Icon: Clock },
  running:   { label: '실행',   Icon: Loader },
  completed: { label: '완료',   Icon: CheckCircle2 },
  failed:    { label: '실패',   Icon: XCircle },
  cancelled: { label: '취소됨', Icon: StopCircle },
};

const RESULT_STATUS_META: Record<'completed' | 'failed', { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  completed: { label: '완료', Icon: CheckCircle2 },
  failed:    { label: '실패', Icon: XCircle },
};

function getNoResultReason(status: JobStatus) {
  if (status === 'failed') return '시뮬레이션 실패로 산출물이 없습니다.';
  if (status === 'cancelled') return '작업 취소로 결과가 없습니다.';
  if (status === 'completed') return '결과 레코드가 아직 없습니다.';
  return '작업 완료 후 결과가 연결됩니다.';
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
  onSelectResult,
  onOpenResultVisualization,
  canOpenFeedbackSheet = false,
  onOpenFeedbackSheet,
  selectedResultId = null,
  bare = false,
}: JobResultListCardProps & { jobResults: SimulationJobResultsState }) {
  const {
    jobs,
    results,
    error,
    loading,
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
      title="새로고침"
    >
      <RotateCcw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
    </Button>
  );

  // 어떤 시뮬레이션의 잡/결과를 보여주는지 명시. 길면 truncate.
  const simulationTitleRow = simulationId ? (
    <div
      className="flex items-center gap-2 rounded-[var(--pfm-radius-control,8px)] border px-3 py-2"
      style={RESULT_SUBTLE_SURFACE_STYLE}
    >
      <FlaskConical className="h-4 w-4 flex-shrink-0 text-[var(--pfm-primary,#1e3a5f)]" />
      <span className="truncate text-[13px] font-medium text-[var(--pfm-text,#0f172a)]" title={simulationTitle ?? simulationId}>
        {simulationTitle || '시뮬레이션 (제목 없음)'}
      </span>
    </div>
  ) : null;

  if (!simulationId) {
    const emptyBody = (
      <p className="text-[13px] leading-5 text-[var(--pfm-text-muted,#64748b)]">
        시뮬레이션을 선택하면 실행 작업과 결과가 표시됩니다.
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
            Task
          </CardTitle>
        </CardHeader>
        <CardContent>{emptyBody}</CardContent>
      </Card>
    );
  }

  const body = (
    <div className="space-y-3 text-[var(--pfm-text,#0f172a)]">
        {simulationTitleRow}
        {error && (
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-[13px]">{error}</AlertDescription>
          </Alert>
        )}

        {loading && !jobs && !results && (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
          </div>
        )}

        <section>
          {jobs && jobs.length === 0 && (
            <p className="text-[13px] text-[var(--pfm-text-muted,#64748b)]">아직 Task가 없습니다.</p>
          )}
          {jobs && jobs.length > 0 && (
            <div
              className="overflow-x-auto rounded-[var(--pfm-radius-panel,12px)] border max-sm:overflow-visible max-sm:border-0"
              style={RESULT_SURFACE_STYLE}
            >
              <table className="w-full min-w-[760px] text-left text-[13px] max-sm:block max-sm:min-w-0">
                <thead className="border-b bg-[var(--pfm-surface-subtle,#f8fafc)] text-xs uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#64748b)] max-sm:sr-only">
                  <tr>
                    <th className="px-2.5 py-2 font-semibold">Task</th>
                    <th className="px-2.5 py-2 font-semibold">Job status</th>
                    <th className="px-2.5 py-2 font-semibold">Result</th>
                    <th className="px-2.5 py-2 font-semibold">Submitted</th>
                    <th className="px-2.5 py-2 font-semibold">MPI</th>
                    <th className="px-2.5 py-2 text-right font-semibold">Action</th>
                    <th className="px-2.5 py-2 font-semibold sm:hidden">Details</th>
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
                    const isSelected = !!result && selectedResultId === result.resultId;
                    const canSelectResult = !!result && !!onSelectResult;
                    const canOpenVisualization = !!result && !!onOpenResultVisualization && result.status === 'completed';
                    const isVisualizationPending = !!result
                      && result.resultId === visualizationPendingResultId;
                    const canOpenFeedbackForJob = canOpenFeedbackSheet
                      && !!onOpenFeedbackSheet
                      && isTerminalJobStatus(job.status);

                    return (
                      <tr
                        key={job.jobId}
                        className="border-b last:border-b-0 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:overflow-hidden max-sm:rounded-[var(--pfm-radius-panel,12px)] max-sm:border max-sm:last:border-b"
                        style={isSelected
                          ? {
                              ...RESULT_SURFACE_STYLE,
                              backgroundColor: 'var(--pfm-primary-soft, #e0e7ff)',
                            }
                          : RESULT_SURFACE_STYLE}
                      >
                        <td className="px-3 py-3 align-middle max-sm:min-w-0 max-sm:pb-2">
                          {/* 제출 시 입력한 제목을 우선 표시하고, 빈 제목만 jobId 로 폴백한다 (백엔드 계약과 동일). */}
                          <span
                            className={`block truncate text-[13px] font-semibold text-[var(--pfm-text,#0f172a)] ${job.title ? '' : 'font-mono'}`}
                            title={job.title ? `${job.title} (${job.jobId})` : job.jobId}
                          >
                            {job.title || job.jobId.slice(0, 12)}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-middle max-sm:pl-0 max-sm:pb-2">
                          <PfmStatusPill
                            label={jobMeta.label}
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
                              aria-pressed={isSelected}
                              onClick={() => onSelectResult?.(result)}
                              title={canSelectResult ? '결과 상세 선택' : undefined}
                              className={`group flex min-h-9 min-w-0 items-center gap-2 text-left [@media(pointer:coarse)]:min-h-11 ${
                                canSelectResult ? 'hover:text-[var(--pfm-primary,#1e3a5f)]' : 'cursor-default'
                              }`}
                            >
                              <PfmStatusPill
                                label={resultMeta.label}
                                tone={getResultStatusTone(result.status)}
                                icon={ResultStatusIcon}
                              />
                              <span className="block max-w-[160px] truncate font-mono text-xs text-[var(--pfm-text-muted,#64748b)] group-hover:text-[var(--pfm-primary,#1e3a5f)]" title={result.resultId}>
                                {result.resultId.slice(0, 12)}
                              </span>
                            </button>
                          ) : (
                            <span className="flex min-w-0 flex-col gap-1">
                              <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--pfm-text-muted,#64748b)]">
                                <MinusCircle className="h-3.5 w-3.5" />
                                결과 없음
                              </span>
                              <span className="max-w-[240px] truncate text-xs text-[var(--pfm-text-muted,#64748b)]" title={getNoResultReason(job.status)}>
                                {getNoResultReason(job.status)}
                              </span>
                            </span>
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
                                title="피드백 Sheet 열기"
                              >
                                <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--pfm-status-success,#166a4f)]" />
                              </Button>
                            )}
                            {isCancellableJobStatus(job.status) && onCancelJob && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 rounded-[var(--pfm-radius-control,8px)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                                onClick={() => onCancelJob(job.jobId)}
                                disabled={actionsDisabled}
                                title={actionsDisabled ? '요청 처리 중' : '작업 취소'}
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
                                      : result
                                        ? '완료된 결과만 시각화할 수 있습니다'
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
                            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 text-[13px] font-semibold text-[var(--pfm-primary,#1e3a5f)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#1e3a5f)] [&::-webkit-details-marker]:hidden">
                              Technical details
                              <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                            </summary>
                            <dl className="space-y-2 border-t px-3 py-3 text-xs">
                              <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
                                <dt className="text-[var(--pfm-text-muted,#64748b)]">Task ID</dt>
                                <dd className="truncate font-mono text-[var(--pfm-text,#0f172a)]">{job.jobId}</dd>
                              </div>
                              <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
                                <dt className="text-[var(--pfm-text-muted,#64748b)]">Result ID</dt>
                                <dd className="truncate font-mono text-[var(--pfm-text,#0f172a)]">{result?.resultId ?? '-'}</dd>
                              </div>
                              <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
                                <dt className="text-[var(--pfm-text-muted,#64748b)]">MPI</dt>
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
            Task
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
