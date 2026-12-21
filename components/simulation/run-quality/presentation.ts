import type { A1QualityReport } from '@/lib/api/runQuality';
export const qualityLabels: Record<A1QualityReport['label'], string> = {
  normal: '정상', transient_abnormality: '일시적 이상', quality_suspect: '품질 의심', unevaluable: '평가 불가',
};
export const endingLabels = { normal: '종료 시 정상 범위', abnormal: '종료 시 이상 유지', unknown: '종료 상태 확인 불가' };
export const observationLabels = {
  detected_by_target: '목표 온도까지 검출', phase_generation_review: '상 생성 확인 필요',
  target_temperature_not_reached: '목표 온도 미도달', unavailable: '확인 불가',
  observed: '검출', not_detected: '미검출', not_applicable: '완전 응고 목표 미설정',
  residual_liquid_review: '잔류 액상 확인 필요', within_limit: '허용 범위',
};
export function number(value: number | null | undefined, unit = ''): string {
  return value == null || !Number.isFinite(value) ? '산출 불가' : `${value.toLocaleString(undefined, {maximumSignificantDigits: 5})}${unit}`;
}
export const percent = (value: number | null | undefined) => number(value == null ? null : value * 100, '%');
