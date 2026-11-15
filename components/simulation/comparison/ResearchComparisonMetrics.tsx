import type { ResearchMetricComparison } from '@/lib/api/researchMetrics';
import { ResearchMetricsDetails } from '../evidence/ResearchMetricsDetails';
import { metricNumber, researchMetricReasons } from '../evidence/researchMetricPresentation';

/** Deltas are accepted only as a separate server result; the view never subtracts unmatched snapshots. */
export function ResearchComparisonMetrics({ metrics }: { metrics: ResearchMetricComparison | null }) {
  if (!metrics) return <p className="rounded border p-3 text-xs text-muted-foreground">이 기록에는 연구 지표가 연결되어 있지 않습니다. 아래 원본 통계와 확인 범위를 참고해 주세요.</p>;
  const metricLabel = metrics.before.basis === 'dominant_phase_label_occupancy' ? '우세 상 점유율' : '격자 평균';
  return <section className="space-y-3" aria-label="연구 지표 비교">
    <h3 className="font-semibold">상별 연구 지표</h3>
    <div className="grid min-w-0 gap-3 md:grid-cols-2"><ResearchMetricsDetails label="A" metrics={metrics.before} /><ResearchMetricsDetails label="B" metrics={metrics.after} /></div>
    {metrics.comparison.status === 'available' ? <section aria-label={`상별 ${metricLabel} 차이`} className="rounded-lg border p-3 text-xs">
      <h4 className="font-semibold">{metrics.comparison.mode === 'temporal_pair' ? `선택한 두 시점의 ${metricLabel} 변화` : `동일 물리 시간의 ${metricLabel} 차이`} · B − A</h4>
      {metrics.comparison.elapsed_seconds !== null && <p className="mt-1">두 출력 사이 경과 시간: {metricNumber(metrics.comparison.elapsed_seconds)} s</p>}
      <p className="mt-1">서버에서 분모·상 대응·출처·격자·단위의 일치를 확인한 값입니다.</p>
      <ul className="mt-2 space-y-2">{metrics.comparison.delta.map(phase => <li key={phase.phase_name} className="break-words">{phase.phase_name}: A {metricNumber(phase.before)} · B {metricNumber(phase.after)} · 차이 {metricNumber(phase.change)}</li>)}</ul>
    </section> : <div role="status" className="rounded bg-muted p-3 text-xs"><p>각 출력의 연구 지표를 나란히 표시합니다. 차이 계산에는 {metrics.comparison.mode === 'temporal_pair' ? '같은 실행의 시간 순서와' : '동일 물리 시간과'} 계산 기준의 확인이 필요합니다.</p>{metrics.comparison.reasons.map(reason => <p className="mt-1" key={reason}>{researchMetricReasons[reason] ?? reason}</p>)}</div>}
    <p className="text-xs text-muted-foreground">선택한 두 출력의 비교이며 전체 시간 이력을 뜻하지 않습니다. 자동 보간이나 공정 원인의 추론을 수행하지 않습니다.</p>
  </section>;
}
