'use client';

import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { useAnalysisEvidenceContext } from './AnalysisEvidenceContext';
import { matchesEvidenceFrame } from './analysisEvidencePresentation';

/** A completed render must independently match the captured source; navigation alone is not proof. */
export function EvidenceFrameNotice({ frame }: { frame: ResultRenderedFrame | null }) {
  const evidence = useAnalysisEvidenceContext();
  const source = evidence?.navigationTarget;
  if (!source) return null;
  const matches = !!frame && matchesEvidenceFrame(source, frame);
  return <div role="status" data-testid="evidence-frame-status" data-evidence-frame-notice="true" data-matches={matches} className="flex items-center gap-3 border-b bg-background px-3 py-2 text-xs"><p className="min-w-0 flex-1">{!frame ? '근거 원본 화면을 불러오는 중입니다.' : matches ? `근거와 일치하는 원본 · ${source.fieldName} · 출력 ${source.outputTimestep}${source.scope === 'roi' ? ' · 전체 화면 표시 (분석 영역은 근거에서 확인)' : ''}` : '현재 화면이 근거에 기록된 필드·출력·원본 버전 또는 배열과 다릅니다. 근거 패널에서 해당 출력을 다시 선택해 주세요.'}</p><button type="button" className="shrink-0 underline" onClick={evidence.clearNavigation}>안내 닫기</button></div>;
}
