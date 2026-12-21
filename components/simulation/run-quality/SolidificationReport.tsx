import type { RunQualityReport } from '@/lib/api/runQuality';
import { number, percent, observationLabels } from './presentation';

export function SolidificationReport({report}: {report: RunQualityReport['solidification']}) {
  const {liquid, criteria} = report;
  return <section className="min-w-0 space-y-3 rounded border p-3" aria-label="응고 결과 확인">
    <h3 className="font-semibold">응고 결과 확인</h3><p className="text-xs text-muted-foreground">A2·A5는 A1 계산 품질 라벨에 포함하지 않습니다.</p>
    <h4 className="text-sm font-medium">A2 상 생성</h4>
    {!report.phases.length && <p className="text-sm">상분율 측정값 없음</p>}
    <div className="space-y-2">{report.phases.map(phase => <div key={phase.phase} className="rounded bg-muted/40 p-3 text-xs">
      <p className="mb-2 break-words font-medium">{phase.phase}{phase.expected ? ' · 기대 상' : ''} — {observationLabels[phase.status]}</p>
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div><dt>최초 검출 시간 / 온도</dt><dd>{number(phase.first_detection_time_seconds, ' s')} / {number(phase.first_detection_temperature_k, ' K')}</dd></div>
        <div><dt>최종 상분율 / 종료 시 존재</dt><dd>{percent(phase.final_fraction)} / {phase.present_at_end === null ? '확인 불가' : phase.present_at_end ? '존재' : '미검출'}</dd></div>
      </dl>
    </div>)}</div>
    <h4 className="text-sm font-medium">A5 잔류 액상</h4>
    <p className="text-sm">최종 {percent(liquid.final_fraction)} · {observationLabels[liquid.status]}</p>
    <p className="text-xs">종료 온도 {number(liquid.final_temperature_k, ' K')} · 목표 {number(criteria.target_temperature_k, ' K')}</p>
    <details className="text-xs"><summary className="cursor-pointer py-2">시간에 따른 액상 분율</summary>
      {liquid.history_sampled && <p>대표 시점 최대 500개를 표시합니다. 전체 기록은 요약 JSON에 포함됩니다.</p>}
      <div className="max-h-48 overflow-auto"><table className="w-full text-left"><thead><tr><th className="py-2">물리 시간 (s)</th><th>액상 분율</th></tr></thead><tbody>
        {liquid.history.map((sample, index) => <tr key={index}><td className="py-1">{number(sample.physical_time_seconds)}</td><td>{percent(sample.fraction)}</td></tr>)}
      </tbody></table>{!liquid.history.length && <p>기록 없음</p>}</div>
    </details>
    <p className="text-xs leading-5">적용 기준: 기대 상 {criteria.expected_phases.join(', ') || '미설정'}, 검출 최소 {percent(criteria.detection_fraction)}, {criteria.temperature_direction === 'cooling' ? '냉각' : '가열'} 목표 {number(criteria.target_temperature_k, ' K')}. 액상 {criteria.liquid_phase ?? '미설정'}, 완전 응고 목표 {criteria.complete_solidification ? '적용' : '미적용'}, 허용 잔류 {percent(criteria.allowed_liquid_fraction)}.</p>
    {report.reason && <p className="text-xs">{report.reason === 'no_observations' ? '기록된 온도·상분율 데이터가 없습니다.' : '온도·상분율 데이터를 읽지 못했습니다.'}</p>}
  </section>;
}
