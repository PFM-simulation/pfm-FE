'use client';

import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { listSimulations } from '@/lib/api/simulations';
import type { ResultComparison, ResultComparisonRequest } from '@/lib/api/resultComparison';
import type { ComparisonWorkspace } from '@/lib/api/workbenchState';
import { useComparisonCatalog } from './useComparisonCatalog';
import { useComparisonSelection, type ComparisonSeed } from './useComparisonSelection';
import { useExperimentComparison } from './useExperimentComparison';
import { ComparisonSelectionCard } from './ComparisonSelectionCard';
import { ExperimentComparisonReport } from './ExperimentComparisonReport';


export function ComparisonPanel({ seed, saved, calculate }: { seed?: ComparisonSeed; saved?: ComparisonWorkspace; calculate?: (request: ResultComparisonRequest, signal: AbortSignal) => Promise<ResultComparison> }) {
  const loadSimulations = useCallback(async (offset: number, signal: AbortSignal) => {
    const page = await listSimulations({ page: offset / 50 + 1, size: 50 }, { signal });
    return { ...page, offset, limit: 50, nextOffset: offset + page.items.length < page.total ? offset + 50 : null };
  }, []);
  const catalog = useComparisonCatalog(loadSimulations);
  // A stale saved report may be explicitly recalculated against today's source; current pins stay intact.
  const refreshPins = saved?.status === 'stale' ? { expectedContentVersion: undefined, expectedPhysicalTime: undefined } : {};
  const before = useComparisonSelection(saved?.selection && saved.beforeSimulationId ? { ...saved.selection.before, ...refreshPins, simulationId: saved.beforeSimulationId } : seed);
  const after = useComparisonSelection(saved?.selection && saved.afterSimulationId ? { ...saved.selection.after, ...refreshPins, simulationId: saved.afterSimulationId } : undefined);
  const [timePolicy, setTimePolicy] = useState<ResultComparisonRequest['timePolicy']>(saved?.selection?.timePolicy ?? 'selected_frames');
  const sameJob = before.frame && after.frame && (before.frame.resultId === after.frame.resultId || before.jobId && before.jobId === after.jobId);
  const region = saved?.selection?.region ?? { scope: 'whole_domain' as const };
  const request: ResultComparisonRequest | null = before.frame && after.frame && !sameJob ? { before: before.frame, after: after.frame, timePolicy, region } : null;
  const comparison = useExperimentComparison(request, saved?.status === 'current' ? saved.result : null, calculate);
  return <div className="min-w-0 space-y-4">
    {catalog.loading && <p role="status" className="text-sm">시뮬레이션 목록 확인 중…</p>}
    {catalog.error && <p role="alert" className="text-sm text-destructive">{catalog.error} <button className="underline" onClick={() => void catalog.load()}>목록 다시 확인</button></p>}
    <div className="grid min-w-0 gap-3 md:grid-cols-2"><ComparisonSelectionCard label="A" model={before} simulations={catalog.items} /><ComparisonSelectionCard label="B" model={after} simulations={catalog.items} /></div>
    {catalog.next !== null && <Button variant="outline" size="sm" onClick={() => void catalog.loadMore()} disabled={catalog.loading}>시뮬레이션 목록 더 보기</Button>}
    <label className="block text-sm">시간 비교 방식<select aria-label="시간 비교 방식" className="mt-1 h-10 w-full rounded-md border bg-background px-2" value={timePolicy} onChange={event => setTimePolicy(event.target.value as typeof timePolicy)}><option value="selected_frames">선택한 출력끼리 관측값 확인</option><option value="same_physical_time">동일 물리 시간인지 검증</option></select></label>
    <p className="text-xs text-muted-foreground">{region.scope === 'roi' ? `저장한 좌표 영역 [${region.bounds.join(', ')}]을 분석합니다.` : '각 원본의 전체 영역을 분석합니다.'} 동일 시간 방식도 자동 보간하거나 가까운 시점으로 바꾸지 않으며, 시간·단위·격자가 일치할 때 수치 차이를 제공합니다.</p>
    {sameJob && <p role="status" className="text-sm">시뮬레이션 간 비교에는 서로 다른 실행을 선택해 주세요.</p>}
    <div className="flex flex-wrap gap-2"><Button onClick={() => void comparison.run()} disabled={!request || comparison.loading}>원본 비교</Button>{comparison.loading && <Button variant="outline" onClick={comparison.cancel}>대기 중단</Button>}</div>
    {comparison.loading && <p role="status" className="text-sm">두 실행의 입력과 원본 출력을 확인하고 있습니다. 대기를 중단해도 서버 계산·저장이 마무리될 수 있으므로, 저장 상태 다시 확인으로 결과를 확인해 주세요.</p>}
    {comparison.error && <p role="alert" className="break-words rounded border p-3 text-sm text-destructive">{comparison.error}</p>}
    {comparison.result && <ExperimentComparisonReport result={comparison.result} />}
  </div>;
}
