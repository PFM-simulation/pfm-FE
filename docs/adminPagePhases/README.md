# AdminPage3 PFM 운영 콘솔 개발 계획

## 목적

`AdminPage3.tsx`는 기존 Supabase CMS 관리자 화면과 분리된 PFM Simulation 운영 콘솔로 개발한다. 관리자는 이 콘솔에서 시스템 상태, 계정 승인, 사용자 권한, 전체 시뮬레이션, 실행 작업, 결과 파일, Trame 시각화 상태를 확인하고 필요한 운영 조치를 수행한다.

## Phase 순서

| Phase | 문서 | 핵심 목표 |
| --- | --- | --- |
| 01 | [Foundation](./phase-01-foundation.md) | PFM admin API helper, 타입, React Query, URL 상태, 공통 에러 처리 기반 |
| 02 | [System and Accounts](./phase-02-system-and-accounts.md) | 시스템 상태, 계정 요청 승인/거절, 사용자 role/status 관리 |
| 03 | [Simulation Admin](./phase-03-simulation-admin.md) | 전체 시뮬레이션 목록, 필터, 선택 상세 패널, input preview |
| 04 | [Job Operations](./phase-04-job-operations.md) | job 목록/상세, cache refresh, Lab sync, 이벤트, 취소, upstream 진단 |
| 05 | [Results and Visualization](./phase-05-results-and-visualization.md) | 결과 상세, field/file catalog, 다운로드, Trame 시각화 세션 관리 |
| 06 | [Polish and Verification](./phase-06-polish-and-verification.md) | UX 정리, 권한/에러 케이스, 테스트, 운영 점검 체크리스트 |

## 공통 구현 방향

- `AdminPage3.tsx`는 PFM API 기반 client component로 둔다.
- 기존 `AdminPage.tsx`, `AdminPage2.tsx`의 Supabase CMS 기능과 섞지 않는다.
- 진입 시 `GET /api/v1/auth/me`로 현재 계정을 확인하고, `role === "admin"` 및 `status === "active"`일 때만 콘솔을 표시한다.
- 보호 API 호출은 기존 `lib/apiClient.ts`의 `apiRequest`, `authFetch`, `ApiError` 흐름을 사용한다.
- `X-New-Access-Token` 처리는 `apiRequest`/`authFetch`의 기존 토큰 갱신 흐름에 맡긴다.
- 관리자 전용 API는 `/admin/*`, `/system/*`이다.
- 시뮬레이션 상세, job, result, visualization API는 관리자가 접근 가능한 운영 보조 API로 연결한다.
- 생성/수정/제출 같은 일반 사용자 워크벤치 기능은 v1 AdminPage3에서 제외한다.
- WebSocket proxy UI는 v1에서 제외하고 HTTP 기반 조회와 운영 액션을 먼저 완성한다.

## 프로젝트 컨벤션

- 서버 상태 관리는 `@tanstack/react-query`를 사용한다.
- query key root는 `['pfmAdmin']`으로 고정한다.
- query key에는 필터, pagination, 선택 id, `sync` 옵션을 반드시 포함한다.
- mutation 성공 후 invalidate 범위는 최소화한다.
- URL query에는 `tab`, `status`, `ownerUserId`, `page`, `size`, `simulationId`, `jobId`, `resultId`, `visualizationId`를 반영한다.
- dialog 내부 임시 입력값은 URL에 넣지 않는다.
- URL의 선택 id가 `404 NOT_FOUND`를 반환하면 해당 id query를 제거하고 toast로 안내한다.
- job 계열 endpoint는 기본값이 `sync=true`이므로 모든 호출에서 `sync` query를 명시한다.
- passive 조회와 polling은 `sync=false`만 사용한다.
- Lab 동기화는 사용자가 `Sync Lab` 버튼을 누른 경우에만 `sync=true`로 호출한다.
- active job(`submitted`, `pending`, `running`)은 `sync=false` 기준 10초 polling을 허용하고 terminal job(`completed`, `failed`, `cancelled`)에서는 중단한다.
- 결과 field catalog와 field file list는 비용이 큰 API이므로 자동 polling하지 않고 명시 버튼 또는 필터 적용으로만 호출한다.
- 공통 에러 표시는 `ApiError`의 `code`, `message`, `details`를 보존한다.
- `UPSTREAM_LAB_ERROR`, `UPSTREAM_REQUEST_ERROR`, `VALIDATION_ERROR`의 `details`는 접을 수 있는 진단 패널로 보여준다.

## 주요 API 범위

- 인증 확인: `GET /api/v1/auth/me`
- 시스템: `GET /api/v1/system/health`, `GET /api/v1/system/ready`
- 계정 요청: `GET /api/v1/admin/account-requests`, `PATCH /api/v1/admin/account-requests/{requestId}`
- 사용자: `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/{userId}`
- 시뮬레이션: `GET /api/v1/admin/simulations`, `GET /api/v1/simulations/{simulationId}`, `GET /api/v1/simulations/{simulationId}/input-preview`
- 작업: `GET /api/v1/simulations/{simulationId}/jobs?sync={true|false}`, `GET /api/v1/jobs/{jobId}?sync={true|false}`, `GET /api/v1/jobs/{jobId}/events?sync={true|false}`, `POST /api/v1/jobs/{jobId}/cancel`
- 결과: `GET /api/v1/simulations/{simulationId}/results`, `GET /api/v1/results/{resultId}`, `GET /api/v1/results/{resultId}/fields`, `GET /api/v1/results/{resultId}/fields/{fieldName}/files`, `GET /api/v1/results/{resultId}/files/{fileId}/download`
- 시각화: `POST /api/v1/results/{resultId}/visualizations`, `GET /api/v1/visualizations/{visualizationId}`, `PATCH /api/v1/visualizations/{visualizationId}`, `DELETE /api/v1/visualizations/{visualizationId}`, `GET /api/v1/visualizations/{visualizationId}/screenshot`

## v1 제외 범위

- `POST /api/v1/account-requests`, `GET /api/v1/account-requests/me`
- `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`
- chat session 계열 API
- `POST /api/v1/simulations`, `PATCH /api/v1/simulations/{simulationId}`, `POST /api/v1/simulations/{simulationId}/jobs`
- `WS /api/v1/jobs/{jobId}/monitor/ws`
- `WS /api/v1/visualizations/{visualizationId}/ws`

## 전체 완료 기준

- 관리자는 시스템, 계정, 사용자, 시뮬레이션, job, 결과, 시각화 상태를 한 콘솔에서 확인할 수 있다.
- 계정 요청 승인/거절과 사용자 role/status 수정이 가능하다.
- 전체 시뮬레이션을 status와 owner userId로 필터링할 수 있다.
- 선택한 시뮬레이션의 상세, input preview, job, result로 연결된다.
- active job은 cache-only polling되며, 명시적인 Lab sync와 cancel 액션을 제공한다.
- 결과 field/file 조회는 수동 호출로 동작하고 파일 다운로드가 가능하다.
- Trame visualization session 생성, 조회, 제어, screenshot, 종료가 가능하다.
- 권한/인증/상태 충돌/upstream 오류가 화면에 명확하게 표시된다.
- phase별 테스트와 최종 E2E 점검이 통과한다.
