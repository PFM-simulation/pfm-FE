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
} from 'lucide-react';
import {
  isCancellableJobStatus,
  type JobStatus,
  type JobSummary,
} from '@/lib/api/jobs';
import {
  type ResultSummary,
} from '@/lib/api/results';
import { formatRelativeTime } from '@/lib/utils';
import { useSimulationJobResults } from '@/components/simulation/sessions/useSimulationJobResults';

interface JobResultListCardProps {
  simulationId: string | null;
  // 어떤 시뮬레이션의 잡/결과인지 사용자에게 보여주기 위한 제목.
  simulationTitle?: string | null;
  // 폴링/현재 워크플로우 진행으로 갱신이 필요할 때 부모가 키를 증가시킨다.
  refreshKey?: number;
  actionsDisabled?: boolean;
  // 사용자가 활성 잡 취소를 요청할 때 호출. 페이지의 stopWorkflow 와 연결된다.
  onCancelJob?: (jobId: string) => void;
  // 사용자가 결과 행을 선택했을 때 호출. 시각화 생성과 분리한다.
  onSelectResult?: (result: ResultSummary) => void;
  // 사용자가 별도 시각화 액션을 눌렀을 때만 호출한다.
  onOpenResultVisualization?: (result: ResultSummary) => void;
  selectedResultId?: string | null;
  // true 면 Card / CardHeader / CardContent 래퍼 없이 본문만 렌더한다.
  // 통합 탭 카드 (WorkspaceTabsCard) 안에서 사용한다.
  bare?: boolean;
}

const JOB_STATUS_META: Record<JobStatus, { label: string; tone: string; Icon: React.ComponentType<{ className?: string }> }> = {
  submitted: { label: '제출됨', tone: 'text-amber-600 dark:text-amber-400', Icon: Clock },
  pending:   { label: '대기',   tone: 'text-amber-600 dark:text-amber-400', Icon: Clock },
  running:   { label: '실행',   tone: 'text-amber-600 dark:text-amber-400', Icon: Loader },
  completed: { label: '완료',   tone: 'text-green-600 dark:text-green-400', Icon: CheckCircle2 },
  failed:    { label: '실패',   tone: 'text-red-600 dark:text-red-400',     Icon: XCircle },
  cancelled: { label: '취소됨', tone: 'text-muted-foreground',              Icon: StopCircle },
};

const RESULT_STATUS_META: Record<'completed' | 'failed', { label: string; tone: string; Icon: React.ComponentType<{ className?: string }> }> = {
  completed: { label: '완료', tone: 'text-green-600 dark:text-green-400', Icon: CheckCircle2 },
  failed:    { label: '실패', tone: 'text-red-600 dark:text-red-400',     Icon: XCircle },
};

const MOBILE_TABLE_CELL_CLASS =
  "max-sm:grid max-sm:min-w-0 max-sm:grid-cols-[5.5rem_minmax(0,1fr)] max-sm:items-start max-sm:gap-2 max-sm:px-0 max-sm:py-1.5 max-sm:before:pt-0.5 max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:tracking-wide max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)]";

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

export function JobResultListCard({
  simulationId,
  simulationTitle,
  refreshKey,
  actionsDisabled = false,
  onCancelJob,
  onSelectResult,
  onOpenResultVisualization,
  selectedResultId = null,
  bare = false,
}: JobResultListCardProps) {
  const {
    jobs,
    results,
    error,
    loading,
    refresh,
  } = useSimulationJobResults({ simulationId, refreshKey });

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
      className="h-6 w-6 flex-shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
      onClick={refresh}
      disabled={loading || !simulationId}
      title="새로고침"
    >
      <RotateCcw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
    </Button>
  );

  // 어떤 시뮬레이션의 잡/결과를 보여주는지 명시. 길면 truncate.
  const simulationTitleRow = simulationId ? (
    <div className="flex items-center gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
      <FlaskConical className="h-3 w-3 text-muted-foreground flex-shrink-0" />
      <span className="text-[11px] font-medium text-foreground truncate" title={simulationTitle ?? simulationId}>
        {simulationTitle || '시뮬레이션 (제목 없음)'}
      </span>
    </div>
  ) : null;

  if (!simulationId) {
    const emptyBody = (
      <p className="text-xs text-muted-foreground">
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
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <PlayCircle className="h-4 w-4" />
            Task
          </CardTitle>
        </CardHeader>
        <CardContent>{emptyBody}</CardContent>
      </Card>
    );
  }

  const body = (
    <div className="space-y-3">
        {simulationTitleRow}
        {error && (
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">{error}</AlertDescription>
          </Alert>
        )}

        {loading && !jobs && !results && (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}

        <section>
          {jobs && jobs.length === 0 && (
            <p className="text-xs text-muted-foreground">아직 Task가 없습니다.</p>
          )}
          {jobs && jobs.length > 0 && (
            <div className="overflow-x-auto rounded-md border bg-background max-sm:overflow-visible max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent">
              <table className="w-full min-w-[720px] text-left text-xs max-sm:block max-sm:min-w-0">
                <thead className="border-b bg-muted/30 text-[10px] uppercase tracking-wide text-muted-foreground max-sm:sr-only">
                  <tr>
                    <th className="px-2.5 py-2 font-semibold">Task</th>
                    <th className="px-2.5 py-2 font-semibold">Job status</th>
                    <th className="px-2.5 py-2 font-semibold">Result</th>
                    <th className="px-2.5 py-2 font-semibold">Submitted</th>
                    <th className="px-2.5 py-2 font-semibold">MPI</th>
                    <th className="px-2.5 py-2 text-right font-semibold">Action</th>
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

                    return (
                      <tr
                        key={job.jobId}
                        className={`border-b sm:last:border-b-0 max-sm:block max-sm:rounded-lg max-sm:border max-sm:p-3 max-sm:shadow-sm ${
                          isSelected ? 'bg-primary/10' : 'bg-background'
                        }`}
                      >
                        <td data-label="Task" className={`${MOBILE_TABLE_CELL_CLASS} px-2.5 py-2 align-top`}>
                          <span className="block truncate font-mono text-[11px] text-foreground" title={job.jobId}>
                            {job.jobId.slice(0, 12)}
                          </span>
                        </td>
                        <td data-label="Job status" className={`${MOBILE_TABLE_CELL_CLASS} px-2.5 py-2 align-top`}>
                          <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${jobMeta.tone}`}>
                            <JobStatusIcon className={`h-3 w-3 ${animateJobIcon ? 'animate-spin' : ''}`} />
                            {jobMeta.label}
                          </span>
                        </td>
                        <td data-label="Result" className={`${MOBILE_TABLE_CELL_CLASS} px-2.5 py-2 align-top`}>
                          {result && resultMeta && ResultStatusIcon ? (
                            <button
                              type="button"
                              disabled={!canSelectResult}
                              onClick={() => onSelectResult?.(result)}
                              title={canSelectResult ? '결과 상세 선택' : undefined}
                              className={`group flex min-w-0 flex-col items-start justify-center gap-0.5 text-left [@media(pointer:coarse)]:min-h-11 ${
                                canSelectResult ? 'hover:text-primary' : 'cursor-default'
                              }`}
                            >
                              <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${resultMeta.tone}`}>
                                <ResultStatusIcon className="h-3 w-3" />
                                {resultMeta.label}
                              </span>
                              <span className="block max-w-[160px] truncate font-mono text-[10px] text-muted-foreground group-hover:text-primary" title={result.resultId}>
                                {result.resultId.slice(0, 12)}
                              </span>
                            </button>
                          ) : (
                            <span className="flex min-w-0 flex-col gap-0.5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                <MinusCircle className="h-3 w-3" />
                                결과 없음
                              </span>
                              <span className="max-w-[180px] truncate text-[10px] text-muted-foreground" title={getNoResultReason(job.status)}>
                                {getNoResultReason(job.status)}
                              </span>
                            </span>
                          )}
                        </td>
                        <td
                          data-label="Submitted"
                          className={`${MOBILE_TABLE_CELL_CLASS} whitespace-nowrap px-2.5 py-2 align-top text-[11px] text-muted-foreground`}
                        >
                          {formatRelativeTime(job.submittedAt)}
                        </td>
                        <td
                          data-label="MPI"
                          className={`${MOBILE_TABLE_CELL_CLASS} px-2.5 py-2 align-top text-[11px] text-muted-foreground`}
                        >
                          <span className="block max-w-[130px] truncate" title={mpiSummary ?? '-'}>
                            {mpiSummary ?? '-'}
                          </span>
                        </td>
                        <td data-label="Action" className={`${MOBILE_TABLE_CELL_CLASS} px-2.5 py-2 align-top`}>
                          <div className="flex justify-end gap-1 max-sm:justify-start">
                            {isCancellableJobStatus(job.status) && onCancelJob && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                                onClick={() => onCancelJob(job.jobId)}
                                disabled={actionsDisabled}
                                title={actionsDisabled ? '요청 처리 중' : '작업 취소'}
                              >
                                <StopCircle className="h-3.5 w-3.5 text-red-500" />
                              </Button>
                            )}
                            {onOpenResultVisualization && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 flex-shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                                onClick={() => result && canOpenVisualization && onOpenResultVisualization(result)}
                                disabled={actionsDisabled || !canOpenVisualization}
                                title={
                                  actionsDisabled
                                    ? '요청 처리 중'
                                    : canOpenVisualization
                                      ? '결과 시각화 열기'
                                      : result
                                        ? '완료된 결과만 시각화할 수 있습니다'
                                        : '연결된 결과가 없습니다'
                                }
                              >
                                <Eye className="h-3.5 w-3.5 text-primary" />
                              </Button>
                            )}
                          </div>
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
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <PlayCircle className="h-4 w-4" />
            Task
          </CardTitle>
          {refreshButton}
        </div>
      </CardHeader>
      <CardContent className="min-w-0">{body}</CardContent>
    </Card>
  );
}
