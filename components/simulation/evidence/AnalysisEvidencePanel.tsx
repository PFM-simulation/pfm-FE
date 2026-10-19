'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { BookOpen, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useAnalysisEvidenceContext } from './AnalysisEvidenceContext';
import { AnalysisEvidenceDetails } from './AnalysisEvidenceDetails';
import { evidenceNumber } from './analysisEvidencePresentation';
import type { EvidenceTab } from './useAnalysisEvidence';

/** Read-only source review. Opening this panel never calls the LLM or applies simulation inputs. */
export function AnalysisEvidencePanel({ mobile = false }: { mobile?: boolean }) {
  const evidence = useAnalysisEvidenceContext();
  const focus = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!mobile) focus.current?.focus(); }, [mobile]);
  if (!evidence?.isOpen) return null;
  const { data, loading, error, tab, sourceIndex } = evidence;
  const source = data?.sources[sourceIndex];
  const historical = data?.status === 'stale';
  const navigable = data?.status === 'current' && source && (source.component === 0 || source.component === 'scalar');
  return <section aria-label="분석 근거" className="flex h-full min-h-0 min-w-0 flex-col bg-background" onKeyDown={event => { if (event.key === 'Escape') evidence.close(); }} data-testid="analysis-evidence-panel">
    <header className="flex shrink-0 items-start gap-2 border-b p-4"><BookOpen className="mt-1 h-5 w-5 text-primary" aria-hidden="true" /><div className="min-w-0 flex-1"><h2 className="font-semibold">분석 근거</h2><p className="mt-1 text-xs text-muted-foreground">답변에 사용한 원본과 계산 기록</p></div><Button ref={focus} variant="ghost" size="icon" aria-label="분석 근거 닫기" onClick={evidence.close}><X className="h-4 w-4" /></Button></header>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 [overflow-wrap:anywhere]">
      {loading && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />원본 연결 확인 중…</p>}
      {error && <div role="alert" className="rounded border p-3 text-sm">{error}<Button variant="outline" size="sm" className="mt-2 block" onClick={evidence.refresh}>다시 확인</Button></div>}
      {data && <><p role="status" className={`rounded-md p-3 text-xs leading-5 ${data.status === 'current' ? 'bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100' : 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100'}`}><strong className="mb-1 block">{({ current: '원본 연결 확인', stale: '작성 당시 기록', unavailable: '연결 확인 필요', legacy: '이전 답변' })[data.status]}</strong>{data.message}</p>
        {data.recordedAt && <p className="text-xs text-muted-foreground">답변 기록 · {new Date(data.recordedAt).toLocaleString()}</p>}
        {data.sources.length > 1 && <label className="block text-xs">비교 원본<select className="mt-2 w-full rounded border bg-background p-2" value={sourceIndex} onChange={event => evidence.setSourceIndex(Number(event.target.value))}>{data.sources.map((item, index) => <option key={index} value={index}>{index === 0 ? '기준' : '비교'} · {item.fieldName} · 출력 {item.outputTimestep}</option>)}</select></label>}
        {source && <>
          <div className="rounded-lg border border-blue-200 p-3 dark:border-blue-900"><span className="text-xs font-medium text-primary">E1 · 원본 수치</span><p className="mt-1 text-sm font-semibold">{source.fieldName} · 출력 {source.outputTimestep}</p><p className="mt-1 text-xs text-muted-foreground">표본 평균 {evidenceNumber(source.statistics.mean)} · {source.fieldUnit ?? '단위 미확인'}</p></div>
          <Tabs value={tab} onValueChange={value => evidence.setTab(value as EvidenceTab)}><TabsList className="grid h-auto w-full grid-cols-3"><TabsTrigger className="px-1 text-xs" value="source">원본 · 수치</TabsTrigger><TabsTrigger className="px-1 text-xs" value="method">계산 · 해석</TabsTrigger><TabsTrigger className="px-1 text-xs" value="reference">참고자료</TabsTrigger></TabsList><TabsContent value={tab}><AnalysisEvidenceDetails source={source} tab={tab} historical={historical} /></TabsContent></Tabs>
          <details className="rounded-lg border p-3 text-xs"><summary className="cursor-pointer font-medium">{historical ? '작성 당시 원본 파일 목록' : '원본 파일 목록'} · {source.files.length}개</summary><ul className="mt-3 max-h-48 space-y-2 overflow-y-auto">{source.files.map(file => <li key={`${file.offset_bytes}:${file.filename}`} className="break-all"><span>{file.filename}</span><span className="block text-muted-foreground">{file.file_role} · {file.size_bytes.toLocaleString()} bytes</span></li>)}</ul></details>
        </>}
      </>}
    </div>
    {source && <footer className="shrink-0 space-y-2 border-t p-4"><Button className="w-full" disabled={!navigable || evidence.opening} onClick={() => void evidence.openFrame()}>{evidence.opening ? '원본 확인 중…' : '이 출력 보기'}</Button><p className="text-[11px] leading-5 text-muted-foreground">{historical ? '현재 출력으로 다시 분석하면 새 근거와 연결됩니다.' : !navigable ? '이 성분의 전용 화면은 추가 지원이 필요합니다. 위 원본 수치는 확인할 수 있습니다.' : source.scope === 'roi' ? '해당 출력의 전체 화면을 엽니다. 분석한 영역의 좌표 범위는 원본 정보에서 확인할 수 있습니다.' : '해당 원본의 전체 화면을 엽니다. 입력 파라미터는 유지됩니다.'}</p></footer>}
  </section>;
}

/** Keep the editor mounted so closing the review restores unsaved local edits. */
export function AnalysisEvidenceDesktopHost({ children, mobile }: { children: ReactNode; mobile: boolean }) {
  const evidence = useAnalysisEvidenceContext();
  const shown = !!evidence?.isOpen && !mobile;
  return <div className="h-full min-h-0 min-w-0"><div className="h-full min-h-0" hidden={shown}>{children}</div>{shown && <AnalysisEvidencePanel />}</div>;
}

export function AnalysisEvidenceMobileHost({ mobile }: { mobile: boolean }) {
  const evidence = useAnalysisEvidenceContext();
  return <Sheet open={mobile && !!evidence?.isOpen} onOpenChange={open => { if (!open) evidence?.close(); }}><SheetContent side="bottom" className="h-[88dvh] min-h-0 rounded-t-2xl p-0 [&>.ui-sheet-close]:!hidden" onCloseAutoFocus={event => { event.preventDefault(); evidence?.restoreFocus(); }}><SheetTitle className="sr-only">분석 근거</SheetTitle><SheetDescription className="sr-only">답변 작성 당시의 원본 수치와 계산 조건을 확인합니다.</SheetDescription><AnalysisEvidencePanel mobile /></SheetContent></Sheet>;
}
