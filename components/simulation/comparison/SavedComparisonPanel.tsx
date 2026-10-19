'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { getAuthSessionEpoch } from '@/lib/authSessionEvents';
import { getComparisonWorkspace, saveComparisonWorkspace, type ComparisonWorkspace } from '@/lib/api/workbenchState';
import type { ResultComparisonRequest } from '@/lib/api/resultComparison';
import { ComparisonPanel } from './ComparisonPanel';
import type { ComparisonSeed } from './useComparisonSelection';

/** A fresh authenticated GET precedes restoration; source changes return selections without a report. */
export function SavedComparisonPanel({ seed }: { seed?: ComparisonSeed }) {
  const [workspace, setWorkspace] = useState<ComparisonWorkspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const revision = useRef<number | null>(null);
  useEffect(() => {
    const controller = new AbortController(); active.current = controller;
    const epoch = getAuthSessionEpoch();
    setWorkspace(null); setError(null); setSavedAt(null); revision.current = null;
    void getComparisonWorkspace(controller.signal).then(response => {
      if (controller.signal.aborted || epoch !== getAuthSessionEpoch()) return;
      revision.current = response.revision; setWorkspace(response); setSavedAt(response.updatedAt);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '저장한 비교를 다시 확인해 주세요.'); });
    return () => controller.abort();
  }, [generation]);
  const calculate = useCallback(async (request: ResultComparisonRequest, signal: AbortSignal) => {
    if (revision.current === null) throw new Error('저장 상태를 먼저 확인해 주세요.');
    const epoch = getAuthSessionEpoch();
    const response = await saveComparisonWorkspace(revision.current, request, signal);
    if (signal.aborted || epoch !== getAuthSessionEpoch()) throw new Error('비교 화면이 변경되었습니다.');
    if (response.status !== 'current' || !response.result) throw new Error(response.message ?? '비교 결과를 다시 확인해 주세요.');
    revision.current = response.revision;
    setSavedAt(response.updatedAt);
    return response.result;
  }, []);
  return <div className="min-w-0 space-y-3">
    <p className="text-xs text-muted-foreground">원본 비교를 마치면 선택 조건과 보고서를 계정에 저장합니다. 다시 열 때 원본과 접근 권한을 확인합니다.</p>
    {savedAt && <p className="text-xs text-muted-foreground">마지막 저장: {new Date(savedAt).toLocaleString('ko-KR')}</p>}
    <Button variant="outline" size="sm" onClick={() => { active.current?.abort(); setGeneration(value => value + 1); }}>저장 상태 다시 확인</Button>
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    {!workspace && !error && <p role="status">저장한 비교 확인 중…</p>}
    {workspace?.message && <p role="status" className="break-words text-sm">{workspace.message}</p>}
    {workspace && <ComparisonPanel key={generation} seed={seed} saved={workspace} calculate={calculate} />}
  </div>;
}
