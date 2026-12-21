import type { A1QualityReport } from '@/lib/api/runQuality';
import type { InterfaceThicknessState } from '@/lib/api/interfaceThickness';

/** UNSUPPORTED_INPUT에는 다른 입력 오류도 포함되므로 확인된 2D 격자 제한만 안내한다. */
export function unsupportedGridMessage(state: Pick<InterfaceThicknessState, 'status' | 'errorCode' | 'errorMessage'> | null | undefined): string | null {
  if (state?.status !== 'failed' || state.errorCode !== 'UNSUPPORTED_INPUT') return null;
  const message = state.errorMessage ?? '';
  const isGridRestriction = message === 'Only 2D x-z grids with one y layer are supported'
    || /^[^\r\n]+: expected a 2D x-z grid \(one y layer\), got ny = -?\d+$/.test(message);
  return isGridRestriction
    ? 'A1 계면 두께 평가는 y축 격자가 1개인 2D x-z 출력만 지원합니다. 이 실행의 출력 격자는 지원 범위에 맞지 않아 평가할 수 없습니다. 3D 출력은 지원하지 않습니다.'
    : null;
}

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
