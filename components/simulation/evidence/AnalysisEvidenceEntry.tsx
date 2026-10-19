'use client';

import { BookOpen, ChevronRight } from 'lucide-react';
import type { AnalysisEvidenceReceipt } from '@/lib/api/analysisEvidence';
import { useAnalysisEvidenceContext } from './AnalysisEvidenceContext';

/** References navigate to saved data, without trying to infer evidence from arbitrary answer text. */
export function AnalysisEvidenceReferences({ messageId }: { messageId: string }) {
  const evidence = useAnalysisEvidenceContext();
  if (!evidence) return null;
  return <div className="mb-2 flex flex-wrap gap-2 text-xs"><button type="button" className="rounded border border-blue-200 px-2 py-1 text-primary" onClick={() => evidence.open(messageId, 'source')}>E1 · 원본 수치</button><button type="button" className="rounded border border-blue-200 px-2 py-1 text-primary" onClick={() => evidence.open(messageId, 'method')}>E2 · 계산·해석 근거</button></div>;
}

/** An entry is available for recorded and explicitly identified legacy analysis answers. */
export function AnalysisEvidenceEntry({ messageId, receipt }: { messageId: string; receipt: AnalysisEvidenceReceipt }) {
  const evidence = useAnalysisEvidenceContext();
  if (!evidence) return null;
  return <button type="button" onClick={() => evidence.open(messageId)} className="mt-3 flex w-full min-w-0 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/60 p-3 text-left text-primary dark:border-blue-900 dark:bg-blue-950/40">
    <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1"><strong className="block text-sm">분석 근거 보기</strong><span className="block text-xs text-muted-foreground">{receipt.status === 'recorded' ? '원본 수치 · 계산 방법 · 해석 조건 · 참고자료' : '이전 답변의 근거 연결 상태 확인'}</span></span><ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
  </button>;
}
