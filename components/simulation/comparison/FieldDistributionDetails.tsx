import type { ComparisonEvidence } from '@/lib/api/resultComparison';
import { metricNumber } from '../evidence/researchMetricPresentation';

const binEdge = (value: number) => Number(value.toPrecision(6)).toString();

/** Raw sample-count bins and declared labels stay separate from named phase measurements. */
export function FieldDistributionDetails({ evidence }: { evidence: ComparisonEvidence }) {
  const histogram = evidence.histogram;
  const categories = evidence.categories ?? [];
  const hasHistogram = histogram?.weighting === 'sample_count' && histogram.edges.length === histogram.counts.length + 1;
  if (!hasHistogram && !categories.length) return null;

  return <details className="mt-3 text-xs"><summary className="cursor-pointer">원본 분포 · 표본 개수 기준</summary>
    <p className="my-2">각 원본의 구간 경계를 그대로 표시합니다. 표본 개수 분포는 체적·질량 분포와 구분합니다.</p>
    {hasHistogram && <div className="overflow-x-auto"><table className="w-full table-fixed text-left">
      <caption className="mb-2 text-left">히스토그램 · {histogram!.counts.length}개 구간</caption>
      <thead><tr className="border-b"><th className="w-2/3 py-1">원본 값 구간</th><th className="py-1">표본 수</th></tr></thead>
      <tbody>{histogram!.counts.map((count, index) => <tr key={index} className="border-b align-top"><td className="break-all py-1 pr-2">[{binEdge(histogram!.edges[index])}, {binEdge(histogram!.edges[index + 1])}{index === histogram!.counts.length - 1 && histogram!.rightmost_inclusive ? ']' : ')'}</td><td className="break-all py-1">{count.toLocaleString('ko-KR')}</td></tr>)}</tbody>
    </table><p className="mt-2">구간 경계는 유효숫자 6자리로 표시합니다. [는 경계 포함, )는 경계 제외이며 마지막 ]는 최댓값을 포함합니다.</p>
      <details className="mt-2"><summary className="cursor-pointer">원본 구간 경계·표본 수</summary><pre className="mt-2 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify({ edges: histogram!.edges, counts: histogram!.counts, rightmost_inclusive: histogram!.rightmost_inclusive }, null, 2)}</pre></details>
    </div>}
    {!!categories.length && <div className="mt-3 space-y-2"><h5 className="font-medium">식별번호별 원본 분포</h5>
      <p>식별번호를 상 이름이나 결정립으로 자동 해석하지 않습니다.</p>
      <ul className="space-y-1">{categories.map(category => <li key={category.id} className="break-words">ID {category.id}: {category.count.toLocaleString('ko-KR')}개 · 공간 점유율 {metricNumber(category.spatial_fraction)} · 공간 측도 {metricNumber(category.spatial_measure)}</li>)}</ul>
    </div>}
    {(evidence.coverage.valid_measure != null || evidence.coverage.selected_measure != null) && <p className="mt-3 break-words">공간 측도: 유효 {metricNumber(evidence.coverage.valid_measure ?? null)} / 선택 {metricNumber(evidence.coverage.selected_measure ?? null)} · {evidence.geometry?.measure_kind ?? '종류 미확인'} · 좌표 단위 {evidence.target.coordinate_unit ?? '미확인'}</p>}
  </details>;
}
