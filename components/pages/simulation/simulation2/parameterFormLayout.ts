import type { ParameterNameGroup } from './parameterCategories';

export type ParameterFieldSize = 'mini' | 'short' | 'medium' | 'wide';

export interface ParameterSelectOption {
  value: string;
  label: string;
}

interface ParameterSelectDefinition {
  options: readonly {
    value: string;
    label?: {
      en: string;
      ko: string;
    };
  }[];
  runtimeQuote?: 'single';
}

interface ParameterFormSectionDefinition {
  id: string;
  label: {
    en: string;
    ko: string;
  };
  inputNamePattern: RegExp;
}

export type ParameterFormLayoutItem<T> =
  | {
    kind: 'section';
    id: string;
    label: string;
  }
  | {
    kind: 'parameter';
    fieldSize: ParameterFieldSize;
    parameterGroup: ParameterNameGroup<T>;
  };

const PARAMETER_FORM_SECTION_DICTIONARY: Readonly<Record<
  string,
  readonly ParameterFormSectionDefinition[]
>> = {
  phases: [
    { id: 'phase-list', label: { en: 'Phase list', ko: '상 목록' }, inputNamePattern: /^PH\d+$/ },
    { id: 'phase-role', label: { en: 'Phase roles', ko: '상 역할' }, inputNamePattern: /^(?:MATRIX|PRIMARY)$/ },
    { id: 'phase-behavior', label: { en: 'Phase behavior', ko: '상 동작' }, inputNamePattern: /^(?:LIQUID_PHASE|PHASE_TYPE_PH\d+|REFERENCE_PHASE|REGIME_)/ },
    { id: 'vapor-phase', label: { en: 'Vapor phase', ko: '기상' }, inputNamePattern: /^VAPOR_/ },
  ],
  grains: [
    { id: 'grain-counts', label: { en: 'Grains and cycles', ko: '결정립 및 핵생성 주기' }, inputNamePattern: /^(?:NG\d+|CYCLE\d*)$/ },
    { id: 'grain-orientation', label: { en: 'Grain orientations', ko: '결정립 방향' }, inputNamePattern: /^THETA\d+_[XYZ]\d+$/ },
  ],
  nucleation: [
    { id: 'nucleation-defaults', label: { en: 'Nucleation control', ko: '핵생성 제어' }, inputNamePattern: /^(?:IRAD|NPERIOD|CRITDF|NUCL_BAN_RADIUS|TUNDER)$/ },
    { id: 'nucleation-phase-overrides', label: { en: 'Per-phase overrides', ko: '상별 재정의' }, inputNamePattern: /^(?:NUCL_BAN_RADIUS_PH\d+|NPERIOD_PH\d+|CRITDF_PH\d+|MAX_DRVF_PH\d+)$/ },
    { id: 'nucleation-position', label: { en: 'Nucleation positions', ko: '핵생성 위치' }, inputNamePattern: /^(?:[IJK]WALL|[IJK]NUCL\d+|TERMINATION_MATRIX_FRACTION)$/ },
    { id: 'heterogeneous-nucleation', label: { en: 'Heterogeneous nucleation', ko: '이종 핵생성' }, inputNamePattern: /^HETERO_NUCL_/ },
    { id: 'additional-nucleation', label: { en: 'Additional nucleation', ko: '추가 핵생성' }, inputNamePattern: /^(?:NUCL_|NUCLPOS_)/ },
  ],
  'process-conditions': [
    { id: 'temperature-conditions', label: { en: 'Temperature conditions', ko: '온도 조건' }, inputNamePattern: /^(?:COOLRATE|TEMGRAD[XYZ]?)$/ },
    { id: 'temperature-profile', label: { en: 'Temperature profile', ko: '온도 프로파일' }, inputNamePattern: /^TEMP_PROFILE_/ },
    { id: 'starting-temperature', label: { en: 'Starting temperature', ko: '시작 온도' }, inputNamePattern: /^TSTART$/ },
    { id: 'latent-heat', label: { en: 'Latent heat', ko: '잠열' }, inputNamePattern: /^LATENT_HEA[RT]_/ },
    { id: 'simulation-duration', label: { en: 'Simulation duration', ko: '시뮬레이션 길이' }, inputNamePattern: /^MSTEP_MAX$/ },
    { id: 'thermal-controls', label: { en: 'Thermal controls', ko: '열 제어' }, inputNamePattern: /^(?:DTTIME_MAX|END_(?:TEMPERATURE|TIME)|HEAT_|THERMAL_)/ },
  ],
  'domain-grid': [
    { id: 'grid-dimensions', label: { en: 'Grid dimensions', ko: '격자 크기' }, inputNamePattern: /^(?:[IJK]M(?:ORI)?)$/ },
    { id: 'grid-spacing', label: { en: 'Grid spacing', ko: '격자 간격' }, inputNamePattern: /^D[XYZ]L$/ },
    { id: 'mpi-partitioning', label: { en: 'MPI partitioning', ko: 'MPI 분할' }, inputNamePattern: /^NP[XYZ]$/ },
    { id: 'boundary-conditions', label: { en: 'Boundary conditions', ko: '경계 조건' }, inputNamePattern: /^BCTYPE$/ },
  ],
  'phase-field-parameters': [
    { id: 'interface-parameters', label: { en: 'Interface parameters', ko: '계면 파라미터' }, inputNamePattern: /^(?:WIDTHINT|CNOISE\d*|TIFACTOR|AAA2)$/ },
    { id: 'interface-energy', label: { en: 'Interface energy', ko: '계면 에너지' }, inputNamePattern: /^(?:SIGMASL(?:_PH\d+)?|SIGMASS)$/ },
    { id: 'anti-trapping', label: { en: 'Anti-trapping', ko: '안티 트래핑' }, inputNamePattern: /^ANTITRAPPING_PH\d+$/ },
    { id: 'grain-boundary-mobility', label: { en: 'Grain-boundary mobility', ko: '결정립계 이동도' }, inputNamePattern: /^GBMOB$/ },
    { id: 'phase-pair-energy', label: { en: 'Phase-pair energy', ko: '상 쌍 계면 에너지' }, inputNamePattern: /^SIGMA_PH\d+_PH\d+$/ },
    { id: 'phase-pair-mobility', label: { en: 'Phase-pair mobility', ko: '상 쌍 이동도' }, inputNamePattern: /^MOBILITY_PH\d+_PH\d+$/ },
    { id: 'phase-pair-kinetics', label: { en: 'Phase-pair interface kinetics', ko: '상 쌍 계면 동역학' }, inputNamePattern: /^KIN_(?:(?:SLOWDOWN|LENGTH|FACET_ONLY|FACET_AR|FACET_STRENGTH)_PH\d+_PH\d+|RELAX_MAX)$/ },
  ],
  anisotropy: [
    { id: 'orientation-notation', label: { en: 'Orientation notation', ko: '방향 표기법' }, inputNamePattern: /^ROT_NOTATION$/ },
    { id: 'phase-symmetry', label: { en: 'Crystal symmetry per phase', ko: '상별 결정 대칭' }, inputNamePattern: /^NFOLD(?:_PH\d+)?$/ },
    { id: 'anisotropy-strength', label: { en: 'Anisotropy strength', ko: '이방성 강도' }, inputNamePattern: /^(?:EPS(?:2|4|6|100|111)(?:_PH\d+)?|CUSP(?:100|111)(?:_PH\d+)?|EEEPK|(?:PP|QQ)[GK](?:_PH\d+)?)$/ },
    { id: 'kinetic-anisotropy', label: { en: 'Kinetic anisotropy', ko: '동역학적 이방성' }, inputNamePattern: /^EPSK(?:2|4|6|100|111)(?:_PH\d+)?$/ },
    { id: 'mobility-anisotropy', label: { en: 'Mobility anisotropy', ko: '이동도 이방성' }, inputNamePattern: /^BMMMU(?:2|4|6|100|111)$/ },
    { id: 'anisotropy-files', label: { en: 'Custom anisotropy files', ko: '사용자 이방성 파일' }, inputNamePattern: /^(?:ANISOTROPY_FNAME|MOB_ANISO_FNAME|ANISO_)/ },
  ],
  thermodynamics: [
    { id: 'thermodynamic-range', label: { en: 'Temperature range', ko: '온도 범위' }, inputNamePattern: /^(?:ITMIN|ITMAX)$/ },
    { id: 'thermodynamic-evaluation', label: { en: 'Evaluation control', ko: '계산 제어' }, inputNamePattern: /^(?:NSPA|LSTAR|TDB_FILE|ZERO_VOLUME_SPECIES)$/ },
  ],
  diffusion: [
    { id: 'diffusion-source', label: { en: 'Diffusivity source', ko: '확산도 입력' }, inputNamePattern: /^(?:IDIAG|DIFFUSIVITY_FNAME|BASE_DIFFUSIVITY_VERSION|BASE_DIFFUSIVITY_FILE)$/ },
    { id: 'diffusion-slowdown', label: { en: 'Diffusion slowdown', ko: '확산 감속' }, inputNamePattern: /^DIFFUSION_SLOWDOWN_/ },
  ],
  'molar-volumes': [
    { id: 'molar-volumes', label: { en: 'Molar volumes', ko: '몰 부피' }, inputNamePattern: /^VM_/ },
  ],
  'output-configuration': [
    { id: 'randomness', label: { en: 'Randomness', ko: '난수 제어' }, inputNamePattern: /^RNG_/ },
    { id: 'output-intervals', label: { en: 'Output intervals', ko: '출력 주기' }, inputNamePattern: /^M_(?:BASIC|GRAPHIC|MEMORY|PERF)$/ },
    { id: 'snapshot-restart', label: { en: 'Snapshots and restart', ko: '스냅샷 및 재시작' }, inputNamePattern: /^(?:M_SNAPSHOT|RESTART_)/ },
    { id: 'output-formats', label: { en: 'Output formats', ko: '출력 형식' }, inputNamePattern: /^(?:OUTPUT_VTK|OUTPUT_RAW|OUTPUT_PPM_IMAGE|OUTPUT_GA)$/ },
    { id: 'vtk-options', label: { en: 'VTK options', ko: 'VTK 설정' }, inputNamePattern: /^(?:VTK_|OUTPUT_VTK_DBG)/ },
    { id: 'raw-ppm-options', label: { en: 'RAW and PPM options', ko: 'RAW 및 PPM 설정' }, inputNamePattern: /^(?:RAW_DATA_LIST|PPM_IMAGE_DATA_LIST|EBSD_VIEW_DIRECTION|GB_MISORI_THRESHOLD)$/ },
    { id: 'performance-monitoring', label: { en: 'Performance monitoring', ko: '성능 모니터링' }, inputNamePattern: /^PERF_/ },
  ],
};

const PARAMETER_SELECT_DICTIONARY: Readonly<Record<string, ParameterSelectDefinition>> = {
  RNG_RESEED: {
    options: [
      { value: '0', label: { en: '0 — keep snapshot random state', ko: '0 — 스냅샷 난수 상태 유지' } },
      { value: '1', label: { en: '1 — use this run’s seed on import', ko: '1 — 스냅샷 가져오기 시 이번 실행의 시드 사용' } },
    ],
  },
  NUCL_MODEL: { options: ['LEGACY', 'SITE_LIST'].map(value => ({ value })) },
  NUCL_UNDERCOOLING: { options: ['NOMINAL', 'LOCAL'].map(value => ({ value })) },
  TEMP_PROFILE_FORMAT: {
    options: ['TIME_TEMP_TEMPGRAD', 'TIME_TEMP', 'TIME_TEMP_3', 'TIME_TEMP_3_R'].map(value => ({ value })),
  },
  TEMP_PROFILE_UNIT: {
    options: ['DEFAULT', 'HYUNDAI'].map(value => ({ value })),
  },
  BCTYPE: {
    options: [
      'PERIODIC',
      'ADIABATIC',
      'ADIABATIC_X',
      'ADIABATIC_Y',
      'ADIABATIC_Z',
      'ADIABATIC_XY',
      'ADIABATIC_YZ',
      'ADIABATIC_ZX',
    ].map(value => ({ value })),
  },
  ROT_NOTATION: {
    options: ['XYZ', 'BUNGE'].map(value => ({ value })),
  },
  HETERO_NUCL_PLANE: {
    options: ['XN', 'XP', 'YN', 'YP', 'ZN', 'ZP'].map(value => ({ value })),
  },
  HETERO_NUCL_SPACING_AXIS: {
    options: ['X', 'Y', 'Z'].map(value => ({ value })),
  },
  IDIAG: {
    options: [
      { value: '0', label: { en: '0 — diagonal only', ko: '0 — 대각 성분만 사용' } },
      { value: '1', label: { en: '1 — full matrix', ko: '1 — 전체 행렬 사용' } },
    ],
  },
  DIFFUSION_SLOWDOWN_TRIGGER_MODE: {
    options: ['BELOW', 'ABOVE'].map(value => ({ value })),
  },
  VTK_DATA_LIST: {
    options: ['ALL', 'ALL_I', 'PHASEFIELD', 'INTERFACE', 'COMPOSITION', 'TEMPERATURE'].map(value => ({ value })),
  },
  VTK_LENGTH_UNIT: {
    options: ['m', 'mm', 'um', 'nm'].map(value => ({ value })),
    runtimeQuote: 'single',
  },
  VTK_TIME_UNIT: {
    options: ['s', 'ms', 'us', 'ns', 'min', 'h'].map(value => ({ value })),
    runtimeQuote: 'single',
  },
  RAW_DATA_LIST: {
    options: ['ALL', 'PHASEFIELD', 'COMPOSITION', 'TEMPERATURE'].map(value => ({ value })),
  },
  PPM_IMAGE_DATA_LIST: {
    options: ['PHASEFIELD', 'COMPOSITION', 'TEMPERATURE', 'ALL'].map(value => ({ value })),
  },
  EBSD_VIEW_DIRECTION: {
    options: ['X', 'Y', 'Z'].map(value => ({ value })),
  },
  PERF_MONITOR: {
    options: ['0', '1'].map(value => ({ value })),
  },
  PERF_DISPLAY_MODE: {
    options: ['ALL', 'CONSOLE', 'FILE'].map(value => ({ value })),
  },
};

const NFOLD_OPTIONS: ParameterSelectDefinition['options'] = [
  { value: '0', label: { en: '0 — isotropic', ko: '0 — 등방성' } },
  { value: '2', label: { en: '2 — two-fold', ko: '2 — 2회전 대칭' } },
  { value: '4', label: { en: '4 — cubic', ko: '4 — 입방 대칭' } },
  { value: '6', label: { en: '6 — hexagonal', ko: '6 — 육방 대칭' } },
  { value: '100', label: { en: '100 — plate', ko: '100 — 판상' } },
  { value: '111', label: { en: '111 — octahedral', ko: '111 — 팔면체' } },
  { value: '999', label: { en: '999 — custom', ko: '999 — 사용자 정의' } },
];

const MINI_FIELD_PATTERN = /^(?:[IJK]WALL)$/;
const SHORT_FIELD_PATTERN = /^(?:[IJK]M(?:ORI)?|NP[XYZ]|ITMIN|ITMAX|NSPA|LSTAR|TSTART|TUNDER|COOLRATE|TEMGRAD[XYZ]?|WIDTHINT|CNOISE\d*|TIFACTOR|SIGMASL(?:_PH\d+)?|SIGMASS|NFOLD(?:_PH\d+)?|M_(?:BASIC|GRAPHIC|MEMORY|PERF)|EPS(?:2|4|6|100|111)|CUSP(?:100|111)|(?:PP|QQ)[GK]|IDIAG|PERF_MONITOR|EBSD_VIEW_DIRECTION|TEMP_PROFILE_UNIT|VTK_(?:LENGTH|TIME)_UNIT|HETERO_NUCL_(?:PLANE|POSITION_SHIFT|CRITDF_FACTOR)|NUCL_BAN_RADIUS|TERMINATION_MATRIX_FRACTION|LATENT_HEA[RT]_FACTOR|DIFFUSION_SLOWDOWN_(?:FACTOR|TRIGGER_MODE|TRIGGER_PFRACTION))$/;
const WIDE_FIELD_PATTERN = /^(?:PH\d+|MATRIX|PRIMARY|BCTYPE|.*(?:_FNAME|_FILE|DATA_LIST|_FORMAT)|DIFFUSION_SLOWDOWN_TRIGGER_PHASE)$/;

export function getParameterFieldSize(inputName: string): ParameterFieldSize {
  const normalizedInputName = inputName.toUpperCase();
  if (MINI_FIELD_PATTERN.test(normalizedInputName)) return 'mini';
  if (SHORT_FIELD_PATTERN.test(normalizedInputName)) return 'short';
  if (WIDE_FIELD_PATTERN.test(normalizedInputName)) return 'wide';
  return 'medium';
}

/**
 * Estimates a no-wrap label width in CSS ch units. Wide glyphs such as Hangul
 * count as two units so the field grows with the rendered label in either UI
 * language while CSS still caps it to the available container width.
 */
export function getParameterLabelWidth(label: string): string {
  const visualCharacterCount = Array.from(label.trim()).reduce(
    (width, character) => width + (character.codePointAt(0)! > 0xff ? 2 : 1),
    0,
  );
  return `calc(${Math.max(1, visualCharacterCount)}ch + 1rem)`;
}

function stripSingleQuotes(value: string): string {
  const trimmedValue = value.trim();
  return trimmedValue.length >= 2
    && trimmedValue.startsWith("'")
    && trimmedValue.endsWith("'")
    ? trimmedValue.slice(1, -1)
    : trimmedValue;
}

/**
 * Returns only option sets explicitly demonstrated by the reference mockup.
 * Existing unknown literals are appended so changing the control shape never
 * coerces or drops a value supplied by the API.
 */
export function getParameterSelectOptions(
  inputName: string,
  value: string | null | undefined,
  defaultValue: string | null | undefined,
  language: 'en' | 'ko',
): ParameterSelectOption[] | null {
  const normalizedInputName = inputName.toUpperCase();
  const definition = /^NFOLD(?:_PH\d+)?$/.test(normalizedInputName)
    ? { options: NFOLD_OPTIONS }
    : PARAMETER_SELECT_DICTIONARY[normalizedInputName];
  if (!definition) return null;

  const effectiveValue = value ?? defaultValue ?? null;
  const hasQuotedRuntimeValue = effectiveValue !== null
    && effectiveValue.trim().startsWith("'")
    && effectiveValue.trim().endsWith("'");
  const shouldQuoteOptions = hasQuotedRuntimeValue
    || (definition.runtimeQuote === 'single' && effectiveValue === null);
  const options = definition.options.map(option => ({
    value: shouldQuoteOptions ? `'${option.value}'` : option.value,
    label: option.label?.[language] ?? option.value,
  }));

  if (
    effectiveValue !== null
    && !options.some(option => stripSingleQuotes(option.value) === stripSingleQuotes(effectiveValue))
  ) {
    options.unshift({ value: effectiveValue, label: effectiveValue });
  }

  return options;
}

/**
 * Builds presentation-only section markers around API-provided parameter
 * groups. Unknown fields remain visible in their original relative order.
 */
export function createParameterFormLayout<T extends { inputName: string }>(
  categoryId: string,
  parameterGroups: readonly ParameterNameGroup<T>[],
  language: 'en' | 'ko',
): ParameterFormLayoutItem<T>[] {
  const sectionDefinitions = PARAMETER_FORM_SECTION_DICTIONARY[categoryId] ?? [];
  if (sectionDefinitions.length === 0) {
    return parameterGroups.map(parameterGroup => ({
      kind: 'parameter',
      fieldSize: getParameterFieldSize(parameterGroup.parameters[0].parameter.inputName),
      parameterGroup,
    }));
  }

  const remainingGroups = new Set(parameterGroups);
  const layoutItems: ParameterFormLayoutItem<T>[] = [];

  sectionDefinitions.forEach((sectionDefinition) => {
    const sectionGroups = parameterGroups.filter(parameterGroup => (
      remainingGroups.has(parameterGroup)
      && parameterGroup.parameters.some(({ parameter }) => (
        sectionDefinition.inputNamePattern.test(parameter.inputName.toUpperCase())
      ))
    ));
    if (sectionGroups.length === 0) return;

    layoutItems.push({
      kind: 'section',
      id: sectionDefinition.id,
      label: sectionDefinition.label[language],
    });
    sectionGroups.forEach((parameterGroup) => {
      remainingGroups.delete(parameterGroup);
      layoutItems.push({
        kind: 'parameter',
        fieldSize: getParameterFieldSize(parameterGroup.parameters[0].parameter.inputName),
        parameterGroup,
      });
    });
  });

  const unassignedGroups = parameterGroups.filter(parameterGroup => remainingGroups.has(
    parameterGroup,
  ));
  if (unassignedGroups.length > 0) {
    layoutItems.push({
      kind: 'section',
      id: 'additional-settings',
      label: language === 'ko' ? '기타 설정' : 'Additional settings',
    });
    unassignedGroups.forEach((parameterGroup) => layoutItems.push({
      kind: 'parameter',
      fieldSize: getParameterFieldSize(parameterGroup.parameters[0].parameter.inputName),
      parameterGroup,
    }));
  }

  return layoutItems;
}
