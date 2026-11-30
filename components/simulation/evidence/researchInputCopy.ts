export const researchInputCopy = {
  en: {
    import: 'Import analysis JSON', imported: 'Imported analysis', loading: 'Loading sources…', retry: 'Retry source loading',
    formatError: 'Check the analysis JSON format and the evidence for each condition. Choose a PFM evidence package or a supported version 1.0 paper analysis.',
    sizeError: 'Choose a nonempty JSON file up to 128 KiB.',
    error: 'Check your session access and connection, then retry.', empty: 'No imported analyses in this chat.',
    session: 'Open a simulation chat to import analysis results.', limit: 'Structured analysis JSON, up to 128 KiB. Import preserves extracted values and source locations.',
    case: 'Source condition', chooseCase: 'Choose one condition', claims: 'Values to use', use: 'Use selected values for the next message',
    importedDetail: 'Imported claims and user selections are not independent scientific verification. Remaining settings are resolved separately from the current template and declared assumptions.',
    reported: 'Reported in imported source', assumption: 'Declared assumption', unreviewed: 'Not reviewed', user_reviewed: 'Acknowledged by user',
    page: 'Page', section: 'Section', table: 'Table', figure: 'Figure', source: 'Source', clear: 'Clear imported selection',
    review: 'View imported-source review', unavailable: 'No source review is recorded for this message.', stale: 'Historical review: input state changed.',
    reviewLoading: 'Loading the recorded source review…', reviewError: 'The source review needs another access or connection check.',
    mapping: 'Claim mapping', parameters: 'Mapped input values', limitations: 'Scope and limitations',
    ready: 'Draft mapping checked', needs_review: 'Further review needed', invalid: 'Source connection needs review',
    proposed: 'Proposed for the draft', not_selected: 'Not selected',
    imported_claim: 'Imported source claim', user_fixed: 'User-specified value', ontology: 'Ontology', template: 'Template', tdb: 'Thermodynamic database',
  },
  ko: {
    import: '논문 분석 JSON 가져오기', imported: '가져온 분석 자료', loading: '자료 조회 중…', retry: '자료 다시 조회',
    formatError: '분석 JSON 형식과 각 조건의 원문 근거를 확인해 주세요. PFM 근거 자료 또는 지원되는 1.0 형식의 논문 분석 파일을 선택하세요.',
    sizeError: '내용이 있는 128 KiB 이하 JSON 파일을 선택해 주세요.',
    error: '세션 접근 권한과 연결 상태를 확인한 뒤 다시 시도해 주세요.', empty: '이 채팅에 가져온 분석 자료가 없습니다.',
    session: '시뮬레이션 채팅을 열면 분석 자료를 가져올 수 있습니다.', limit: '구조화된 분석 JSON을 최대 128 KiB까지 가져옵니다. 추출 값과 원문 위치를 보존합니다.',
    case: '자료의 공정 조건', chooseCase: '조건 하나를 선택하세요', claims: '사용할 값', use: '선택한 값을 다음 메시지에 사용',
    importedDetail: '가져온 추출 값과 사용자 선택은 독립적인 과학적 검증과 구분합니다. 나머지 설정은 현재 템플릿과 명시된 가정으로 별도 검토합니다.',
    reported: '가져온 자료에 보고된 값', assumption: '명시된 가정', unreviewed: '검토 전', user_reviewed: '사용자 확인',
    page: '페이지', section: '절', table: '표', figure: '그림', source: '출처', clear: '가져온 자료 선택 해제',
    review: '가져온 자료의 입력 검토 보기', unavailable: '이 메시지에 저장된 자료 검토가 없습니다.', stale: '입력 상태가 변경된 과거 검토 기록입니다.',
    reviewLoading: '저장된 자료 검토 조회 중…', reviewError: '자료 검토의 접근 권한과 연결 상태를 다시 확인해 주세요.',
    mapping: '추출 값 연결 검토', parameters: '연결된 입력 값', limitations: '해석 범위와 한계',
    ready: '초안 연결 확인', needs_review: '추가 검토 필요', invalid: '자료 연결 검토 필요',
    proposed: '초안에 제안된 값', not_selected: '선택하지 않은 값',
    imported_claim: '가져온 자료의 추출 값', user_fixed: '사용자 지정 값', ontology: '온톨로지', template: '템플릿', tdb: '열역학 데이터베이스',
  },
};

/** Human-readable labels; the exact ontology identifier remains available in source details. */
export function researchParameterLabel(parameterId: string, language: 'en' | 'ko'): string {
  const labels: Record<string, { en: string; ko: string }> = {
    'param:component_mass_fraction': { en: 'Composition (mass basis)', ko: '조성 (질량 기준)' },
    'param:cooling_rate_k_per_s': { en: 'Cooling rate', ko: '냉각 속도' },
    'param:temperature_gradient_k_per_m': { en: 'Temperature gradient', ko: '온도구배' },
    'param:initial_temperature_k': { en: 'Initial temperature', ko: '초기 온도' },
    'param:undercooling_k': { en: 'Undercooling', ko: '과냉도' },
  };
  return labels[parameterId]?.[language] ?? parameterId;
}
