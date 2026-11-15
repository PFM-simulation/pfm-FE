import type { ResearchMetrics } from '@/lib/api/researchMetrics';
import { compactMetricNumber, metricNumber, researchMetricLimitations, researchMetricReasons } from './researchMetricPresentation';

/** Shared PC/mobile presentation for server-verified lattice measurements and their immutable sources. */
export function ResearchMetricsDetails({ metrics, label }: { metrics: ResearchMetrics; label: string }) {
  const available = metrics.status === 'available';
  const occupancy = metrics.basis === 'dominant_phase_label_occupancy';
  const metricLabel = occupancy ? '우세 상 격자 점유율' : '솔버 격자 상분율';
  return <section aria-label={`${label} 연구 지표`} className="min-w-0 space-y-3 rounded-lg border p-3 text-sm">
    <h4 className="font-semibold">{label} · {metricLabel}</h4>
    <p className="text-xs">출력 {metrics.target.output_timestep} · 물리 시간 {metrics.target.physical_time_seconds === null ? '미확인' : `${metricNumber(metrics.target.physical_time_seconds)} s`} · 단위 1 (무차원)</p>
    {!available && <div role="status" className="space-y-1 rounded bg-muted p-3 text-xs">
      <strong className="block">지표 확인 필요</strong>
      {metrics.reasons.map(reason => <p key={reason}>{researchMetricReasons[reason] ?? reason}</p>)}
    </div>}
    {available && metrics.denominator && metrics.closure && <>
      <p className="text-xs">방법: {occupancy ? 'iPH1에서 해당 상이 우세한 격자 위치 수 ÷ 전체 격자 위치 수' : '각 상의 격자 값 합 ÷ 전체 격자 위치 수'}<br />분모: {metrics.denominator.count.toLocaleString('ko-KR')}개 · 격자 {metrics.denominator.shape.join(' × ')} · 전체 영역</p>
      <div className="overflow-x-auto"><table className="w-full table-fixed text-left text-xs">
        <thead><tr className="border-b"><th className="w-2/5 py-2">상</th><th className="py-2">{occupancy ? '점유율' : '격자 평균'}</th><th className="py-2">관측</th></tr></thead>
        <tbody>{metrics.phase_fractions.map(phase => <tr key={phase.phase_index} className="border-b align-top">
          <th className="break-all py-2 pr-2 font-medium">{phase.phase_name}<span className="mt-1 block font-normal text-muted-foreground">{phase.field_name}</span></th>
          <td className="break-all py-2 pr-2 tabular-nums">{compactMetricNumber(phase.value)}</td>
          <td className="break-words py-2">{phase.observed ? '관측됨' : '임계값 초과 없음'}</td>
        </tr>)}</tbody>
      </table></div>
      <details className="text-xs"><summary className="cursor-pointer">축약 전 연구 지표 수치</summary><p className="mt-2">표의 {occupancy ? '점유율' : '격자 평균'}은 유효숫자 6자리로 표시합니다. 아래 값은 서버 응답의 원래 수치입니다.</p><pre className="mt-2 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify({ basis: metrics.basis, target: metrics.target, phase_fractions: metrics.phase_fractions, observation_threshold: metrics.observation_threshold, closure: metrics.closure }, null, 2)}</pre></details>
      <p className="text-xs">{occupancy ? '관측 기준: 해당 상의 우세 식별번호가 있는 격자 위치의 존재 여부입니다. 위상장 크기를 평균한 값과 구분합니다.' : `관측 기준: 최대 격자 값 > ${metricNumber(metrics.observation_threshold)}. 평균값으로 관측 여부를 판단하지 않습니다.`}</p>
      <details className="text-xs"><summary className="cursor-pointer">{occupancy ? '상별 지시값·우세 격자 위치 수' : '상별 최대값·임계값 초과 위치 수'}</summary>
        <ul className="mt-2 space-y-1">{metrics.phase_fractions.map(phase => <li key={phase.phase_index} className="break-words">{phase.phase_name}: 최대 {metricNumber(phase.maximum)} · {phase.above_threshold_count.toLocaleString('ko-KR')}개</li>)}</ul>
      </details>
      <div className="rounded bg-muted/50 p-3 text-xs"><strong>{occupancy ? '점유 지시값 합 검증' : '분율 합 검증'}</strong><p className="mt-1 break-words">위치별 합: 최소 {metricNumber(metrics.closure.minimum)} · 최대 {metricNumber(metrics.closure.maximum)}<br />최대 절대 오차 {metricNumber(metrics.closure.max_abs_error)} · 허용 오차 {metricNumber(metrics.closure.tolerance)}</p></div>
    </>}
    {available && <ul className="space-y-1 text-xs text-muted-foreground">{metrics.limitations.map(reason => <li key={reason}>{researchMetricLimitations[reason] ?? reason}</li>)}</ul>}
    {available && metrics.source && <details className="border-t pt-2 text-xs"><summary className="cursor-pointer">연구 지표 출처·계산 원본</summary>
      <dl className="mt-2 space-y-1 break-all"><dt>Result / Job</dt><dd>{metrics.target.result_id} / {metrics.target.job_id}</dd><dt>격자 식별 SHA-256</dt><dd>{metrics.geometry_fingerprint}</dd><dt>검토된 출력 정의</dt><dd>{metrics.source.profile_id}</dd><dt>실행 자료 버전</dt><dd>{metrics.source.runtime_release_id}</dd><dt>솔버 소스 버전</dt><dd>{metrics.source.source_revision}</dd><dt>실제 입력 SHA-256</dt><dd>{metrics.source.input_sha256}</dd><dt>TDB SHA-256</dt><dd>{metrics.source.tdb_sha256}</dd></dl>
      {metrics.source.quantitative_review_sha256 && <dl className="mt-2 space-y-1 break-all"><dt>정량 정의 검토 SHA-256</dt><dd>{metrics.source.quantitative_review_sha256}</dd><dt>상 등록표 SHA-256</dt><dd>{metrics.source.registry_sha256 ?? '등록표 미사용 · 우세 상 식별번호 기준'}</dd><dt>시간 기준</dt><dd>PVD 절대 시뮬레이션 시간</dd></dl>}
      <h5 className="mt-3 font-medium">변수 정의 근거</h5><ul className="space-y-2 break-all">{Object.entries(metrics.source.source_hashes).map(([name, hash]) => <li key={name}>{name}<br />{hash}</li>)}</ul>
      <h5 className="mt-3 font-medium">상별 원본 식별</h5><ul className="space-y-2 break-all">{metrics.data_sources.map(source => <li key={source.field_name}>{source.field_name} · 점 배열<br />내용 버전 {source.content_version}<br />원본 SHA-256 {source.source_bytes_sha256}</li>)}</ul>
    </details>}
  </section>;
}
