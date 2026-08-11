import { AlertCircle, FlaskConical, Loader2 } from 'lucide-react';

import type { PossiblePhaseResponse } from '@/lib/api/phaseCalculator';

export type PossiblePhaseCalculationState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; result: PossiblePhaseResponse }
  | { status: 'error'; message: string };

interface PossiblePhasesPanelProps {
  language: 'en' | 'ko';
  state: PossiblePhaseCalculationState;
}

export function PossiblePhasesPanel({ language, state }: PossiblePhasesPanelProps) {
  if (state.status === 'loading') {
    return (
      <div className="flex min-h-32 items-center justify-center gap-2 rounded-[var(--pfm-radius-control,0.5rem)] border border-dashed border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-4 text-sm text-[var(--pfm-text-muted,#64748b)]" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        {language === 'ko' ? 'PyCalphad로 가능한 상을 계산하고 있습니다.' : 'Calculating possible phases with PyCalphad.'}
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="flex min-h-24 items-start gap-2 rounded-[var(--pfm-radius-control,0.5rem)] border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">
            {language === 'ko' ? '가능한 상을 찾지 못했습니다.' : 'Could not find possible phases.'}
          </p>
          <p className="mt-1 text-xs leading-5">{state.message}</p>
        </div>
      </div>
    );
  }

  if (state.status === 'idle') {
    return (
      <div className="flex min-h-28 items-center justify-center gap-2 rounded-[var(--pfm-radius-control,0.5rem)] border border-dashed border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-4 text-center text-sm text-[var(--pfm-text-muted,#64748b)]">
        <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
        {language === 'ko'
          ? '합금 원소와 조성을 지정한 뒤 “가능한 상 찾기”를 실행하세요.'
          : 'Set the alloy elements and composition, then select “Find possible phases.”'}
      </div>
    );
  }

  return (
    <section
      className="rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-3"
      aria-label={language === 'ko' ? '가능한 상 계산 결과' : 'Possible phase calculation result'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-[var(--pfm-text,#0f172a)]">
            {language === 'ko' ? '가능한 상' : 'Possible phases'}
          </h4>
          <p className="mt-1 text-[0.6875rem] text-[var(--pfm-text-muted,#64748b)]">
            {state.result.database} · {state.result.alloy_system} · {' '}
            {state.result.temperature_range.calculated_minimum_c}–
            {state.result.temperature_range.calculated_maximum_c} °C · {' '}
            {state.result.temperature_range.step_c} °C step
          </p>
        </div>
        <span className="rounded-full bg-[var(--pfm-status-success-soft,#e7f6ef)] px-2.5 py-1 text-xs font-semibold text-[var(--pfm-status-success,#166a4f)]" role="status">
          {language === 'ko'
            ? `${state.result.possible_phases.length}개 상`
            : `${state.result.possible_phases.length} phases`}
        </span>
      </div>

      <ul className="mt-3 flex flex-wrap gap-2">
        {state.result.possible_phases.map(phase => (
          <li
            key={phase.name}
            className="rounded-md border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-3 py-2"
          >
            <span className="text-sm font-semibold text-[var(--pfm-text,#0f172a)]">
              {phase.display_name}
            </span>
            {phase.display_name !== phase.name && (
              <span className="ml-2 font-mono text-[0.6875rem] text-[var(--pfm-text-muted,#64748b)]">
                {phase.name}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[0.6875rem] leading-5 text-[var(--pfm-text-muted,#64748b)]">
        {language === 'ko'
          ? 'LIQUID:L을 PH1 및 초기 matrix 상으로 적용합니다.'
          : 'LIQUID:L is applied as PH1 and the initial matrix phase.'}
        {state.result.temperature_range.limited_by_tdb && (
          language === 'ko'
            ? ' 요청 범위 300–3000 °C 중 선택 TDB의 공통 유효 범위만 계산했습니다.'
            : ' Only the selected TDB common validity interval within 300–3000 °C was calculated.'
        )}
      </p>
      {state.result.database_repairs.length > 0 && (
        <p className="mt-1 text-[0.6875rem] leading-5 text-amber-700">
          {language === 'ko'
            ? `TDB 전송 손상 ${state.result.database_repairs.length}건을 복구한 뒤 계산했습니다.`
            : `Calculated after repairing ${state.result.database_repairs.length} TDB transport issue(s).`}
        </p>
      )}
    </section>
  );
}
