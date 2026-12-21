'use client';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import type { InterfaceThicknessArtifact } from '@/lib/api/interfaceThickness';
import { useInterfaceThickness } from '../interface-thickness/useInterfaceThickness';
import { QualitySettingsForm } from './QualitySettingsForm';
import { SolidificationReport } from './SolidificationReport';
import { qualityLabels, endingLabels, number, percent } from './presentation';
const downloads: [InterfaceThicknessArtifact, string][] = [
  ['summary.json', '요약 JSON'], ['frames.csv', '프레임 CSV'], ['points.csv', '측정점 CSV'], ['thickness_vs_frame.png', '계면 두께 그래프 PNG'],
];
const skipLabels: Record<string, string> = {no_interface: '계면 없음', missing_rP2_or_iPH1: '출력 누락', measurement_failed: '측정 실패', target_unavailable: '목표 두께 없음', no_valid_points: '유효 측정점 없음'};
export function RunQualityPanel({resultId}: {resultId: string}) {
  const analysis = useInterfaceThickness(resultId, true);
  const {state} = analysis;
  const report = state?.report;
  const a1 = report?.a1;
  const active = state?.status === 'queued' || state?.status === 'running';
  const skipped = Object.entries(state?.summary?.framesNotMeasured ?? {});
  return <div className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p role="status" aria-live="polite" className="text-sm">{analysis.isSubmitting ? '평가 접수 중…' : analysis.isLoading ? '평가 상태 확인 중…' : active ? `평가 중 · ${state.done} / ${state.total} 프레임` : !state ? '아직 접수된 품질 평가가 없습니다.' : state.status === 'failed' ? '평가를 완료하지 못했습니다.' : '저장된 평가 보고서'}</p>
      <Button variant="outline" size="sm" className="min-h-11" disabled={analysis.isLoading || analysis.isSubmitting || active || !!analysis.unavailableMessage} onClick={() => void analysis.start()}>{analysis.isSubmitting ? '접수 중…' : state ? '다시 분석' : '평가 시작'}</Button>
    </div>
    {active && <progress value={state.done} max={state.total || 1} className="w-full" aria-label="품질 평가 진행률" />}
    {analysis.error != null && <div><ApiErrorNotice error={analysis.error} compact /><Button variant="outline" className="mt-2 min-h-11" onClick={() => void analysis.refresh()}>상태 다시 확인</Button></div>}
    {state?.status === 'failed' && <p role="alert" className="break-words text-sm">{state.errorMessage ?? '분석 자료를 확인할 수 없습니다.'}</p>}
    {state?.status === 'failed' && !a1 && <p className="font-semibold">A1 계면 품질 · 평가 불가</p>}
    {a1 && !active && <section className="space-y-3 rounded border p-3" aria-label="A1 계면 품질">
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
      {skipped.length > 0 && <details className="text-xs"><summary className="cursor-pointer py-2">미측정 사유 ({skipped.length}개 프레임)</summary><ul className="space-y-1">{skipped.slice(0, 30).map(([frame, reason]) => <li key={frame}>프레임 {frame}: {skipLabels[reason] ?? reason}</li>)}</ul><p className="mt-2">전체 사유는 프레임 CSV에 저장됩니다.</p></details>}
    </section>}
    {analysis.graphUrl && <a href={analysis.graphUrl} target="_blank" rel="noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="h-auto w-full rounded border" src={analysis.graphUrl} alt="계면 두께 추이, 최초 이상 프레임과 확인된 이상 구간" />
    </a>}
    {state?.status === 'completed' && <div className="flex flex-wrap gap-2" aria-label="보고서 다운로드">{downloads.map(([filename, label]) => <Button key={filename} className="min-h-11" size="sm" variant="outline" disabled={analysis.downloading !== null} onClick={() => void analysis.download(filename)}>{analysis.downloading === filename ? '다운로드 중…' : label}</Button>)}</div>}
    {report && !active && <SolidificationReport report={report.solidification} />}
    {state?.status === 'completed' && !report && <p className="text-sm">이전 두께 분석에는 품질 보고서가 없습니다. 다시 분석하면 현재 기준으로 생성합니다.</p>}
    <QualitySettingsForm resultId={resultId} />
  </div>;
}
