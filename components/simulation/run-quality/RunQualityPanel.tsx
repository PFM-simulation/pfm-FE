'use client';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import type { InterfaceThicknessArtifact } from '@/lib/api/interfaceThickness';
import { useInterfaceThickness } from '../interface-thickness/useInterfaceThickness';
import { QualitySettingsForm } from './QualitySettingsForm';
import { RunQualityReportDetails } from './RunQualityReportDetails';
import { unsupportedGridMessage } from './presentation';
const downloads: [InterfaceThicknessArtifact, string][] = [
  ['summary.json', '요약 JSON'], ['frames.csv', '프레임 CSV'], ['points.csv', '측정점 CSV'], ['thickness_vs_frame.png', '계면 두께 그래프 PNG'],
];
export function RunQualityPanel({resultId}: {resultId: string}) {
  const analysis = useInterfaceThickness(resultId, true);
  const {state} = analysis;
  const report = state?.report;
  const a1 = report?.a1;
  const gridMessage = unsupportedGridMessage(state);
  const active = state?.status === 'queued' || state?.status === 'running';
  return <div className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p role="status" aria-live="polite" className="text-sm">{analysis.isSubmitting ? '평가 접수 중…' : analysis.isLoading ? '평가 상태 확인 중…' : active ? `평가 중 · ${state.done} / ${state.total} 프레임` : !state ? '아직 접수된 품질 평가가 없습니다.' : gridMessage ? 'A1 평가 불가 · 2D 전용' : state.status === 'failed' ? '평가를 완료하지 못했습니다.' : '저장된 평가 보고서'}</p>
      <Button variant="outline" size="sm" className="min-h-11" disabled={analysis.isLoading || analysis.isSubmitting || active || !!analysis.unavailableMessage} onClick={() => void analysis.start()}>{analysis.isSubmitting ? '접수 중…' : state ? '다시 분석' : '평가 시작'}</Button>
    </div>
    {active && <progress value={state.done} max={state.total || 1} className="w-full" aria-label="품질 평가 진행률" />}
    {analysis.error != null && <div><ApiErrorNotice error={analysis.error} compact /><Button variant="outline" className="mt-2 min-h-11" onClick={() => void analysis.refresh()}>상태 다시 확인</Button></div>}
    {state?.status === 'failed' && !gridMessage && <p role="alert" className="break-words text-sm">{state.errorMessage ?? '분석 자료를 확인할 수 없습니다.'}</p>}
    {state?.status === 'failed' && !a1 && !gridMessage && <p className="font-semibold">A1 계면 품질 · 평가 불가</p>}
    {state && !active && <RunQualityReportDetails state={state} />}
    {analysis.graphUrl && <a href={analysis.graphUrl} target="_blank" rel="noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="h-auto w-full rounded border" src={analysis.graphUrl} alt="계면 두께 추이, 최초 이상 프레임과 확인된 이상 구간" />
    </a>}
    {state?.status === 'completed' && <div className="flex flex-wrap gap-2" aria-label="보고서 다운로드">{downloads.map(([filename, label]) => <Button key={filename} className="min-h-11" size="sm" variant="outline" disabled={analysis.downloading !== null} onClick={() => void analysis.download(filename)}>{analysis.downloading === filename ? '다운로드 중…' : label}</Button>)}</div>}
    {state?.status === 'completed' && !report && <p className="text-sm">이전 두께 분석에는 품질 보고서가 없습니다. 다시 분석하면 현재 기준으로 생성합니다.</p>}
    <QualitySettingsForm resultId={resultId} />
  </div>;
}
