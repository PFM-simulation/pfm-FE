'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Beaker,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FlaskConical,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { AuthUser } from '@/lib/auth';
import { FeedbackBoardDialog } from '@/components/pages/simulation/feedback/FeedbackBoardDialog';
import {
  buildExperimentCsv,
  filterAndSortExperimentRows,
  formatComposition,
  getEnrichmentDisplayValue,
  getExperimentDate,
  getExperimentOutcome,
  getRowEnrichmentStatus,
  type ExperimentDashboardRow,
  type ExperimentEnrichmentStatus,
  type ExperimentOutcomeFilter,
  type ExperimentSortKey,
} from './experimentDashboardHelpers';
import {
  EXPERIMENT_DASHBOARD_PAGE_SIZE,
  useExperimentDashboardData,
} from './useExperimentDashboardData';

const OUTCOME_OPTIONS: Array<{ value: ExperimentOutcomeFilter; label: string }> = [
  { value: 'all', label: '전체 결과' },
  { value: 'success', label: '성공' },
  { value: 'failed', label: '실패/취소' },
  { value: 'in-progress', label: '진행 중' },
  { value: 'not-started', label: '미실행' },
];

const SORT_OPTIONS: Array<{ value: ExperimentSortKey; label: string }> = [
  { value: 'date-desc', label: '최근 시뮬레이션순' },
  { value: 'date-asc', label: '오래된 시뮬레이션순' },
  { value: 'type-asc', label: '시뮬레이션 종류순' },
  { value: 'alloy-asc', label: '합금순' },
  { value: 'owner-asc', label: '사용자순' },
  { value: 'status-asc', label: '결과순' },
];

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('ko-KR', {
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function outcomeBadge(row: ExperimentDashboardRow) {
  const outcome = getExperimentOutcome(row);
  if (outcome === 'unknown') {
    return row.enrichment.jobs === 'error' ? (
      <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700">결과 확인 실패</Badge>
    ) : (
      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">결과 확인 중</Badge>
    );
  }
  if (outcome === 'success') {
    return <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50">성공</Badge>;
  }
  if (outcome === 'failed') {
    return <Badge className="border-red-200 bg-red-50 text-red-700 hover:bg-red-50">실패</Badge>;
  }
  if (outcome === 'in-progress') {
    return <Badge className="border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-50">진행 중</Badge>;
  }
  return <Badge variant="outline" className="text-slate-500">미실행</Badge>;
}

function RowEnrichmentBadge({ row }: { row: ExperimentDashboardRow }) {
  const status = getRowEnrichmentStatus(row);
  if (status === 'complete') return null;
  return status === 'error' ? (
    <Badge variant="outline" className="border-red-200 bg-red-50 text-[10px] text-red-700">일부 정보 오류</Badge>
  ) : (
    <Badge variant="outline" className="border-amber-200 bg-amber-50 text-[10px] text-amber-700">정보 확인 중</Badge>
  );
}

function MetricCard({
  icon,
  label,
  value,
  detail,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  detail: string;
  className?: string;
}) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${className ?? 'bg-slate-100 text-slate-700'}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <div className="flex items-baseline gap-2">
            <strong className="text-2xl tabular-nums text-slate-950">{value}</strong>
            <span className="truncate text-[11px] text-slate-400">{detail}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function AnnotationText({
  value,
  status,
  empty = '미작성',
}: {
  value: string;
  status: ExperimentEnrichmentStatus;
  empty?: string;
}) {
  if (status === 'loading') {
    return <span className="text-xs text-amber-700">확인 중...</span>;
  }
  if (status === 'error') {
    return <span className="text-xs font-medium text-red-700">불러오기 실패</span>;
  }
  return value ? (
    <span className="line-clamp-2 text-xs leading-5 text-slate-700" title={value}>{value}</span>
  ) : (
    <span className="text-xs text-slate-400">{empty}</span>
  );
}

export function ExperimentDashboardPage({ user }: { user: AuthUser }) {
  const router = useRouter();
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [outcome, setOutcome] = useState<ExperimentOutcomeFilter>('all');
  const [simulationType, setSimulationType] = useState('all');
  const [alloySystem, setAlloySystem] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState<ExperimentSortKey>('date-desc');
  const [selectedSimulationId, setSelectedSimulationId] = useState<string | null>(null);

  const {
    simulationsQuery,
    simulationsHaveSnapshot,
    summaries,
    rows,
    summary: {
      outcomeCounts,
      knownOutcomeCount,
      hasEnrichmentError,
      hasIncompleteEnrichment,
    },
    isDashboardRefreshing,
    refreshAll,
  } = useExperimentDashboardData({ user, page });

  const simulationTypes = useMemo(() => Array.from(new Set(
    rows.map(row => row.detail?.simulationType).filter((value): value is string => Boolean(value)),
  )).sort(), [rows]);
  const alloySystems = useMemo(() => Array.from(new Set(
    rows.map(row => row.detail?.alloySystem).filter((value): value is string => Boolean(value)),
  )).sort(), [rows]);

  const filteredRows = useMemo(() => filterAndSortExperimentRows(rows, {
    query,
    outcome,
    simulationType,
    alloySystem,
    dateFrom,
    dateTo,
    sort,
  }), [alloySystem, dateFrom, dateTo, outcome, query, rows, simulationType, sort]);

  const selectedRow = rows.find(row => row.summary.simulationId === selectedSimulationId) ?? null;
  const canExportCsv = filteredRows.length > 0
    && !hasIncompleteEnrichment
    && !isDashboardRefreshing
    && !simulationsQuery.isError;

  const downloadCsv = () => {
    if (!canExportCsv) return;
    const csv = `\uFEFF${buildExperimentCsv(filteredRows)}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `pfm-experiments-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (user.role !== 'admin') {
    return (
      <main className="min-h-[70vh] bg-slate-50 px-4 py-10">
        <div className="mx-auto max-w-xl">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>관리자 권한이 필요합니다</AlertTitle>
            <AlertDescription>전체 사용자 시뮬레이션 대시보드는 ADMIN 계정만 접근할 수 있습니다.</AlertDescription>
          </Alert>
          <Button className="mt-4" variant="outline" onClick={() => router.replace('/simulation2')}>
            <ArrowLeft className="h-4 w-4" /> 워크벤치로 돌아가기
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7f8] px-3 py-5 sm:px-5 lg:px-7">
      <div className="mx-auto flex max-w-[1680px] flex-col gap-4">
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <FlaskConical className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-tight text-slate-950">PFM 시뮬레이션 대시보드</h1>
                  <Badge variant="outline" className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700">
                    <ShieldCheck className="h-3 w-3" /> ADMIN
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  모든 사용자의 시뮬레이션 실행 이력, 결과, 자동 생성 파라미터와 수동 기록을 관리합니다.
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push('/simulation2')}>
              <ArrowLeft className="h-4 w-4" /> 워크벤치
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={downloadCsv}
              disabled={!canExportCsv}
              title={!canExportCsv && filteredRows.length > 0 ? '상세, Job, Feedback 정보를 모두 확인한 뒤 내보낼 수 있습니다.' : undefined}
            >
              <Download className="h-4 w-4" /> CSV 내보내기
            </Button>
            <Button size="sm" onClick={() => void refreshAll()} disabled={isDashboardRefreshing}>
              <RefreshCw className={`h-4 w-4 ${isDashboardRefreshing ? 'animate-spin' : ''}`} /> 새로고침
            </Button>
          </div>
        </header>

        <Alert className="border-blue-200 bg-blue-50/70 text-blue-950">
          <CircleDashed className="h-4 w-4 text-primary" />
          <AlertTitle className="text-sm">자동 기록 활성화</AlertTitle>
          <AlertDescription className="text-xs text-blue-800">
            사용자가 파라미터를 확정하고 시뮬레이션을 시작하면 사용자·합금·조성·시뮬레이션 일시·생성 파라미터·Job 결과가 자동 기록됩니다. 테스트 목적·버그·실패 원인은 Job에 연결된 Feedback Sheet에서 작성합니다.
          </AlertDescription>
        </Alert>

        {rows.length > 0 && hasIncompleteEnrichment && (
          <Alert className={hasEnrichmentError ? 'border-red-200 bg-red-50 text-red-950' : 'border-amber-200 bg-amber-50 text-amber-950'}>
            {hasEnrichmentError ? <AlertCircle className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}
            <AlertTitle className="text-sm">
              {hasEnrichmentError ? '일부 시뮬레이션 정보를 불러오지 못했습니다' : '시뮬레이션 정보를 확인하고 있습니다'}
            </AlertTitle>
            <AlertDescription className="text-xs">
              실패하거나 아직 도착하지 않은 상세, Job, Feedback 데이터는 미실행·미작성으로 계산하지 않습니다. 모든 정보가 확인될 때까지 CSV 내보내기도 사용할 수 없습니다.
            </AlertDescription>
          </Alert>
        )}

        {simulationsHaveSnapshot && (
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard icon={<Beaker className="h-5 w-5" />} label="전체 시뮬레이션" value={rows.length} detail="현재 페이지" className="bg-slate-100 text-slate-700" />
            <MetricCard icon={<CheckCircle2 className="h-5 w-5" />} label="성공" value={outcomeCounts.success} detail={knownOutcomeCount ? `${Math.round((outcomeCounts.success / knownOutcomeCount) * 100)}% · 확인 ${knownOutcomeCount}건` : '확인된 결과 없음'} className="bg-emerald-50 text-emerald-700" />
            <MetricCard icon={<XCircle className="h-5 w-5" />} label="실패/취소" value={outcomeCounts.failed} detail={knownOutcomeCount ? `${Math.round((outcomeCounts.failed / knownOutcomeCount) * 100)}% · 확인 ${knownOutcomeCount}건` : '확인된 결과 없음'} className="bg-red-50 text-red-700" />
            <MetricCard icon={<Loader2 className={`h-5 w-5 text-primary ${outcomeCounts['in-progress'] ? 'animate-spin' : ''}`} />} label="진행 중" value={outcomeCounts['in-progress']} detail={outcomeCounts.unknown ? `${outcomeCounts.unknown}건 결과 확인 필요` : '실시간 갱신'} className="bg-blue-50 text-blue-700" />
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_160px_160px_160px_150px_150px_170px]">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input value={query} onChange={event => setQuery(event.target.value)} placeholder="사용자, 합금, 목적, 버그 검색" className="h-9 pl-9 text-xs" />
            </div>
            <Select value={outcome} onValueChange={value => setOutcome(value as ExperimentOutcomeFilter)}>
              <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{OUTCOME_OPTIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={simulationType} onValueChange={setSimulationType}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="시뮬레이션 종류" /></SelectTrigger>
              <SelectContent><SelectItem value="all">전체 종류</SelectItem>{simulationTypes.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={alloySystem} onValueChange={setAlloySystem}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="합금" /></SelectTrigger>
              <SelectContent><SelectItem value="all">전체 합금</SelectItem>{alloySystems.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
            </Select>
            <div><Label htmlFor="experiment-date-from" className="sr-only">시작일</Label><Input id="experiment-date-from" type="date" value={dateFrom} onChange={event => setDateFrom(event.target.value)} className="h-9 text-xs" /></div>
            <div><Label htmlFor="experiment-date-to" className="sr-only">종료일</Label><Input id="experiment-date-to" type="date" value={dateTo} onChange={event => setDateTo(event.target.value)} className="h-9 text-xs" /></div>
            <Select value={sort} onValueChange={value => setSort(value as ExperimentSortKey)}>
              <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{SORT_OPTIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          {simulationsQuery.isError && (
            <div className="space-y-2 p-4">
              <ApiErrorNotice
                error={simulationsQuery.error}
                title={simulationsHaveSnapshot
                  ? '시뮬레이션 이력을 새로고침하지 못했습니다. 마지막으로 불러온 목록을 표시합니다.'
                  : '시뮬레이션 이력을 불러오지 못했습니다.'}
                showDetails
                audience="admin"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={simulationsQuery.isFetching}
                onClick={() => { void simulationsQuery.refetch(); }}
              >
                다시 시도
              </Button>
            </div>
          )}

          {!simulationsHaveSnapshot && simulationsQuery.isLoading ? (
            <div className="flex min-h-72 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> 시뮬레이션 이력을 불러오는 중...</div>
          ) : simulationsHaveSnapshot ? (
            <div className="overflow-x-auto">
              <Table className="min-w-[1420px] text-xs">
                <TableHeader>
                  <TableRow className="bg-slate-50 hover:bg-slate-50">
                    <TableHead className="w-32">시뮬레이션 일시</TableHead>
                    <TableHead className="w-36">사용자</TableHead>
                    <TableHead className="w-28">합금</TableHead>
                    <TableHead className="w-44">조성</TableHead>
                    <TableHead className="w-36">시뮬레이션 종류</TableHead>
                    <TableHead className="min-w-56">테스트 목적</TableHead>
                    <TableHead className="w-24">성공 여부</TableHead>
                    <TableHead className="min-w-56">버그 리포트 / 실패 원인</TableHead>
                    <TableHead className="w-24 text-right">상세</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.length ? filteredRows.map(row => {
                    const rowEnrichmentStatus = getRowEnrichmentStatus(row);
                    return (
                      <TableRow
                        key={row.summary.simulationId}
                        className={`cursor-pointer align-top hover:bg-slate-50/80 ${rowEnrichmentStatus === 'error' ? 'bg-red-50/30' : rowEnrichmentStatus === 'loading' ? 'bg-amber-50/30' : ''}`}
                        onClick={() => setSelectedSimulationId(row.summary.simulationId)}
                      >
                        <TableCell className="whitespace-nowrap font-mono text-[11px] text-slate-600">{formatDateTime(getExperimentDate(row))}</TableCell>
                        <TableCell><p className="font-medium text-slate-900">{row.summary.owner.name}</p><p className="mt-0.5 max-w-32 truncate font-mono text-[10px] text-slate-400">{row.summary.owner.userId}</p></TableCell>
                        <TableCell className="font-semibold text-slate-900">{getEnrichmentDisplayValue(row.detail?.alloySystem, row.enrichment.detail)}</TableCell>
                        <TableCell>{getEnrichmentDisplayValue(row.enrichment.detail === 'complete' ? formatComposition(row.detail) : null, row.enrichment.detail)}</TableCell>
                        <TableCell><Badge variant="secondary" className="font-normal">{getEnrichmentDisplayValue(row.detail?.simulationType, row.enrichment.detail)}</Badge></TableCell>
                        <TableCell><AnnotationText value={row.annotation.purpose} status={row.enrichment.annotation} /></TableCell>
                        <TableCell><div className="flex flex-col items-start gap-1">{outcomeBadge(row)}<RowEnrichmentBadge row={row} /></div></TableCell>
                        <TableCell><AnnotationText value={[row.annotation.bugReport, row.annotation.failureReason].filter(Boolean).join(' · ')} status={row.enrichment.annotation} /></TableCell>
                        <TableCell className="text-right"><Button type="button" variant="ghost" size="sm" className="h-7 text-xs">보기</Button></TableCell>
                      </TableRow>
                    );
                  }) : (
                    <TableRow><TableCell colSpan={9} className="h-52 text-center text-sm text-slate-500">조건에 맞는 시뮬레이션이 없습니다.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          ) : null}

          <div className="flex flex-col gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>현재 페이지 {filteredRows.length}건 · 서버 페이지 {page}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-8" disabled={page <= 1 || simulationsQuery.isFetching} onClick={() => setPage(value => Math.max(1, value - 1))}><ChevronLeft className="h-4 w-4" /> 이전</Button>
              <Button variant="outline" size="sm" className="h-8" disabled={summaries.length < EXPERIMENT_DASHBOARD_PAGE_SIZE || simulationsQuery.isFetching} onClick={() => setPage(value => value + 1)}>다음 <ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        </section>
      </div>

      <Dialog open={Boolean(selectedRow)} onOpenChange={open => !open && setSelectedSimulationId(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          {selectedRow && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2 pr-8">
                  <DialogTitle>{selectedRow.summary.title}</DialogTitle>
                  {outcomeBadge(selectedRow)}
                  <RowEnrichmentBadge row={selectedRow} />
                </div>
                <DialogDescription>{selectedRow.summary.owner.name} · {formatDateTime(getExperimentDate(selectedRow))}</DialogDescription>
              </DialogHeader>
              {getRowEnrichmentStatus(selectedRow) !== 'complete' && (
                <Alert className={getRowEnrichmentStatus(selectedRow) === 'error' ? 'border-red-200 bg-red-50 text-red-950' : 'border-amber-200 bg-amber-50 text-amber-950'}>
                  {getRowEnrichmentStatus(selectedRow) === 'error' ? <AlertCircle className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}
                  <AlertTitle className="text-sm">시뮬레이션 정보가 완전하지 않습니다</AlertTitle>
                  <AlertDescription className="text-xs">확인되지 않은 값은 빈 값이나 미실행 상태로 간주하지 않습니다. 새로고침 후 다시 확인해 주세요.</AlertDescription>
                </Alert>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['합금', getEnrichmentDisplayValue(selectedRow.detail?.alloySystem, selectedRow.enrichment.detail)],
                  ['조성', getEnrichmentDisplayValue(selectedRow.enrichment.detail === 'complete' ? formatComposition(selectedRow.detail) : null, selectedRow.enrichment.detail)],
                  ['시뮬레이션 종류', getEnrichmentDisplayValue(selectedRow.detail?.simulationType, selectedRow.enrichment.detail)],
                  ['Job 상태', getEnrichmentDisplayValue(selectedRow.latestJob?.status ?? selectedRow.summary.status, selectedRow.enrichment.jobs)],
                ].map(([label, value]) => <div key={label} className="rounded-lg border bg-slate-50 p-3"><p className="text-[11px] font-medium text-slate-500">{label}</p><p className="mt-1 break-words text-sm font-medium text-slate-900">{value}</p></div>)}
              </div>
              <div className="grid gap-3 lg:grid-cols-3">
                <div className="rounded-lg border p-3"><p className="text-xs font-semibold text-slate-700">테스트 목적</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{getEnrichmentDisplayValue(selectedRow.annotation.purpose, selectedRow.enrichment.annotation, 'Feedback Sheet에서 작성하세요.')}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs font-semibold text-slate-700">버그 리포트</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{getEnrichmentDisplayValue(selectedRow.annotation.bugReport, selectedRow.enrichment.annotation, '작성된 내용이 없습니다.')}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs font-semibold text-slate-700">실패 예상 원인</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{getEnrichmentDisplayValue(selectedRow.annotation.failureReason, selectedRow.enrichment.annotation, '작성된 내용이 없습니다.')}</p></div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-700">자동 생성 파라미터</p>
                <pre className="max-h-72 overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-5 text-slate-100">{selectedRow.enrichment.detail === 'complete' ? JSON.stringify(selectedRow.detail?.parameters ?? {}, null, 2) : getEnrichmentDisplayValue(null, selectedRow.enrichment.detail)}</pre>
              </div>
              <div className="grid gap-2 rounded-lg border bg-slate-50 p-3 font-mono text-[11px] text-slate-500 sm:grid-cols-2">
                <span>Simulation: {selectedRow.summary.simulationId}</span>
                <span>Job: {selectedRow.latestJob?.jobId ?? '-'}</span>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => router.push(`/cmsl20043?tab=simulations&simulationId=${encodeURIComponent(selectedRow.summary.simulationId)}`)}>운영 상세 <ExternalLink className="h-4 w-4" /></Button>
                <Button onClick={() => setIsFeedbackOpen(true)}><FileSpreadsheet className="h-4 w-4" /> 연구자 게시판</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <FeedbackBoardDialog user={user} open={isFeedbackOpen} onOpenChange={setIsFeedbackOpen} />
    </main>
  );
}
