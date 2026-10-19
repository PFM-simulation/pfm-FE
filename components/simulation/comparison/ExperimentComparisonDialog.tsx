'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';
import { GitCompareArrows } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { listSimulations } from '@/lib/api/simulations';
import type { ResultComparisonRequest } from '@/lib/api/resultComparison';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { useComparisonCatalog } from './useComparisonCatalog';
import { useComparisonSelection, type ComparisonSeed } from './useComparisonSelection';
import { useExperimentComparison } from './useExperimentComparison';
import { ComparisonSelectionCard } from './ComparisonSelectionCard';
import { ExperimentComparisonReport } from './ExperimentComparisonReport';

function ComparisonPanel({ seed }: { seed?: ComparisonSeed }) {
  const loadSimulations = useCallback(async (offset: number, signal: AbortSignal) => {
    const page = await listSimulations({ page: offset / 50 + 1, size: 50 }, { signal });
    return { ...page, offset, limit: 50, nextOffset: offset + page.items.length < page.total ? offset + 50 : null };
  }, []);
  const catalog = useComparisonCatalog(loadSimulations);
  const before = useComparisonSelection(seed);
  const after = useComparisonSelection();
  const [timePolicy, setTimePolicy] = useState<ResultComparisonRequest['timePolicy']>('selected_frames');
  const sameJob = before.frame && after.frame && (before.frame.resultId === after.frame.resultId || before.jobId && before.jobId === after.jobId);
  const request: ResultComparisonRequest | null = before.frame && after.frame && !sameJob ? { before: before.frame, after: after.frame, timePolicy, region: { scope: 'whole_domain' } } : null;
  const comparison = useExperimentComparison(request);
  return <div className="min-w-0 space-y-4">
    {catalog.loading && <p role="status" className="text-sm">실험 목록 확인 중…</p>}
    {catalog.error && <p role="alert" className="text-sm text-destructive">{catalog.error} <button className="underline" onClick={() => void catalog.load()}>목록 다시 확인</button></p>}
    <div className="grid min-w-0 gap-3 md:grid-cols-2"><ComparisonSelectionCard label="A" model={before} simulations={catalog.items} /><ComparisonSelectionCard label="B" model={after} simulations={catalog.items} /></div>
    {catalog.next !== null && <Button variant="outline" size="sm" onClick={() => void catalog.loadMore()} disabled={catalog.loading}>실험 목록 더 보기</Button>}
    <label className="block text-sm">시간 비교 방식<select aria-label="시간 비교 방식" className="mt-1 h-10 w-full rounded-md border bg-background px-2" value={timePolicy} onChange={event => setTimePolicy(event.target.value as typeof timePolicy)}><option value="selected_frames">선택한 출력끼리 관측값 확인</option><option value="same_physical_time">동일 물리 시간인지 검증</option></select></label>
    <p className="text-xs text-muted-foreground">각 원본의 전체 영역을 분석합니다. 동일 시간 방식도 자동 보간하거나 가까운 시점으로 바꾸지 않으며, 시간·단위·격자가 일치할 때 수치 차이를 제공합니다.</p>
    {sameJob && <p role="status" className="text-sm">실험 간 비교에는 서로 다른 실행을 선택해 주세요.</p>}
    <div className="flex flex-wrap gap-2"><Button onClick={() => void comparison.run()} disabled={!request || comparison.loading}>원본 비교</Button>{comparison.loading && <Button variant="outline" onClick={comparison.cancel}>비교 취소</Button>}</div>
    {comparison.loading && <p role="status" className="text-sm">두 실행의 입력과 원본 출력을 확인하고 있습니다. 파일 크기에 따라 시간이 걸릴 수 있습니다.</p>}
    {comparison.error && <p role="alert" className="break-words rounded border p-3 text-sm text-destructive">{comparison.error}</p>}
    {comparison.result && <ExperimentComparisonReport result={comparison.result} />}
  </div>;
}

/** PC/mobile dialog; close or authentication change disposes all private comparison state. */
export function ExperimentComparisonDialog({ seed }: { seed?: ComparisonSeed }) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [openedEpoch, setOpenedEpoch] = useState<number | null>(null);
  const open = openedEpoch === epoch;
  return <Dialog open={open} onOpenChange={value => setOpenedEpoch(value ? epoch : null)}>
    <Button variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => setOpenedEpoch(epoch)}><GitCompareArrows className="h-4 w-4" aria-hidden="true" />실험 비교</Button>
    <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto p-4 sm:p-6">
      <DialogHeader><DialogTitle>실험 간 비교</DialogTitle><DialogDescription>두 실행의 저장 입력과 원본 출력 통계를 같은 화면에서 확인합니다.</DialogDescription></DialogHeader>
      {open && <ComparisonPanel seed={seed} />}
    </DialogContent>
  </Dialog>;
}
