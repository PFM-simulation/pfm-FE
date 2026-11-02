# 분석 근거 바로 보기

새 assistant 분석 메시지의 `analysisEvidence` receipt를 HTTP·실시간 메시지 adapter → chat view model로 전달한다. E1/E2 버튼과 ‘분석 근거 보기’에서 메시지에 묶인 서버 기록을 조회한다. 원문 텍스트에서 통계를 추출하거나 임의 근거를 붙이지 않는다. PC는 기존 오른쪽 영역을 사용하며 편집기를 mounted/hidden 상태로 보존한다. 모바일은 bottom sheet, 닫기/Escape/포커스 복원 지원.

`useAnalysisEvidence`가 읽기·탭·source 선택·이동 상태를 관리하며 세션 ID/인증 epoch/요청 identity와 AbortSignal로 늦은 응답을 폐기한다. `AnalysisEvidenceDetails`는 검증된 DTO만 표시한다. current 원본만 이동하며 클릭 때 GET을 재검증한다. stale은 작성 당시 기록, unavailable은 원본 정보를 숨긴 상태, legacy는 연결 기록 없는 이전 답변으로 안내한다. 조회는 metadata GET만 수행하고 LLM·계산·파라미터 저장·실험 실행 호출을 추가하지 않는다.

원본 값은 단위 없는 경우 그대로 표시한다. 표본 평균과 공간 가중 평균, 전체 격자 ghost count와 선택 표본 수를 구분한다. 가이드의 admitted claims/restricted claims를 설명하며 파일 형식 참고문헌을 합금 실험 근거로 표시하지 않는다. 파일 목록은 API manifest에 저장된 filename/role/byte 크기이며 다운로드 경로나 내부 서버 경로를 생성하지 않는다.

‘이 출력 보기’는 명시 field/출력 label로 이동한다. initialTimestep이 mount 시점에만 적용되는 기존 뷰어에도 useEvidenceFrameSelection으로 정확한 label을 한 번 선택하며, 이후 수동 시점 선택을 덮어쓰지 않는다. 기존 workspace 자동 복원을 해제하며 서버 저장본은 유지한다. 완료된 VTK render의 result/field/label/hash/time/배열/component를 근거와 다시 비교한다. component 0/scalar 외에는 현재 뷰어 표시 지원 한계를 안내한다. ROI 근거는 전체 출력으로 이동하며 ROI 범위는 근거에서 확인한다. 렌더 실패 또는 다른 선택은 일치로 표시하지 않는다.

실험 비교 A/B에는 E1 축약 전 수치·ID와 E2 계산/가이드 조건을 펼쳐볼 수 있다. 비교 근거는 기존 저장 보고서이며 최신 상태는 저장 상태 다시 확인으로 검증한다. 채팅의 immutable 메시지 근거처럼 비교 데이터를 임의 재귀속하거나 과거 파일 목록을 합성하지 않는다.

회귀 테스트: AnalysisEvidence, DirectVisualizationPreparation, WorkspaceRestoration, 기존 Chat/Markdown/Comparison. 실제 PC/모바일 검증 결과는 PR에 기록한다. 새 FE의 공개 dev UI는 PR 승인 후 Vercel 배포로 제공한다.

## 검증 결과 (2026-10-19)

FE 전체 697 tests / 90 files 통과, 프로덕션 build·수정 경로 lint 통과. HTTP와 WebSocket snapshot/updated에서 근거 receipt가 유지되는 통합 adapter 회귀를 추가했다. 이미 열린 뷰어의 초기 시점만 바꾸면 이동하지 않는 경우는 명시 선택 hook으로 보완했다.

실제 dev API와 새 FE 빌드로 PC 1440×1000, 모바일 390×844에서 세 탭·파일 51개·원본 평균 0.067436519416 표시, 근거 재열기/새로고침 복원, 저장된 출력 1 → 근거 출력 0 이동, 렌더 후 원본 일치, 가로 overflow/JavaScript 오류 없음, 추가 분석·입력 변경 없음 확인. 공개 dev URL에서도 새 채팅 답변의 근거 API가 current로 저장됐다. 새 UI 공개 배포는 FE 담당자의 PR 승인 후 진행된다.

기존 planner에서 복합 자연어 시점 지정이 현재 화면 선택과 다르게 처리된 사례가 있다. 이번 화면은 실제 계산된 필드/출력/버전을 표시한다. 원하는 출력을 먼저 화면에서 선택하고 ‘현재 화면의 SI 필드 최소값, 최대값, 평균값을 분석해줘.’로 테스트할 수 있다.

## 상별 연구 지표 (2026-10-26)

2026-11-02 MPI 표시 보완: PC·모바일 공통 연구 지표 화면은 서버의
`VERIFIED_MPI_FULL_DOMAIN_ONLY`를 검토된 MPI 분할·전체 격자·중복 값 일치의
검증 범위로 안내한다. 기존 `SINGLE_MPI_FULL_DOMAIN_ONLY` 설명은 유지한다.
API가 반환하는 `MPI_BINDING_UNSUPPORTED`는 저장된 MPI 수와 입력 분할의
일치·지원 범위 확인, `MPI_PARTITION_MISMATCH`는 축별 분할 수가 격자 위치 수를
넘는지 확인하는 안내로 표시한다. 서버 수치·검증 상태·출처·요청 계약과 레이아웃은
변경하지 않으며 FE가 직접 MPI 지원 여부나 과학적 타당성을 판정하지 않는다.
관련 기존 테스트 48개, 수정 파일 lint, production build를 통과했다. 새 MPI 코드가
포함된 메모리상 합성 응답으로 기존 브라우저 검증을 실행하여 PC 1366px·모바일 390px의
정상·확인 필요·과거 기록 6개 시나리오를 확인했다. 실제 배포 서버 검증과 구분한다.

각 source의 optional/null `researchMetrics`가 제공되면 원본·수치 탭에서 공통 `ResearchMetricsDetails`를 표시한다. 기존 generic 통계의 단위·semantic authority를 승격하지 않고 별도의 solver lattice 분모/관측 기준/closure/producer·입력·TDB·원본 hash를 보여준다. source의 result/job/output identity와 일치한 typed 지표만 표시한다. 지표 없는 과거 기록과 unavailable 상태는 측정 0으로 변환하지 않는다. 시간 비교 답변의 각 source는 해당 출력의 지표이며 전체 시간곡선의 증거로 해석하지 않는다. 이번 단계에는 채팅 source에 histogram이나 categories를 새로 합성하지 않는다.

검증된 연구 지표와 선택한 원본의 전체 영역 field/point-scalar(성분 scalar 또는 0)/content version/SHA가 정확히 연결된 경우 하단을 `일반 원본 배열 통계`로 구분한다. 상단은 검토된 솔버 정의·전체 상 배열의 별도 검증이며 하단의 일반 metadata, 단위와 다른 과학적 해석을 승격하지 않는다. unrelated field, unavailable, legacy 또는 원본 불일치는 기존 일반 해석 안내를 유지한다. 상별 격자 평균은 유효숫자 6자리로 표시하며 `축약 전 연구 지표 수치`에서 서버 원본 값과 임계값·분율 합을 그대로 확인한다. 0과 작은 비영 값은 구분하고 응답 객체를 수정하지 않는다.

근거 프레임 안내는 떠 있는 전체 화면 버튼이 있는 Workbench에서만 우측 버튼 영역을 확보한다. `WorkbenchView.module.css`가 실제 fullscreen action 존재와 `data-evidence-frame-notice`를 연결하므로 안내 높이·줄바꿈과 무관하게 닫기 버튼을 누를 수 있다. 전체 화면 action이 없는 모바일·UI 숨김·독립 뷰어의 안내 폭과 버튼 정책은 유지한다. `tests/browser/evidence-notice-layout.cjs`가 production Workbench/notice/toolbar/CSS로 PC·좁은 패널·터치 태블릿·모바일·가로 모바일의 버튼 사각형, elementFromPoint, 일반 click, 툴바 및 UI 숨김을 검증한다.
# Unavailable research metrics (2026-11-02)

An unavailable metric shows its reason and retains generic raw field statistics.
It does not display success-only statements about verified MPI coverage or
threshold-based phase detection. Legacy unavailable payloads retain those
limitation codes for compatibility, but they are not evidence that a calculation
or phase binding succeeded. The shared component applies this distinction to
chat evidence and simulation comparison on PC and mobile.
