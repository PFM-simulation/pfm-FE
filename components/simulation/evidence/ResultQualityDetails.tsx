'use client';
import type { AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';
import { qualityForSource } from '@/lib/api/resultQuality';
import { evidenceCount, evidenceNumber } from './analysisEvidencePresentation';

/** Descriptive numerical observations; never a pass/fail badge or causal diagnosis. */
export function ResultQualityDetails({ source }: { source: AnalysisEvidenceSource }) {
  const q = qualityForSource(source);
  if (!q) return null;
  return <section className="space-y-3 rounded-lg border p-3" aria-label="수치 품질 관측">
    <h3 className="font-semibold">수치 품질 관측</h3>
    <p className="text-xs leading-5 text-muted-foreground">선택한 원본 출력의 관측값입니다. 계산의 물리적 타당성과 원인은 별도 검증이 필요합니다.</p>
    <dl className="grid grid-cols-1 gap-2 text-xs min-[380px]:grid-cols-2">
      <div><dt>유효 / 선택 표본</dt><dd>{evidenceCount(q.validCount)} / {evidenceCount(q.selectedCount)}</dd></div>
      <div><dt>유한하지 않은 값</dt><dd>{evidenceCount(q.nonfiniteCount)}개</dd></div>
      <div><dt>원본 격자 포함 범위</dt><dd>{q.completeSupport ? '전체 지원 영역 확인' : '누락·숨긴 영역 확인 필요'}</dd></div>
      <div><dt>0.1 &lt; 값 &lt; 0.9 표본 비율</dt><dd>{q.sampleFraction === null ? '계산 범위 밖' : `${evidenceNumber(q.sampleFraction * 100)}% (${evidenceCount(q.sampleCount!)}개)`}</dd></div>
      {q.spatialFraction !== null && <div><dt>{q.measureKind === 'volume' ? '체적' : q.measureKind === 'area' ? '면적' : '길이'} 가중 구간 비율</dt><dd>{evidenceNumber(q.spatialFraction * 100)}%</dd></div>}
    </dl>
    <p className="text-xs leading-5 text-muted-foreground">{q.semanticAuthority === 'declared_phase_fraction' ? '등록된 위상장 변수의 진단 구간입니다.' : '선택 배열의 수치 구간입니다. 화학적 상분율 또는 계면 영역으로 해석하지 않습니다.'} 이 구간의 점유율은 결함 판정 기준이 아닙니다.</p>
    {q.interfaceStatus === 'measured' ? <div className="space-y-2 text-xs"><h4 className="font-medium">축 방향 겉보기 계면 폭 · {q.coordinateUnit ?? '좌표 단위 미확인'}</h4>{q.axisIntercepts.map(a => <div key={a.axis} className="rounded bg-muted/50 p-2"><strong>{a.axis.toUpperCase()} 방향</strong><p>중앙값 {a.median === null ? '측정 교차 없음' : evidenceNumber(a.median)} · 완전 교차 {evidenceCount(a.completeCount)}개</p><p>경계에서 잘린 교차 {evidenceCount(a.boundaryCensoredCount)}개 · 같은 쪽으로 돌아온 변화 {evidenceCount(a.sameSideExcursionCount)}개</p></div>)}<p className="leading-5 text-muted-foreground">축을 따라 0.1–0.9를 지나는 폭입니다. 계면 법선 방향 폭, 입력 WIDTHINT, 주상정 간격과 구분합니다.</p></div> : <p className="text-xs text-muted-foreground">계면 폭: {q.interfaceStatus === 'not_applicable' ? '이 배열에 적용하지 않음' : '등록된 변수 의미와 전체 격자 등 측정 조건 확인 필요'}</p>}
    <p className="text-xs leading-5 text-muted-foreground">한 시점의 관측입니다. 초기 변화 후 회복 여부와 지속 시간은 여러 출력의 비교가 필요합니다.</p>
    <details className="text-xs"><summary className="cursor-pointer">측정 한계 원문</summary><ul className="mt-2 space-y-1 break-all">{q.limitations.map(s => <li key={s}>{s}</li>)}</ul></details>
  </section>;
}
