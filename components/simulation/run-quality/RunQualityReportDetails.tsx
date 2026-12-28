import type { InterfaceThicknessState } from '@/lib/api/interfaceThickness';
import { SolidificationReport } from './SolidificationReport';
import { qualityLabels, endingLabels, number, percent, unsupportedGridMessage } from './presentation';
const skipLabels: Record<string, string> = {no_interface: '계면 없음', missing_rP2_or_iPH1: '출력 누락', measurement_failed: '측정 실패', target_unavailable: '목표 두께 없음', no_valid_points: '유효 측정점 없음'};

/** 저장된 과학 보고서를 표시하며 조회·계산·설정 변경을 수행하지 않는다. */
export function RunQualityReportDetails({state}: {state: InterfaceThicknessState}) {
  const report = state.report;
  const a1 = report?.a1;
  const gridMessage = unsupportedGridMessage(state);
  const skipped = Object.entries(state.summary?.framesNotMeasured ?? {});
  return <div className="min-w-0 space-y-4">
    {gridMessage && <section className="space-y-3 rounded border p-3" aria-label="A1 계면 품질">
      <h3 className="text-base font-semibold">A1 계면 품질 <span className="ml-2">평가 불가</span></h3>
      <p role="alert" className="break-words text-sm leading-6">{gridMessage}</p>
      <p className="text-sm leading-6">같은 출력으로 다시 분석해도 평가할 수 없습니다. 2D x-z 출력이 있는 실행에서 평가해 주세요.</p>
      <p className="text-sm">시간·공간 이상 비율과 계면 두께 그래프는 산출할 수 없습니다.</p>
    </section>}
    {a1 && !gridMessage && <section className="space-y-3 rounded border p-3" aria-label="A1 계면 품질">
      <h3 className="text-base font-semibold">A1 계면 품질 <span className="ml-2">{qualityLabels[a1.label]}</span></h3>
      <p className="text-sm">{a1.spatial_triggered || a1.time_triggered ? `발동 기준: ${[a1.spatial_triggered && '공간 기준', a1.time_triggered && '시간 기준'].filter(Boolean).join(' · ')}` : a1.label === 'unevaluable' ? '목표 두께 또는 유효 계면 측정값이 없어 평가할 수 없습니다.' : a1.label === 'transient_abnormality' ? '이상 프레임이 있었지만 공간·시간 기준에 미달했습니다.' : '평가 가능한 프레임에서 이상이 감지되지 않았습니다.'}</p>
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-muted-foreground">시간 비율</dt><dd className="mt-1 font-medium">{percent(a1.abnormal_time_fraction)}</dd><dd className="text-xs">이상 {number(a1.abnormal_time, ' s')} / 평가 가능 {number(a1.evaluated_time, ' s')}</dd></div>
        <div><dt className="text-muted-foreground">최대 이상 계면 비율</dt><dd className="mt-1 font-medium">{percent(a1.maximum_abnormal_fraction)}{a1.maximum_abnormal_frame != null ? ` · 프레임 ${a1.maximum_abnormal_frame}` : ''}</dd></div>
        <div><dt className="text-muted-foreground">공간 기준 이상 최대 연속 프레임</dt><dd>{a1.maximum_spatial_consecutive_frames}개 / 기준 {a1.criteria.spatial_consecutive_frames}개</dd></div>
        <div><dt className="text-muted-foreground">최초 이상</dt><dd>{a1.first_abnormal_frame == null ? '발생 없음' : `프레임 ${a1.first_abnormal_frame} · ${number(a1.first_abnormal_time, ' s')}`}</dd></div>
        <div><dt className="text-muted-foreground">마지막 저장 프레임</dt><dd>{endingLabels[a1.ending_status]}</dd></div>
        <div><dt className="text-muted-foreground">이상 / 평가 가능 프레임</dt><dd>{a1.abnormal_frames} / {a1.evaluated_frames}</dd></div>
      </dl>
      <p className="text-xs leading-5">시간 비율은 저장 프레임 기준 추정치입니다. 연속 저장 프레임 양쪽이 평가 가능한 구간만 집계하고, 양쪽 모두 이상인 구간만 이상 시간에 넣습니다. 누락·측정 실패 구간은 제외합니다. 공간 비율의 분모는 유효 계면 측정점 수입니다.</p>
      {a1.time_unavailable_reason && <p className="text-xs">시간 비율 산출 불가: 물리 시간이 기록된 연속 평가 가능 구간이 없습니다.</p>}
      <details className="text-xs"><summary className="cursor-pointer py-2">적용한 판정 기준</summary>
        <p className="leading-6">목표 두께 {number(state?.summary?.referenceThicknessGrid, ' grid')}. 목표 대비 절대 편차 &gt; {percent(a1.criteria.point_deviation_fraction)}인 측정점이 이상입니다. 이상점 비율 ≥ {percent(a1.criteria.abnormal_frame_fraction)}이면 이상 프레임입니다. 공간 기준은 ≥ {percent(a1.criteria.spatial_fraction)}인 프레임이 {a1.criteria.spatial_consecutive_frames}개 이상 연속, 시간 기준은 ≥ {percent(a1.criteria.abnormal_time_fraction)}입니다. 종료 시 이상 유지 여부는 최종 라벨과 별도로 기록합니다.</p>
      </details>
      {skipped.length > 0 && <details className="text-xs"><summary className="cursor-pointer py-2">미측정 사유 ({skipped.length}개 프레임)</summary><ul className="space-y-1">{skipped.slice(0, 30).map(([frame, reason]) => <li key={frame}>프레임 {frame}: {skipLabels[reason] ?? reason}</li>)}</ul>{skipped.length > 30 && <p className="mt-2">전체 사유는 JSON 파일에서 확인할 수 있습니다.</p>}</details>}
    </section>}
    {report && <SolidificationReport report={report.solidification} />}
  </div>;
}
