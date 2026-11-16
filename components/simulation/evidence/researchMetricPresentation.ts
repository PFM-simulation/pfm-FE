/** Explanations describe the server's measurement contract, without assigning physical meaning from a field name. */
export const researchMetricReasons: Record<string, string> = {
  UNVERIFIED_PRODUCER: '출력 생성 근거와 저장 입력의 연결 확인이 필요합니다.',
  SOURCE_PROFILE_UNSUPPORTED: '이 솔버 버전의 변수 정의 검토가 필요합니다.',
  SINGLE_MPI_REQUIRED: '현재 지표는 단일 MPI 결과를 기준으로 검증합니다.',
  MPI_BINDING_UNSUPPORTED: '저장된 MPI 프로세스 수와 입력의 분할 설정이 일치하고 지원 범위에 있는지 확인해야 합니다.',
  MPI_PARTITION_MISMATCH: '축별 MPI 분할 수가 해당 축의 격자 위치 수를 넘는지 확인해야 합니다.',
  WHOLE_DOMAIN_REQUIRED: '전체 격자 영역의 출력이 필요합니다.',
  PHASE_BINDING_UNAVAILABLE: '상 이름과 출력 배열의 대응 확인이 필요합니다.',
  PHASE_OUTPUTS_INCOMPLETE: '같은 출력 시점의 상별 배열을 모두 확인해야 합니다.',
  SNAPSHOT_MISMATCH: '출력 버전과 시점의 일치 확인이 필요합니다.',
  LATTICE_GEOMETRY_MISMATCH: '저장 입력과 격자 형상의 일치 확인이 필요합니다.',
  PHASE_VALUES_INVALID: '상별 원본 값의 유효 범위 확인이 필요합니다.',
  PHASE_CLOSURE_FAILED: '격자 위치별 분율 합 검증이 필요합니다.',
  RESEARCH_METRIC_BUDGET_EXCEEDED: '현재 분석 범위의 처리 한도를 확인해야 합니다.',
  RESEARCH_METRICS_UNAVAILABLE: '연구 지표의 계산 연결을 다시 확인해 주세요.',
  LATTICE_BASIS_MISMATCH: '분모·격자·상 대응·솔버 변수 정의의 일치 확인이 필요합니다.',
  PHYSICAL_TIME_MISMATCH: '동일 물리 시간의 출력인지 확인해 주세요.',
};
export const researchMetricLimitations: Record<string, string> = {
  DOMINANT_PHASE_LABEL_OCCUPANCY_NOT_PHASE_FIELD_MEAN: 'iPH1의 우세 상 식별번호를 세어 얻은 격자 점유율입니다. 위상장 평균·평형 몰분율·질량분율과 구분하며 rP2 표시 마스크로 계산하지 않습니다.',
  SOLVER_LATTICE_MEAN_NOT_EQUILIBRIUM_MOLE_OR_MASS_FRACTION: '분율은 솔버 격자 위치의 평균입니다. 평형 몰분율·질량분율·셀 체적분율과 구분합니다.',
  SINGLE_MPI_FULL_DOMAIN_ONLY: '검증 범위는 단일 MPI와 전체 격자 영역입니다.',
  VERIFIED_MPI_FULL_DOMAIN_ONLY: '검증 범위는 검토된 솔버의 MPI 분할과 전체 격자 영역입니다. 조각별 격자 범위와 중복 위치의 값 일치를 확인한 결과입니다.',
  OBSERVED_PHASE_NOT_NUCLEATION_TIME: '관측 여부는 이 출력의 임계값 기준입니다. 핵생성 시점이나 최초 생성 시점을 뜻하지 않습니다.',
};
export const metricNumber = (value: number | null): string => value === null ? '미계산' : String(value);

/** Display precision only; raw server numbers remain in the evidence details. */
export const compactMetricNumber = (value: number): string => Number(value.toPrecision(6)).toString();
