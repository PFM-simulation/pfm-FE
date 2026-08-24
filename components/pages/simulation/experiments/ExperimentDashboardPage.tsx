'use client';

import { useMemo, useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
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
import {
  buildAdminQueryKeys,
  getSimulation,
  listAdminSimulations,
  listSimulationJobs,
  type JobSummary,
} from '@/lib/api/admin';
import {
  buildFeedbackFormQueryKeys,
  listAllFeedbackFormRows,
  listAllFeedbackForms,
} from '@/lib/api/feedbackForms';
import type { AuthUser } from '@/lib/auth';
import {
  buildAnnotationByJobId,
  buildExperimentCsv,
  filterAndSortExperimentRows,
  formatComposition,
  getExperimentDate,
  getExperimentOutcome,
  getLatestJob,
  type ExperimentDashboardRow,
  type ExperimentOutcomeFilter,
  type ExperimentSortKey,
} from './experimentDashboardHelpers';

const PAGE_SIZE = 20;
const EMPTY_ANNOTATION = { purpose: '', bugReport: '', failureReason: '' };
const EXPERIMENT_MUTABLE_QUERY_OPTIONS = {
  staleTime: 0,
  refetchOnWindowFocus: true,
} as const;

const OUTCOME_OPTIONS: Array<{ value: ExperimentOutcomeFilter; label: string }> = [
  { value: 'all', label: '전체 결과' },
  { value: 'success', label: '성공' },
  { value: 'failed', label: '실패/취소' },
  { value: 'in-progress', label: '진행 중' },
  { value: 'not-started', label: '미실행' },
];

const SORT_OPTIONS: Array<{ value: ExperimentSortKey; label: string }> = [
  { value: 'date-desc', label: '최근 실험순' },
  { value: 'date-asc', label: '오래된 실험순' },
  { value: 'type-asc', label: '실험 종류순' },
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

function AnnotationText({ value, empty = '미작성' }: { value: string; empty?: string }) {
  return value ? (
    <span className="line-clamp-2 text-xs leading-5 text-slate-700" title={value}>{value}</span>
  ) : (
    <span className="text-xs text-slate-400">{empty}</span>
  );
}

export function ExperimentDashboardPage({ user }: { user: AuthUser }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [outcome, setOutcome] = useState<ExperimentOutcomeFilter>('all');
  const [simulationType, setSimulationType] = useState('all');
  const [alloySystem, setAlloySystem] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState<ExperimentSortKey>('date-desc');
  const [selectedSimulationId, setSelectedSimulationId] = useState<string | null>(null);

  const simulationsQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulations({ page, size: PAGE_SIZE }),
    queryFn: () => listAdminSimulations({ page, size: PAGE_SIZE }),
    ...EXPERIMENT_MUTABLE_QUERY_OPTIONS,
    enabled: user.role === 'admin',
  });
  const summaries = useMemo(() => simulationsQuery.data?.items ?? [], [simulationsQuery.data?.items]);

  const detailQueries = useQueries({
    queries: summaries.map(summary => ({
      queryKey: buildAdminQueryKeys.simulationDetail(summary.simulationId),
      queryFn: () => getSimulation(summary.simulationId),
      ...EXPERIMENT_MUTABLE_QUERY_OPTIONS,
      enabled: user.role === 'admin',
    })),
  });
  const jobQueries = useQueries({
    queries: summaries.map(summary => ({
      queryKey: buildAdminQueryKeys.jobs(summary.simulationId),
      // This route does not mount Simulation2's WebSocket monitor. Its polling
      // request must be the Lab synchronization owner rather than repeatedly
      // reading an unchanged DB cache.
      queryFn: () => listSimulationJobs(summary.simulationId, { sync: true }),
      ...EXPERIMENT_MUTABLE_QUERY_OPTIONS,
      enabled: user.role === 'admin',
      refetchInterval: (queryState: { state: { data?: { items?: JobSummary[] } } }) => (
        queryState.state.data?.items === undefined
          || queryState.state.data.items.some(job => ['submitted', 'pending', 'running'].includes(job.status))
          ? 5_000
          : false
      ),
    })),
  });

  // annotation 매핑은 전체 폼/응답을 알아야 정확하므로 부분 페이지가 아닌 전 페이지를 순회한다.
  const formsQuery = useQuery({
    queryKey: buildFeedbackFormQueryKeys.allForms(),
    queryFn: () => listAllFeedbackForms(),
    ...EXPERIMENT_MUTABLE_QUERY_OPTIONS,
    enabled: user.role === 'admin',
  });
  const forms = useMemo(() => formsQuery.data ?? [], [formsQuery.data]);
  const feedbackRowQueries = useQueries({
    queries: forms.map(form => ({
      queryKey: buildFeedbackFormQueryKeys.allRows(form.formId),
      queryFn: () => listAllFeedbackFormRows(form.formId),
      ...EXPERIMENT_MUTABLE_QUERY_OPTIONS,
      enabled: user.role === 'admin',
    })),
  });

  const annotationByJobId = useMemo(() => buildAnnotationByJobId(
    forms.map((form, index) => ({
      form,
      rows: feedbackRowQueries[index]?.data ?? [],
    })),
  ), [feedbackRowQueries, forms]);

  const rows = useMemo<ExperimentDashboardRow[]>(() => summaries.map((summary, index) => {
    const jobs = jobQueries[index]?.data?.items ?? [];
    const latestJob = getLatestJob(jobs);
    return {
      summary,
      detail: detailQueries[index]?.data,
      jobs,
      latestJob,
      annotation: latestJob ? annotationByJobId.get(latestJob.jobId) ?? EMPTY_ANNOTATION : EMPTY_ANNOTATION,
    };
  }), [annotationByJobId, detailQueries, jobQueries, summaries]);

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
  const successfulCount = rows.filter(row => getExperimentOutcome(row) === 'success').length;
  const failedCount = rows.filter(row => getExperimentOutcome(row) === 'failed').length;
  const inProgressCount = rows.filter(row => getExperimentOutcome(row) === 'in-progress').length;
  const isEnrichmentLoading = detailQueries.some(item => item.isLoading) || jobQueries.some(item => item.isLoading);

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.simulationsRoot() }),
      queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.jobsRoot() }),
      queryClient.invalidateQueries({ queryKey: buildFeedbackFormQueryKeys.root }),
    ]);
  };

  const downloadCsv = () => {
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
            <AlertDescription>전체 사용자 실험 대시보드는 ADMIN 계정만 접근할 수 있습니다.</AlertDescription>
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
                  <h1 className="text-xl font-semibold tracking-tight text-slate-950">PFM 실험 대시보드</h1>
                  <Badge variant="outline" className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700">
                    <ShieldCheck className="h-3 w-3" /> ADMIN
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  모든 사용자의 실험 실행 이력, 결과, 자동 생성 파라미터와 수동 기록을 관리합니다.
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push('/simulation2')}>
              <ArrowLeft className="h-4 w-4" /> 워크벤치
            </Button>
            <Button variant="outline" size="sm" onClick={downloadCsv} disabled={filteredRows.length === 0}>
              <Download className="h-4 w-4" /> CSV 내보내기
            </Button>
            <Button size="sm" onClick={() => void refreshAll()} disabled={simulationsQuery.isFetching}>
              <RefreshCw className={`h-4 w-4 ${simulationsQuery.isFetching ? 'animate-spin' : ''}`} /> 새로고침
            </Button>
          </div>
        </header>

        <Alert className="border-blue-200 bg-blue-50/70 text-blue-950">
          <CircleDashed className="h-4 w-4 text-blue-700" />
          <AlertTitle className="text-sm">자동 기록 활성화</AlertTitle>
          <AlertDescription className="text-xs text-blue-800">
            사용자가 파라미터를 확정하고 시뮬레이션을 시작하면 사용자·합금·조성·실험 일시·생성 파라미터·Job 결과가 자동 기록됩니다. 테스트 목적·버그·실패 원인은 Job에 연결된 Feedback Sheet에서 작성합니다.
          </AlertDescription>
        </Alert>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard icon={<Beaker className="h-5 w-5" />} label="전체 실험" value={rows.length} detail="현재 페이지" className="bg-slate-100 text-slate-700" />
          <MetricCard icon={<CheckCircle2 className="h-5 w-5" />} label="성공" value={successfulCount} detail={rows.length ? `${Math.round((successfulCount / rows.length) * 100)}%` : '0%'} className="bg-emerald-50 text-emerald-700" />
          <MetricCard icon={<XCircle className="h-5 w-5" />} label="실패/취소" value={failedCount} detail={rows.length ? `${Math.round((failedCount / rows.length) * 100)}%` : '0%'} className="bg-red-50 text-red-700" />
          <MetricCard icon={<Loader2 className={`h-5 w-5 ${inProgressCount ? 'animate-spin' : ''}`} />} label="진행 중" value={inProgressCount} detail="실시간 갱신" className="bg-blue-50 text-blue-700" />
        </section>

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
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="실험 종류" /></SelectTrigger>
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

          {simulationsQuery.isError ? (
            <div className="p-4"><ApiErrorNotice error={simulationsQuery.error} showDetails audience="admin" /></div>
          ) : simulationsQuery.isLoading ? (
            <div className="flex min-h-72 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> 실험 이력을 불러오는 중...</div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="min-w-[1420px] text-xs">
                <TableHeader>
                  <TableRow className="bg-slate-50 hover:bg-slate-50">
                    <TableHead className="w-32">실험 일시</TableHead>
                    <TableHead className="w-36">사용자</TableHead>
                    <TableHead className="w-28">합금</TableHead>
                    <TableHead className="w-44">조성</TableHead>
                    <TableHead className="w-36">실험 종류</TableHead>
                    <TableHead className="min-w-56">테스트 목적</TableHead>
                    <TableHead className="w-24">성공 여부</TableHead>
                    <TableHead className="min-w-56">버그 리포트 / 실패 원인</TableHead>
                    <TableHead className="w-24 text-right">상세</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.length ? filteredRows.map(row => (
                    <TableRow key={row.summary.simulationId} className="cursor-pointer align-top hover:bg-slate-50/80" onClick={() => setSelectedSimulationId(row.summary.simulationId)}>
                      <TableCell className="whitespace-nowrap font-mono text-[11px] text-slate-600">{formatDateTime(getExperimentDate(row))}</TableCell>
                      <TableCell><p className="font-medium text-slate-900">{row.summary.owner.name}</p><p className="mt-0.5 max-w-32 truncate font-mono text-[10px] text-slate-400">{row.summary.owner.userId}</p></TableCell>
                      <TableCell className="font-semibold text-slate-900">{row.detail?.alloySystem ?? (isEnrichmentLoading ? '...' : '-')}</TableCell>
                      <TableCell>{formatComposition(row.detail)}</TableCell>
                      <TableCell><Badge variant="secondary" className="font-normal">{row.detail?.simulationType ?? '-'}</Badge></TableCell>
                      <TableCell><AnnotationText value={row.annotation.purpose} /></TableCell>
                      <TableCell>{outcomeBadge(row)}</TableCell>
                      <TableCell><AnnotationText value={[row.annotation.bugReport, row.annotation.failureReason].filter(Boolean).join(' · ')} /></TableCell>
                      <TableCell className="text-right"><Button type="button" variant="ghost" size="sm" className="h-7 text-xs">보기</Button></TableCell>
                    </TableRow>
                  )) : (
                    <TableRow><TableCell colSpan={9} className="h-52 text-center text-sm text-slate-500">조건에 맞는 실험이 없습니다.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="flex flex-col gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>현재 페이지 {filteredRows.length}건 · 서버 페이지 {page}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-8" disabled={page <= 1 || simulationsQuery.isFetching} onClick={() => setPage(value => Math.max(1, value - 1))}><ChevronLeft className="h-4 w-4" /> 이전</Button>
              <Button variant="outline" size="sm" className="h-8" disabled={summaries.length < PAGE_SIZE || simulationsQuery.isFetching} onClick={() => setPage(value => value + 1)}>다음 <ChevronRight className="h-4 w-4" /></Button>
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
                </div>
                <DialogDescription>{selectedRow.summary.owner.name} · {formatDateTime(getExperimentDate(selectedRow))}</DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['합금', selectedRow.detail?.alloySystem ?? '-'],
                  ['조성', formatComposition(selectedRow.detail)],
                  ['실험 종류', selectedRow.detail?.simulationType ?? '-'],
                  ['Job 상태', selectedRow.latestJob?.status ?? selectedRow.summary.status],
                ].map(([label, value]) => <div key={label} className="rounded-lg border bg-slate-50 p-3"><p className="text-[11px] font-medium text-slate-500">{label}</p><p className="mt-1 break-words text-sm font-medium text-slate-900">{value}</p></div>)}
              </div>
              <div className="grid gap-3 lg:grid-cols-3">
                <div className="rounded-lg border p-3"><p className="text-xs font-semibold text-slate-700">테스트 목적</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{selectedRow.annotation.purpose || 'Feedback Sheet에서 작성하세요.'}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs font-semibold text-slate-700">버그 리포트</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{selectedRow.annotation.bugReport || '작성된 내용이 없습니다.'}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs font-semibold text-slate-700">실패 예상 원인</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{selectedRow.annotation.failureReason || '작성된 내용이 없습니다.'}</p></div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-700">자동 생성 파라미터</p>
                <pre className="max-h-72 overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-5 text-slate-100">{JSON.stringify(selectedRow.detail?.parameters ?? {}, null, 2)}</pre>
              </div>
              <div className="grid gap-2 rounded-lg border bg-slate-50 p-3 font-mono text-[11px] text-slate-500 sm:grid-cols-2">
                <span>Simulation: {selectedRow.summary.simulationId}</span>
                <span>Job: {selectedRow.latestJob?.jobId ?? '-'}</span>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => router.push(`/cmsl20043?tab=simulations&simulationId=${encodeURIComponent(selectedRow.summary.simulationId)}`)}>운영 상세 <ExternalLink className="h-4 w-4" /></Button>
                <Button disabled={!selectedRow.latestJob} onClick={() => router.push(`/simulation2/feedback-sheet${selectedRow.latestJob ? `?jobId=${encodeURIComponent(selectedRow.latestJob.jobId)}` : ''}`)}><FileSpreadsheet className="h-4 w-4" /> 실험 기록 작성</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
