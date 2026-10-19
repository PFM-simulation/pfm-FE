import type { AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';

/** Formatting preserves unknown units and never converts a field into a percentage. */
export const evidenceNumber = (value: number | null): string => value === null ? '미계산' : String(value);
export const evidenceCount = (value: number): string => value.toLocaleString('ko-KR');
export const evidenceRegion = (source: AnalysisEvidenceSource): string => source.scope === 'whole_domain' ? '전체 영역' : '선택 영역';
export function matchesEvidenceFrame(source: AnalysisEvidenceSource, frame: ResultRenderedFrame | null): boolean {
  return !!frame && source.resultId === frame.resultId && source.fieldName === frame.fieldName
    && source.outputTimestep === frame.outputTimestep && source.contentVersion === frame.contentVersion
    && source.physicalTime === frame.physicalTime && source.arrayAssociation === frame.arrayAssociation
    && (source.component === 'scalar' ? frame.component === 0 : source.component === frame.component);
}
export const claimLabels: Record<string, string> = {
  stored_value_range: '저장된 값의 범위', arithmetic_sample_mean: '표본 산술 평균', whole_domain_quantitative_summary: '전체 영역의 수치 요약',
  signed_front_advance: '응고 전선의 이동 방향', front_interval_average_speed: '응고 전선의 구간 평균 속도',
  first_observed_appearance: '최초 관측 시점', phase_label_occupancy: '상 식별번호의 점유율', named_phase_occupancy: '특정 상의 점유율',
  average_declared_phase_fraction: '정의된 상분율의 평균', transformed_or_thresholded_phase_fraction: '변환·임계값에 따른 상분율',
  physical_grain_count_and_apparent_size: '결정립 개수와 크기', process_mechanism_or_causal_attribution: '공정 현상과 원인',
  cell_spatial_mean: '셀 공간 가중 평균', declared_label_occupancy: '식별번호별 점유율', observed_unique_label_count: '서로 다른 식별번호 개수',
  declared_label_geometry: '식별번호별 형상', geometric_long_axis_alignment: '조직의 장축 정렬', aligned_numeric_change: '동일 위치의 수치 변화',
};
export const restrictionLabels: Record<string, string> = {
  PRODUCER_PHASE_SEMANTICS_UNVERIFIED: '출력 변수의 상 정의 확인이 필요합니다.',
  PRODUCER_PHASE_MAPPING_UNVERIFIED: '상 식별번호와 상 이름의 대응이 필요합니다.',
  PHASE_FRACTION_BASIS_UNVERIFIED: '상분율의 정의와 기준 확인이 필요합니다.',
  PHASE_TRANSFORMATION_NOT_COMPUTED: '상분율 변환 계산이 필요합니다.',
  GRAIN_IDENTITY_BACKGROUND_CONNECTIVITY_UNVERIFIED: '결정립 식별자·배경·연결성 기준이 필요합니다.',
  FRONT_DISPLACEMENT_NOT_COMPUTED: '여러 시점의 계면 정의와 전선 위치·이동량 계산이 필요합니다.',
  FRONT_SPEED_NOT_COMPUTED: '전선 이동량과 시간 단위 확인이 필요합니다.',
  APPEARANCE_DETECTION_NOT_COMPUTED: '시간별 출현 여부 계산이 필요합니다.',
  PROCESS_CAUSAL_EVIDENCE_REQUIRED: '공정 조건과 인과관계에 대한 추가 근거가 필요합니다.',
  POINT_SAMPLES_HAVE_NO_SPATIAL_WEIGHTS: '격자점 평균과 면적·체적 가중 평균을 구분해야 합니다.',
  CELL_LABEL_OCCUPANCY_UNAVAILABLE: '셀 식별번호의 점유율 계산이 필요합니다.',
  LABEL_GEOMETRY_UNAVAILABLE: '식별번호별 형상 계산이 필요합니다.', ALIGNED_COMPARISON_REQUIRED: '동일 위치의 두 출력 비교가 필요합니다.',
};
