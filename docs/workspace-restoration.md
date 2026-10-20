# 작업 화면과 분석 상태 저장·복원

결과 뷰어의 `작업 저장`은 현재 렌더링 완료된 한 결과 화면의 실험/Job/Result, 필드, 실제 출력 label, 분석 도구 입력과 격자 ROI를 계정에 저장한다. 저장 완료 후 같은 세션을 새로고침하면 해당 결과를 연다. `/simulation2` 기본 진입은 유효한 저장 세션을 우선하고(저장 조회 최대 5초), 명시적인 다른 `?session=` 선택은 유지한다. `저장한 작업 열기`는 현재 권한과 원본을 다시 확인한 뒤 다른 세션의 저장 상태도 열 수 있다. 이 버튼은 현재 PC에서 임시로 숨기고 모바일에서만 표시한다.

비교창의 `원본 비교`는 `/workbench-states/comparison` PUT으로 기존 원본 비교를 한 번 계산하고 서버 보고서를 함께 저장한다. 다시 열 때 A/B 선택과 보고서를 GET으로 복원한다. 이 GET은 원본 manifest/불변 실행 정보만 확인하며 원본 다운로드·Agent/LLM 재계산을 하지 않는다. 조건 변경 시 이전 보고서를 즉시 숨긴다. 원본 변경으로 stale이면 선택을 유지하고 명시 재계산을 안내한다.

두 종류 모두 계정당 마지막 저장 하나다. 추가로 결과 뷰어의 `저장한 보기`에서 이름 있는 보기를 최대 20개까지 별도로 관리한다. [이름 있는 보기와 카메라 복원](architecture/viewer-snapshots.md)에 계약과 원본 검증 흐름을 정리한다. 보기마다 자동 저장하지 않는다. `작업 저장`을 누르기 전 편집이나 비교 계산 전 A/B 선택은 저장한 상태를 덮지 않는다. 복원은 기존 세션·결과 조회 흐름을 재사용하며 파라미터 적용과 solver 실행을 요청하지 않는다.

## 경계

- API adapter: `lib/api/workbenchState.ts`. 인증/refresh는 기존 apiClient 경유, UI에 account ID/토큰을 직접 전달하지 않는다.
- `useViewerWorkspace`: 서버 revision, 수동 저장/재조회/복원, 늦은 응답·auth epoch·세션 준비 상태. `ViewerWorkspaceContext`: 현재 viewer와 페이지 사이의 좁은 상태/행동 계약.
- `viewerWorkspaceRestoration`: 서버 확인 이후 실제 렌더까지 원본이 바뀌는 경쟁 조건을 hash/field/label/time/association/component로 다시 검증한다. 도구 입력만 복원하며 결과/Time Plot history는 새로 계산한다.
- `SavedComparisonPanel`: GET 성공 후에만 저장된 선택을 mount, 인증/close 시 메모리 폐기, 다음 open에서 다시 권한 검사. `ComparisonPanel`: 선택 UI, `useExperimentComparison`: 정확한 요청에만 응답 귀속.
- 저장 스키마는 한 pane의 분석 도구 입력, index ROI 및 선택적인 카메라 상태다. 카메라가 없는 이전 저장도 그대로 연다. 다중 pane 전체, legacy 프로파일 포인트/색상 범위/시간 범위, 로컬 업로드 파일 자체, Time Plot 방문 이력은 이 계약에 포함하지 않는다. 브라우저 UI 환경설정과 기존 업로드의 파일 선택 흐름은 각각 유지한다.
- 409 revision 충돌은 저장을 덮어쓰지 않는다. 안내 후 모바일의 `저장한 작업 열기` 또는 `저장 상태 다시 확인`으로 최신 revision을 읽고 다시 작업한다. 네트워크 취소는 서버의 이미 시작된 계산/저장이 취소됐다는 뜻이 아니며, 재조회로 확인한다.

PC/모바일 모두 같은 저장과 복원 경로를 사용한다. 저장 데이터/보고서를 localStorage에 넣지 않는다. 기존 UI 전용 환경설정 persistence는 독립이다. FE PR이 승인·배포되기 전 공개 사이트에서 새 UI가 제공된다고 보고하지 않는다.

## 2026-10-19 검증

Vitest 659개/87파일, 전체 ESLint, TypeScript 및 프로덕션 빌드 통과. 로컬 프로덕션 FE를 실제 개발 API에 연결해 PC 1440×1000와 모바일 390×844에서 SI 출력 label 1, Histogram 24 bins, ROI [0,50,0,0,0,30] 저장·새로고침·동일 재저장을 확인했다. 비교창 재열기는 추가 계산 없이 같은 보고서를 표시했고, 조건을 바꾼 후 되돌려도 이전 보고서를 다시 표시하지 않는 회귀 검사를 추가했다. 두 viewport의 가로 overflow는 없었다.

공개 개발 URL에서 인증 후 저장 API GET 두 개가 200/current인 것을 확인했다. 신규 화면 UI는 FE 담당자 PR 승인·배포 이후 공개 사이트에서 다시 확인해야 한다. 테스트가 시뮬레이션 파라미터나 Job 목록을 변경하지 않은 것도 SHA-256/ID 목록으로 확인했다.

모바일 뷰어 툴바의 비교/저장 버튼은 32px 슬롯에 맞춰 아이콘으로 표시하고 aria-label/title로 동작 이름을 유지한다. PC에는 아이콘과 텍스트를 함께 표시한다.
