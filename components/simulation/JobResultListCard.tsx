'use client';

import React, { useEffect, useState, useCallback } from 'react';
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
} from 'lucide-react';
import {
  isCancellableJobStatus,
  listSimulationJobs,
  type JobStatus,
  type JobSummary,
} from '@/lib/api/jobs';
import {
  listSimulationResults,
  type ResultSummary,
} from '@/lib/api/results';
import { formatRelativeTime } from '@/lib/utils';
import { ApiError } from '@/lib/apiClient';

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
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  const [results, setResults] = useState<ResultSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchAll = useCallback(async () => {
    if (!simulationId) {
      setJobs(null);
      setResults(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [jobsRes, resultsRes] = await Promise.all([
        listSimulationJobs(simulationId, { sync: false }),
        listSimulationResults(simulationId),
      ]);
      setJobs(jobsRes.items);
      setResults(resultsRes.items);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '잡/결과 목록을 불러오지 못했습니다.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [simulationId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, refreshKey]);

  const refreshButton = (
    <Button
      variant="ghost"
      size="icon"
      className="h-6 w-6 flex-shrink-0"
      onClick={fetchAll}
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
            잡 / 결과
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

        {/* Jobs */}
        <section>
          <h4 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
            실행 작업
          </h4>
          {jobs && jobs.length === 0 && (
            <p className="text-xs text-muted-foreground">아직 실행 작업이 없습니다.</p>
          )}
          <div className="space-y-1.5">
            {jobs?.map((j) => {
              const meta = JOB_STATUS_META[j.status];
              const StatusIcon = meta.Icon;
              // submitted/pending 은 정적 Clock, running 만 회전 → 시각적 구별
              const animateIcon = j.status === 'running';
              const mpiSummary = formatMpiSummary(j);
              return (
                <div
                  key={j.jobId}
                  className="flex items-center gap-2 rounded-md border border-transparent bg-muted/30 px-2.5 py-1.5"
                >
                  <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${meta.tone}`}>
                    <StatusIcon className={`h-2.5 w-2.5 ${animateIcon ? 'animate-spin' : ''}`} />
                    {meta.label}
                  </span>
                  <span className="ml-1 truncate text-[10px] text-muted-foreground" title={j.jobId}>
                    {j.jobId.slice(0, 8)}
                  </span>
                  {mpiSummary && (
                    <span className="hidden truncate text-[10px] text-muted-foreground sm:inline" title={mpiSummary}>
                      {mpiSummary}
                    </span>
                  )}
                  <span className="ml-auto text-[10px] text-muted-foreground whitespace-nowrap">
                    {formatRelativeTime(j.submittedAt)}
                  </span>
                  {isCancellableJobStatus(j.status) && onCancelJob && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5"
                      onClick={() => onCancelJob(j.jobId)}
                      disabled={actionsDisabled}
                      title={actionsDisabled ? '요청 처리 중' : '작업 취소'}
                    >
                      <StopCircle className="h-3 w-3 text-red-500" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Results */}
        <section>
          <h4 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
            결과
          </h4>
          {results && results.length === 0 && (
            <p className="text-xs text-muted-foreground">아직 결과가 없습니다.</p>
          )}
          <div className="space-y-1.5">
            {results?.map((r) => {
              const meta = RESULT_STATUS_META[r.status];
              const StatusIcon = meta.Icon;
              const isSelected = selectedResultId === r.resultId;
              const canSelect = !!onSelectResult;
              const canOpenVisualization = !!onOpenResultVisualization && r.status === 'completed';
              return (
                <div
                  key={r.resultId}
                  className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 ${
                    isSelected
                      ? 'border-primary/40 bg-primary/10'
                      : 'border-transparent bg-muted/30'
                  }`}
                >
                  <button
                    type="button"
                    disabled={!canSelect}
                    onClick={() => onSelectResult?.(r)}
                    title={canSelect ? '결과 상세 선택' : undefined}
                    className={`flex min-w-0 flex-1 items-center gap-2 text-left ${
                      canSelect ? 'hover:text-primary' : 'cursor-default'
                    }`}
                  >
                    <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${meta.tone}`}>
                      <StatusIcon className="h-2.5 w-2.5" />
                      {meta.label}
                    </span>
                    <span className="truncate text-[10px] text-muted-foreground" title={r.resultId}>
                      {r.resultId.slice(0, 8)}
                    </span>
                    <span className="ml-auto text-[10px] text-muted-foreground whitespace-nowrap">
                      {formatRelativeTime(r.createdAt)}
                    </span>
                  </button>
                  {onOpenResultVisualization && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5 flex-shrink-0"
                      onClick={() => canOpenVisualization && onOpenResultVisualization(r)}
                      disabled={actionsDisabled || !canOpenVisualization}
                      title={
                        actionsDisabled
                          ? '요청 처리 중'
                          : canOpenVisualization
                            ? '결과 시각화 열기'
                            : '완료된 결과만 시각화할 수 있습니다'
                      }
                    >
                      <Eye className="h-3 w-3 text-primary" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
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
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <PlayCircle className="h-4 w-4" />
            잡 / 결과
          </CardTitle>
          {refreshButton}
        </div>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
