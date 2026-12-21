'use client';
import { useQualityBadge } from './useQualityBadge';
import { qualityLabels, unsupportedGridMessage } from './presentation';
export function RunQualityBadge({resultId, jobId}: {resultId?: string | null; jobId?: string}) {
  const value = useQualityBadge(resultId, jobId);
  const state = value?.state;
  const active = state?.status === 'queued' || state?.status === 'running';
  const gridMessage = unsupportedGridMessage(state);
  const label = !value ? '평가 확인 중' : value.failed ? '평가 조회 실패' : !state ? '미평가' : active ? '평가 중' : gridMessage ? '평가 불가 · 2D 전용' : state.report ? qualityLabels[state.report.a1.label] : '평가 불가';
  return <span className="shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium" title={gridMessage && !value?.failed ? gridMessage : `A1 계면 품질: ${label}`} aria-label={`계산 품질 ${label}`}>{label}</span>;
}
