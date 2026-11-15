'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { getResearchDraftReview, type ResearchDraftReviewResponse } from '@/lib/api/researchDraftReview';
import { isResearchRecord } from '@/lib/api/researchInputs';

/** Historical equilibrium evidence is read independently from current editable parameters. */
export function ResearchDraftReviewEntry({ sessionId, messageId }: { sessionId: string; messageId: string }) {
  const { language } = useOptionalLanguage(); const ko = language === 'ko';
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const scope = JSON.stringify([sessionId, messageId, epoch]);
  const latest = useRef(scope); latest.current = scope;
  const active = useRef<AbortController | null>(null);
  const [state, setState] = useState<{ scope: string; data?: ResearchDraftReviewResponse; error?: boolean } | null>(null);
  const close = useCallback(() => { active.current?.abort(); setState(null); }, []);
  useEffect(() => { close(); return close; }, [scope, close]);
  const load = async () => {
    active.current?.abort(); const controller = new AbortController(); active.current = controller;
    const current = () => !controller.signal.aborted && latest.current === scope && getAuthSessionEpoch() === epoch;
    setState({ scope });
    try { const data = await getResearchDraftReview(sessionId, messageId, controller.signal); if (current()) setState({ scope, data }); }
    catch { if (current()) setState({ scope, error: true }); }
  };
  const visible = state?.scope === scope ? state : null;
  const review = visible?.data?.review;
  const summary = review?.input_summary;
  const fractions = isResearchRecord(summary?.bulk_mass_fractions) ? Object.entries(summary.bulk_mass_fractions).filter(([, value]) => typeof value === 'number' && Number.isFinite(value)) : [];
  const runtime = review?.runtime;
  const conditions = isResearchRecord(review?.thermodynamic_result.conditions) ? review.thermodynamic_result.conditions : null;
  const temperatures = Array.isArray(conditions?.temperatures_k) && conditions.temperatures_k.length <= 121
    ? conditions.temperatures_k.filter((value): value is number => typeof value === 'number' && Number.isFinite(value)) : [];
  const gradients = isResearchRecord(summary?.thermal_gradient_components_K_per_m)
    ? Object.entries(summary.thermal_gradient_components_K_per_m).filter(([axis, value]) => ['x', 'y', 'z'].includes(axis) && typeof value === 'number' && Number.isFinite(value)) : [];
  const phases = Array.isArray(summary?.simulation_phases) ? summary.simulation_phases.slice(0, 64).filter(isResearchRecord).filter(row => typeof row.input_name === 'string' && typeof row.phase === 'string') : [];
  return <details className="mt-3 max-w-full rounded-lg border text-xs [overflow-wrap:anywhere]" data-testid="research-draft-review-entry" onToggle={event => {
    if (event.target !== event.currentTarget) return;
    if (event.currentTarget.open) void load(); else close();
  }}>
    <summary className="min-h-11 cursor-pointer px-3 py-3 font-medium">{ko ? '원본 초안의 열역학 검토 근거' : 'Thermodynamic evidence for the original draft'}</summary>
    <div className="max-h-[65dvh] space-y-3 overflow-y-auto overscroll-contain px-3 pb-3">
      {visible && !visible.data && !visible.error && <p role="status">{ko ? '검토 근거 확인 중…' : 'Loading review evidence…'}</p>}
      {visible?.error && <div role="alert"><p>{ko ? '검토 근거를 다시 조회해 주세요.' : 'Reload the review evidence.'}</p><Button type="button" variant="outline" className="min-h-11" onClick={() => void load()}>{ko ? '다시 조회' : 'Retry'}</Button></div>}
      {visible?.data?.status === 'not_available' && <p>{ko ? '이 답변의 검토 근거를 확인할 수 있는 상태가 필요합니다.' : 'A bound review record is needed for this answer.'}</p>}
      {review && <>
        <p className="font-medium">{ko ? '선택한 원본 초안의 평형 몰 상분율 검토' : 'Equilibrium molar phase fractions of the selected original draft'}</p>
        <p>{ko ? '계산은 원본 초안에 연결되어 있습니다. 현재 입력의 변경이나 응고 속도·조직 성장 예측을 의미하지 않습니다.' : 'This calculation refers to the original draft. It does not change the current input or predict solidification kinetics or microstructure growth.'}</p>
        <p>{ko ? '계산 상태' : 'Calculation status'}: {review.status}</p>
        {temperatures.length > 0 && <p>{ko ? '계산 온도' : 'Calculated temperatures'}: {Math.min(...temperatures)}–{Math.max(...temperatures)} K · {temperatures.length} {ko ? '개 계산점' : 'points'}</p>}
        {typeof conditions?.pressure_pa === 'number' && <p>{ko ? '검토 압력' : 'Review pressure'}: {conditions.pressure_pa} Pa</p>}
        {fractions.length > 0 && <p>{ko ? '전체 질량분율' : 'Bulk mass fractions'}: {fractions.map(([name, value]) => `${name} = ${value}`).join(' · ')}</p>}
        {phases.length > 0 && <p>{ko ? '초안에 포함된 상' : 'Phases in the draft'}: {phases.map(row => `${row.input_name}: ${row.phase}`).join(' · ')}</p>}
        {typeof summary?.cooling_rate_K_per_s === 'number' && <p>{ko ? '초안의 냉각 속도' : 'Draft cooling rate'}: {summary.cooling_rate_K_per_s} K/s</p>}
        {typeof summary?.thermal_gradient_K_per_m === 'number' && <p>{ko ? '초안의 온도구배' : 'Draft thermal gradient'}: {summary.thermal_gradient_K_per_m} K/m</p>}
        {gradients.length > 0 && <p>{ko ? '초안의 온도구배 성분' : 'Draft thermal gradient components'}: {gradients.map(([axis, value]) => `${axis.toUpperCase()} = ${value} K/m`).join(' · ')}</p>}
        {typeof runtime?.tdb_file === 'string' && <p>TDB: {runtime.tdb_file}</p>}
        {typeof runtime?.template_path === 'string' && <p>{ko ? '템플릿' : 'Template'}: {runtime.template_path}</p>}
        {review.findings.length > 0 && <ul className="list-disc space-y-2 pl-4">{review.findings.map((item, index) => <li key={index} role={item.severity === 'error' ? 'alert' : undefined} className={item.severity === 'error' ? 'text-destructive' : undefined}>
          {item.severity === 'error' && <strong>{ko ? '입력 확인 필요: ' : 'Input needs attention: '}</strong>}{item.message}{item.input_names.length > 0 && <span className="ml-1 font-mono">({item.input_names.join(', ')})</span>}</li>)}</ul>}
        {review.limitations.length > 0 && <section><h4 className="font-medium">{ko ? '해석 범위' : 'Interpretation limits'}</h4><ul className="mt-1 list-disc space-y-1 pl-4">{review.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
        <details className="rounded border p-2"><summary className="min-h-9 cursor-pointer">{ko ? '원본 연결 정보' : 'Original draft identity'}</summary><p>{ko ? '초안 답변' : 'Draft message'}: {review.binding.message_id}</p><p>{ko ? '분석 자료' : 'Analysis package'}: {review.binding.analysis_id}</p><p className="font-mono">{review.binding.parameter_snapshot_sha256}</p><p className="font-mono">{review.binding.runtime_release_id}</p></details>
      </>}
    </div>
  </details>;
}
