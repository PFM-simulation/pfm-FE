'use client';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import type { RunQualitySettings } from '@/lib/api/runQuality';
import { useQualitySettings } from './useQualitySettings';

export function QualitySettingsForm({resultId}: {resultId: string}) {
  const settings = useQualitySettings(resultId);
  return <details className="rounded border p-3 text-sm"><summary className="cursor-pointer py-1 font-medium">케이스별 판정 기준 설정</summary>
    <p className="my-3 text-xs leading-5">같은 합금·입력 케이스·TDB를 쓰는 내 실행에 적용됩니다. 후보 상과 기대 상은 별개입니다. 설정 저장 후 ‘다시 분석’을 누르면 현재 실행에도 적용됩니다.</p>
    {settings.error != null && <ApiErrorNotice error={settings.error} compact />}
    {settings.value ? <SettingsFields key={JSON.stringify(settings.value)} initial={settings.value} saving={settings.saving} onSave={settings.save} /> : !settings.error && <p>기준 조회 중…</p>}
    {settings.saved && <p role="status" className="mt-2">기준을 저장했습니다. 현재 보고서는 다시 분석하면 갱신됩니다.</p>}
  </details>;
}
function SettingsFields({initial, saving, onSave}: {initial: RunQualitySettings; saving: boolean; onSave(value: RunQualitySettings): Promise<void>}) {
  const [value, setValue] = useState(initial);
  const [expected, setExpected] = useState(initial.solidification.expected_phases.join(', '));
  const [error, setError] = useState('');
  const fractionFields = [
    ['point_deviation_fraction', '측정점 절대 편차 (%)'], ['abnormal_frame_fraction', '이상 프레임 비율 (%)'],
    ['spatial_fraction', '공간 기준 비율 (%)'], ['abnormal_time_fraction', '시간 기준 비율 (%)'],
  ] as const;
  const submit = (event: FormEvent) => {
    event.preventDefault(); setError('');
    const phases = expected.split(',').map(item => item.trim()).filter(Boolean);
    if (new Set(phases).size !== phases.length || phases.length > 16) { setError('기대 상은 중복 없이 최대 16개를 입력하세요.'); return; }
    void onSave({...value, solidification: {...value.solidification, expected_phases: phases}});
  };
  const solid = (patch: Partial<RunQualitySettings['solidification']>) => setValue(current => ({...current, solidification: {...current.solidification, ...patch}}));
  const inputClass = 'min-h-11 w-full min-w-0 rounded border bg-background px-2';
  return <form onSubmit={submit} className="space-y-4">
    <fieldset disabled={saving} className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      <legend className="mb-2 font-medium">A1 초기 검증 기준</legend>
      {fractionFields.map(([key, label]) => <label key={key} className="grid gap-1 text-xs">{label}<input className={inputClass} type="number" required min="0.000001" max="100" step="any" value={value.a1[key] * 100}
        onChange={event => setValue({...value, a1: {...value.a1, [key]: event.target.valueAsNumber / 100}})} /></label>)}
      <label className="grid gap-1 text-xs">공간 기준 연속 프레임 수<input className={inputClass} type="number" required min="1" max="10000" step="1" value={value.a1.spatial_consecutive_frames}
        onChange={event => setValue({...value, a1: {...value.a1, spatial_consecutive_frames: event.target.valueAsNumber}})} /></label>
    </fieldset>
    <fieldset disabled={saving} className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      <legend className="mb-2 font-medium">A2·A5 응고 목표</legend>
      <label className="grid gap-1 text-xs sm:col-span-2">기대 상 이름 (쉼표로 구분, 출력의 상 이름과 일치)<input className={inputClass} value={expected} maxLength={2064} onChange={event => setExpected(event.target.value)} placeholder="예: SI, MG2SI" /></label>
      <label className="grid gap-1 text-xs">상 검출 최소 분율 (%)<input className={inputClass} type="number" required min="0.000001" max="100" step="any" value={value.solidification.detection_fraction * 100} onChange={event => solid({detection_fraction: event.target.valueAsNumber / 100})} /></label>
      <label className="grid gap-1 text-xs">목표 온도 (K)<input className={inputClass} type="number" min="0.000001" step="any" value={value.solidification.target_temperature_k ?? ''} onChange={event => solid({target_temperature_k: event.target.value === '' ? null : event.target.valueAsNumber})} /></label>
      <label className="grid gap-1 text-xs">온도 진행 방향<select className={inputClass} value={value.solidification.temperature_direction} onChange={event => solid({temperature_direction: event.target.value as 'cooling' | 'heating'})}><option value="cooling">냉각</option><option value="heating">가열</option></select></label>
      <label className="grid gap-1 text-xs">액상 이름<input className={inputClass} maxLength={128} value={value.solidification.liquid_phase ?? ''} onChange={event => solid({liquid_phase: event.target.value || null})} placeholder="예: LIQUID" /></label>
      <label className="grid gap-1 text-xs">허용 잔류 액상 분율 (%)<input className={inputClass} type="number" required min="0" max="100" step="any" value={value.solidification.allowed_liquid_fraction * 100} onChange={event => solid({allowed_liquid_fraction: event.target.valueAsNumber / 100})} /></label>
      <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={value.solidification.complete_solidification} onChange={event => solid({complete_solidification: event.target.checked})} />완전 응고를 목표로 함</label>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <Button type="submit" className="min-h-11" disabled={saving}>{saving ? '저장 중…' : '기준 저장'}</Button>
  </form>;
}
