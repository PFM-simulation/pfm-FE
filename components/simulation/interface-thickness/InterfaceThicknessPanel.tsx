'use client';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import type { InterfaceThicknessArtifact } from '@/lib/api/interfaceThickness';
import { useInterfaceThickness } from './useInterfaceThickness';
import { unsupportedGridMessage } from '../run-quality/presentation';

const STATUS_LABELS = { queued: '분석 대기', running: '분석 중', completed: '분석 완료', failed: '분석 실패' };
const SKIPPED_LABELS: Record<string, string> = {
  no_interface: '계면 없음', no_bulk_pair: '두 결정립의 내부 영역이 확인되지 않음',
  no_isolated_pair: '두 결정립만 맞닿은 계면을 구분할 수 없음',
  no_ridge_points: '측정점 없음', missing_rP2_or_iPH1: 'rP2 또는 iPH1 없음',
  rP2_iPH1_grid_mismatch: '두 필드의 격자 불일치',
};
function skippedReason(reason: string): string {
  const grain = /^no_bulk_grain_([0-9]+)$/.exec(reason);
  return grain ? `결정립 ${grain[1]}의 내부 영역 없음` : SKIPPED_LABELS[reason] ?? reason;
}

const DOWNLOADS: [InterfaceThicknessArtifact, string][] = [
  ['summary.json', '요약 JSON'], ['frames.csv', '프레임 CSV'],
  ['points.csv', '측정점 CSV'], ['thickness_vs_frame.png', '그래프 PNG'],
];

function number(value: number | null | undefined): string {
  return value === null || value === undefined ? '측정값 없음' : value.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

/** PC와 모바일의 공통 분석 창에서 서버 분석을 표시한다. */
export function InterfaceThicknessPanel({ resultId }: { resultId: string }) {
  const analysis = useInterfaceThickness(resultId);
  const { state, graphUrl } = analysis;
  const summary = state?.summary;
  const lastTimestep = state?.analyzedThroughTimestep ?? state?.frame;
  const isActive = state?.status === 'queued' || state?.status === 'running';
  const gridMessage = unsupportedGridMessage(state);
  const skipped = Object.entries(summary?.framesNotMeasured ?? {});

  return (
    <section className="min-w-0 space-y-3" aria-label="계면 두께 분석">
      <div className="flex flex-wrap items-center justify-between gap-2 pr-10">
        <h3 className="text-base font-semibold">계면 두께 분석</h3>
        <Button size="sm" onClick={() => void analysis.start()}
          disabled={analysis.isLoading || analysis.isSubmitting || isActive || analysis.unavailableMessage !== null}>
          {analysis.isSubmitting ? '분석 요청 중' : state ? '다시 분석' : '분석 시작'}
        </Button>
      </div>
      <p className="text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
        실행 중에는 요청 시점까지 rP2와 iPH1이 모두 저장된 타임스탭을 분석합니다.
        새로 저장된 결과는 다시 분석하면 반영됩니다. 완료·중지된 실험은 전체 프레임을 분석합니다.
        여러 결정립이 있으면 두 결정립의 내부를 구분할 수 있는 계면만 측정합니다. 세 결정립 이상이 만나는 지점은 제외합니다.
        2D(x–z) ASCII VTK에서 PERIODIC, ADIABATIC, ADIABATIC_X(X축 단열·Z축 주기) 경계를 지원합니다.
        기준 두께와 격자 간격은 해당 실행의 입력 파일에서 읽습니다.
      </p>
      {analysis.isLoading && <p role="status" className="text-xs">이전 분석 확인 중…</p>}
      {analysis.error != null && <div className="space-y-2">
        {analysis.unavailableMessage !== null
          ? <p role="alert" className="break-words text-xs text-destructive">{analysis.unavailableMessage}</p>
          : <ApiErrorNotice error={analysis.error} compact />}
        <Button size="sm" variant="outline" onClick={() => void analysis.refresh()}>상태 다시 확인</Button>
      </div>}
      {state && <div role="status" className="space-y-2 text-xs" aria-live="polite">
        <p>{gridMessage ? '평가 불가 · 2D 전용' : STATUS_LABELS[state.status]}{!gridMessage && state.total > 0 ? ` · ${state.done} / ${state.total} 프레임` : ''}</p>
        {isActive && <>
          <progress className="w-full" value={state.done} max={state.total || 1} aria-label="분석 진행률" />
          {state.frame !== null && <p>마지막 처리 프레임: {state.frame}</p>}
        </>}
        {state.status === 'completed' && lastTimestep != null && <p>마지막 분석 타임스탭 {lastTimestep}</p>}
        {state.status === 'failed' && <p className="break-words text-destructive">
          {gridMessage ?? (state.errorCode === 'NO_COMPLETE_FRAMES'
            ? '아직 rP2와 iPH1이 모두 저장된 타임스탭이 없습니다. 저장이 끝나면 다시 분석해 주세요.'
            : state.errorMessage ?? '분석을 완료하지 못했습니다.')}
        </p>}
        {gridMessage && <p>같은 출력으로 다시 분석해도 평가할 수 없습니다. 2D x-z 출력이 있는 실행에서 평가해 주세요.</p>}
      </div>}
      {summary && state?.status === 'completed' && <>
        <p className="text-xs leading-5">
          기준: {number(summary.referenceThicknessGrid)} grid / {number(summary.referenceThicknessUm)} μm
          {' · '}{summary.bctype}{' · '}격자 간격 {number(summary.gridSpacingUm)} μm
        </p>
        <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div><dt className="text-[var(--pfm-text-muted,#64748b)]">평균 두께</dt><dd className="mt-1 font-medium">
            {summary.nPoints ? `${number(summary.meanThicknessGrid)} grid / ${number(summary.meanThicknessUm)} μm` : '측정값 없음'}
          </dd></div>
          <div><dt className="text-[var(--pfm-text-muted,#64748b)]">평균 절대편차</dt><dd className="mt-1 font-medium">
            {summary.nPoints ? `${number(summary.meanAbsDevGrid)} grid / ${number(summary.meanAbsDevUm)} μm / ${number(summary.meanAbsDevPct)}%` : '측정값 없음'}
          </dd></div>
          <div><dt className="text-[var(--pfm-text-muted,#64748b)]">최소 / 최대 두께</dt><dd className="mt-1 font-medium">
            {summary.nPoints ? `${number(summary.minThicknessGrid)} / ${number(summary.maxThicknessGrid)} grid` : '측정값 없음'}
          </dd></div>
          <div><dt className="text-[var(--pfm-text-muted,#64748b)]">측정 프레임 / 전체 · 측정점</dt><dd className="mt-1 font-medium">
            {summary.nFramesMeasured} / {summary.nFrames} · {number(summary.nPoints)}개
          </dd></div>
        </dl>
        {graphUrl && <a href={graphUrl} target="_blank" rel="noreferrer" aria-label="계면 두께 그래프 크게 보기">
          {/* 인증 응답에서 만든 로컬 Blob이므로 Next Image 최적화 대상이 아니다. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={graphUrl} className="h-auto w-full rounded border" alt="프레임별 최소·평균·최대 계면 두께와 기준 두께 비교 그래프" />
        </a>}
        {skipped.length > 0 && <details className="text-xs">
          <summary className="cursor-pointer py-2">미측정 프레임 {skipped.length}개</summary>
          <ul className="space-y-1 break-words py-2">{skipped.slice(0, 20).map(([frame, reason]) =>
            <li key={frame}>프레임 {frame}: {skippedReason(reason)}</li>)}</ul>
          {skipped.length > 20 && <p>전체 사유는 프레임 CSV에서 확인할 수 있습니다.</p>}
        </details>}
        <div className="flex flex-wrap gap-2" aria-label="분석 결과 다운로드">
          {DOWNLOADS.map(([filename, label]) => <Button key={filename} size="sm" variant="outline"
            disabled={analysis.downloading !== null} onClick={() => void analysis.download(filename)}>
            {analysis.downloading === filename ? '다운로드 중…' : label}
          </Button>)}
        </div>
      </>}
    </section>
  );
}
