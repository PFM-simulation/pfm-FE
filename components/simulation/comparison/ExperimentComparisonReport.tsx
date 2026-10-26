'use client';

import { claimLabels, restrictionLabels } from '@/components/simulation/evidence/analysisEvidencePresentation';
import type { ComparisonEvidence, ResultComparison } from '@/lib/api/resultComparison';
import { parseResearchMetricComparison, researchMetricsForTarget } from '@/lib/api/researchMetrics';
import { ResearchComparisonMetrics } from './ResearchComparisonMetrics';
import { FieldDistributionDetails } from './FieldDistributionDetails';

const CHECK_LABELS: Record<string, string> = {
  field_name: '필드 이름', association: '점·셀 연결', component: '배열 성분', semantic: '필드 분류',
  value_unit: '값의 단위', coordinate_unit: '좌표 단위', region: '영역', geometry: '격자와 좌표',
  valid_sample_support: '유효 표본의 위치·범위', physical_time: '물리 시간', numeric_semantic: '수치 차이의 의미',
};
const number = (value: number | null) => value === null ? '해당 없음' : value.toLocaleString('ko-KR', { maximumSignificantDigits: 9 });

function EvidenceCard({ label, evidence }: { label: string; evidence: ComparisonEvidence }) {
  const { target, statistics, coverage } = evidence;
  return <section className="min-w-0 rounded-lg border p-3" aria-label={`시뮬레이션 ${label} 원본 통계`}>
    <h4 className="font-semibold">시뮬레이션 {label} · {target.field_name} · 출력 {target.output_timestep}</h4>
    <p className="my-2 text-sm">시간: {target.physical_time_seconds === null ? '초 단위 시간 미확인' : `${number(target.physical_time_seconds)} s`}<br />값 단위: {target.unit ?? '미확인'} · 좌표 단위: {target.coordinate_unit ?? '미확인'}</p>
    <dl className="grid grid-cols-2 gap-1 text-sm">
      <dt>최솟값</dt><dd className="text-right tabular-nums">{number(statistics.minimum)}</dd>
      <dt>최댓값</dt><dd className="text-right tabular-nums">{number(statistics.maximum)}</dd>
      <dt>표본 산술평균</dt><dd className="text-right tabular-nums">{number(statistics.mean)}</dd>
      <dt>공간 가중평균</dt><dd className="text-right tabular-nums">{number(statistics.spatial_mean)}</dd>
      <dt>유효 표본</dt><dd className="text-right tabular-nums">{coverage.valid_count.toLocaleString()} / {coverage.selected_count.toLocaleString()}</dd>
    </dl>
    <p className="mt-2 text-xs text-muted-foreground">{target.association === 'point' ? '점 표본 평균은 부피·면적 평균과 구분됩니다.' : '공간 가중평균은 선택한 셀의 길이·면적·부피를 반영합니다.'}</p>
    <p className="mt-1 break-words text-xs">영역: {evidence.region.bounds.map(number).join(', ')}</p>
    {(coverage.nonfinite_count > 0 || coverage.hidden_count > 0) && <p className="mt-2 text-xs">비유한 값 {coverage.nonfinite_count}개와 숨긴 표본 {coverage.hidden_count}개를 제외한 유효 부분의 통계입니다.</p>}
    <FieldDistributionDetails evidence={evidence} />
    <details className="mt-3 text-xs"><summary className="cursor-pointer">E1 · 원본 수치와 식별 정보</summary><dl className="mt-2 space-y-1 break-all"><dt>원본 수치 (표시 자릿수 축약 전)</dt><dd>최소 {String(statistics.minimum)} · 최대 {String(statistics.maximum)} · 표본 평균 {statistics.mean === null ? '미계산' : String(statistics.mean)}</dd><dt>분석 범위</dt><dd>{evidence.region.scope} · {evidence.region.method}</dd><dt>Result</dt><dd>{target.result_id}</dd><dt>Job</dt><dd>{target.job_id}</dd><dt>내용 버전</dt><dd>{target.content_version}</dd><dt>계산 원본 SHA-256</dt><dd>{evidence.source_bytes_sha256}</dd></dl></details>
    <details className="mt-3 text-xs"><summary className="cursor-pointer">E2 · 계산·해석 근거</summary><div className="mt-3 space-y-3 leading-5"><p>표본 평균: 선택 영역의 유효 표본 값 합 ÷ 유효 표본 수. 원본에 저장된 값 기준이며, 미확인 단위를 환산하지 않습니다.</p><p>비교 보고서에 저장된 계산 기록입니다. 현재 원본 확인은 비교 화면의 저장 상태 다시 확인을 사용해 주세요.</p>{evidence.scientific_context && <><p>가이드 {evidence.scientific_context.guide_version}</p><ul>{evidence.scientific_context.admitted_claims.map(id=><li key={id}>{claimLabels[id] ?? id}</li>)}</ul><h5 className="font-medium">추가 확인 조건</h5><ul>{evidence.scientific_context.restricted_claims.map(item=><li key={item.id} className="mb-2">{claimLabels[item.id] ?? item.id}: {restrictionLabels[item.reason] ?? item.reason}</li>)}</ul></>}<p>근거 포인터는 계산 보고서의 원본 항목을 가리킵니다.</p><pre className="overflow-auto whitespace-pre-wrap break-all">{JSON.stringify({ claimEvidence: evidence.scientific_context?.claim_evidence ?? {}, limitations: evidence.limitations }, null, 2)}</pre></div></details>
  </section>;
}

/** Presents measured values and alignment reasons without causal or phase-fraction inference. */
export function ExperimentComparisonReport({ result }: { result: ResultComparison }) {
  const { report } = result;
  const parsedMetrics = parseResearchMetricComparison(result.researchMetrics);
  const researchMetrics = parsedMetrics && researchMetricsForTarget(parsedMetrics.before, report.before.target)
    && researchMetricsForTarget(parsedMetrics.after, report.after.target) ? parsedMetrics : null;
  const unresolved = report.comparison.checks.filter(check => check.status !== 'matched');
  return <div className="space-y-4" data-testid="experiment-comparison-report">
    <div role="status" className="rounded-lg bg-muted p-3 text-sm">
      <strong>{report.comparison.mode === 'aligned_scalar_delta' ? '같은 기준의 원본 값 비교가 완료됐습니다.' : '선택한 두 원본의 통계를 나란히 확인할 수 있습니다.'}</strong>
      <p className="mt-1">{unresolved.length ? '수치 차이를 계산하려면 아래 비교 기준을 확인해야 합니다.' : '차이는 동일 위치에서 B − A로 계산했습니다.'}</p>
      <p className="mt-1">입력의 차이만으로 결과 변화의 원인을 확정하지 않습니다. 출력 번호가 같아도 같은 물리 시간을 뜻하지 않습니다.</p>
    </div>
    <ResearchComparisonMetrics metrics={researchMetrics} />
    <div className="grid min-w-0 gap-3 md:grid-cols-2"><EvidenceCard label="A" evidence={report.before} /><EvidenceCard label="B" evidence={report.after} /></div>
    {report.delta && <section className="rounded-lg border p-3" aria-label="동일 위치 수치 차이"><h4 className="font-semibold">동일 위치 차이 · B − A ({report.before.target.unit})</h4><p className="mt-2 text-sm">최소 {number(report.delta.minimum)} · 최대 {number(report.delta.maximum)} · 표본 산술평균 {number(report.delta.mean)}</p></section>}
    <section><h4 className="mb-2 font-semibold">비교 기준</h4><ul className="grid gap-1 text-sm sm:grid-cols-2">{report.comparison.checks.map(check => <li key={check.id}>{CHECK_LABELS[check.id] ?? check.id}: <span className={check.status === 'matched' ? 'text-muted-foreground' : 'font-medium'}>{check.status === 'matched' ? '일치' : check.status === 'unknown' ? '미확인' : '서로 다름'}</span></li>)}</ul></section>
    <section><h4 className="mb-2 font-semibold">실행 당시 입력 차이 ({result.inputDifferences.length})</h4>
      <p className="mb-2 text-xs text-muted-foreground">저장된 실행 입력의 문자열을 비교합니다. 입력 표기와 누락 여부를 보존하며 현재 편집값은 사용하지 않습니다.</p>
      {[result.before, result.after].map((execution, index) => <p className="mb-1 break-words text-xs" key={execution.jobId}>{index === 0 ? 'A' : 'B'}: {execution.title} · {execution.submittedAt.slice(0, 19).replace('T', ' ')} · {execution.inputSnapshot.source === 'final_parameter_snapshot' ? '최종 제출 입력' : execution.inputSnapshot.source === 'parameter_snapshot' ? '제출 시 저장 입력' : '저장 입력 미확인'}{execution.inputSnapshot.ambiguousInputNames.length > 0 && ` · 중복/형식 확인 필요: ${execution.inputSnapshot.ambiguousInputNames.join(', ')}`}</p>)}
      {result.inputDifferences.length ? <div className="mt-2 overflow-x-auto"><table className="w-full table-fixed text-left text-sm"><thead><tr className="border-b"><th className="w-1/3 p-2">항목</th><th className="p-2">A</th><th className="p-2">B</th></tr></thead><tbody>{result.inputDifferences.map(item => <tr className="border-b align-top" key={`${item.group}-${item.name}`}><th className="break-words p-2 font-medium">{item.name}</th><td className="whitespace-pre-wrap break-all p-2">{item.beforePresent ? item.before ?? '값 미지정' : '저장 항목 없음'}</td><td className="whitespace-pre-wrap break-all p-2">{item.afterPresent ? item.after ?? '값 미지정' : '저장 항목 없음'}</td></tr>)}</tbody></table></div> : <p className="mt-2 text-sm">비교 가능한 저장 항목에서 차이가 확인되지 않았습니다. 전체 입력이나 물리 조건이 같다는 의미는 아닙니다.</p>}
    </section>
    <p className="text-xs text-muted-foreground">원본 필드의 관측값입니다. 필드 분류의 일치는 물리적 의미의 검증을 뜻하지 않습니다. 필드 이름이나 색상만으로 상분율·결정립 크기·응고 원인을 해석하거나 미확인 단위를 wt%로 바꾸지 않습니다. 비교는 파라미터 적용이나 시뮬레이션 실행을 수행하지 않습니다.</p>
  </div>;
}
