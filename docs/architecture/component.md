# 컴포넌트 및 모듈 문서 - pfm-FE

프로젝트 단위를 어떻게 분리하고 재사용하는지 기록한다.

## 분리 기준
- 공통 단위: `components/ui/*` shadcn primitives, `hooks/*`, `lib/utils.ts`.
- 기능 전용 단위: `components/simulation/*`는 `/simulation2` PFM 시뮬레이션 앱 전용 UI를 담당한다.
- Service/Application 단위: 현재 프론트엔드는 별도 service class보다 `lib/api/*` API wrapper와 페이지 단위 orchestration을 사용한다.
- Repository/Adapter 단위: `lib/apiClient.ts`, `lib/api/*`, `lib/auth.ts`가 backend/external API 호출 경계를 담당한다.
- UI 또는 Presentation 단위: `components/pages/Simulation2Page.tsx`는 화면 조립과 브라우저 이벤트 연결만 담당하며, 재사용 가능한 시뮬레이션 UI는 `components/simulation/*`로 분리한다.

## 계약 규칙
- Props 또는 입력 모델 규칙: UI 컴포넌트 props는 화면 상태나 사용자 intent만 전달하고, API DTO/entity를 직접 섞지 않는다.
- 출력/result 모델 규칙: 클릭, 선택, 취소 같은 사용자 intent는 callback으로 상위 페이지에 전달한다.
- 재사용 기준: `/simulation2`에서만 쓰는 UI는 `components/simulation`, 앱 전역 primitives는 `components/ui`에 둔다.
- 소유 경계: `BugReportButton`은 Google Form 새 탭 이동만 담당하는 UI 경계 컴포넌트이며 내부 API, 인증, DB 상태를 변경하지 않는다.
- `ApiErrorDetailsPanel`과 `ApiErrorNotice`는 `lib/api/errors.ts`에서 만든 normalized error view model만 표시한다. error code/details 파싱, secret redaction, category 판정은 UI 컴포넌트 안에서 새로 구현하지 않는다.
- `ApiErrorDetailsPanel`은 `audience='user'`에서 수정 가능 필드, validation message, retry/action guide 중심으로 표시하고 raw details는 기본 숨김이다. `audience='admin'`에서는 diagnostics와 redacted raw details를 표시한다.
- `ResultExplorerPanel`은 선택된 result의 상세, 기본 파일 다운로드, 로그/BASIC excerpt, field catalog와 field file 조회를 담당한다. endpoint/path/query/download 처리는 `lib/api/results.ts` helper에 위임하고, visualization 생성은 직접 수행하지 않고 callback으로 상위 페이지에 전달한다.
- `ResultExplorerPanel`은 field catalog를 패널 진입마다 자동 호출하지 않는다. 사용자가 카탈로그 로드 또는 field/file 조회 액션을 수행할 때만 고비용 field/file API를 호출한다.
- `VisualizationControlBar`는 backend visualization control의 표시와 사용자 intent 전달만 담당한다. `PATCH /visualizations/{id}`, screenshot download, metadata sync 호출은 `Simulation2Page`가 공용 `lib/api/visualizations.ts` helper를 통해 수행한다.
- `AdvancedTramePanel`은 Lab Server Gateway 직결 고급 기능으로 유지한다. 기본 viewer control과 같은 상태/버튼으로 섞지 않고, 직접 Lab 연동은 `lib/api/labserverTrameClient.ts` adapter 뒤에 둔다.
- `PFMSimulationPage`는 legacy workbench로 남아 있지만 PFM backend 호출은 `lib/api/chatSessions.ts`, `jobs.ts`, `results.ts` helper 뒤에 둔다. 자체 `fetch`/`apiRequest` 구현을 두지 않는다.

## 회귀 테스트 경계
- API helper contract는 `lib/api/*.test.ts`에서 path/query/body/binary/WebSocket URL 단위로 검증한다.
- `JobResultListCard.test.tsx`는 result row 선택과 visualization 생성 액션이 분리되어 있음을 검증한다.
- `ResultExplorerPanel.test.tsx`는 result detail/files/excerpt 표시, 수동 field catalog 로드, field file 필터 검증, result file download 실패 격리를 검증한다.
- `VisualizationControlBar.test.tsx`는 field, colormap, timestep, camera, screenshot 사용자 intent만 상위 callback으로 전달되는지 검증한다.
- `ApiErrorDetailsPanel.test.tsx`와 `lib/api/errors.test.ts`는 Phase 6 error details 보존, user/admin 표시 차이, redaction을 검증한다.
- `scripts/check-pfm-api-boundaries.mjs`는 `Simulation2Page`가 resource endpoint 문자열이나 `apiRequest`/`authFetch`를 직접 사용하지 않는지 점검한다.

## 프로필 메모

### Next.js
- 'use client'는 필요한 파일에만 선언한다.
- 서버 전용 비밀값과 브라우저 공개 환경 변수를 구분한다.
- 데이터 변경은 server action 또는 route handler로 경계를 명확히 한다.
- 캐시, revalidate, dynamic 설정은 데이터 신선도 요구사항과 함께 문서화한다.
