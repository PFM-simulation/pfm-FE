# AdminPage3 PFM Admin Console Development Plan

## 목적

`AdminPage3.tsx`는 기존 Supabase CMS 관리자 화면이 아니라 PFM Simulation 운영 콘솔로 개발한다. 관리자는 이 화면에서 계정 승인, 사용자 권한, 전체 시뮬레이션, 실행 작업, 결과, 시각화 상태를 확인하고 필요한 운영 조치를 수행한다.

## Phase 순서

| Phase | 문서 | 핵심 목표 |
| --- | --- | --- |
| 01 | [Foundation](./phase-01-foundation.md) | PFM admin API helper, 타입, 공통 에러 처리 기반 정리 |
| 02 | [System and Accounts](./phase-02-system-and-accounts.md) | 시스템 상태, 계정 요청 승인/거절, 사용자 관리 |
| 03 | [Simulation Admin](./phase-03-simulation-admin.md) | 전체 시뮬레이션 목록, 필터, 상세 패널 |
| 04 | [Job Operations](./phase-04-job-operations.md) | 실행 작업 상태, 이벤트, 취소, Lab 오류 진단 |
| 05 | [Results and Visualization](./phase-05-results-and-visualization.md) | 결과 파일, field catalog, 다운로드, Trame 시각화 |
| 06 | [Polish and Verification](./phase-06-polish-and-verification.md) | UX 정리, 권한/에러 케이스, 테스트 체크리스트 |

## 전체 구현 방향

- `AdminPage3.tsx`는 PFM API 기반 화면으로 만들고 기존 `AdminPage.tsx`, `AdminPage2.tsx`의 Supabase CMS 기능과 섞지 않는다.
- API 호출은 기존 `lib/apiClient.ts`의 `apiRequest`, `authFetch`, `ApiError` 흐름을 사용한다.
- PFM admin 전용 API는 `lib/api/admin.ts` 또는 동등한 helper 모듈에 모은다.
- 운영자는 `admin` role이어야 하며, `401 UNAUTHORIZED`와 `403 FORBIDDEN`은 명확히 구분해 표시한다.
- AdminPage3 진입 시 `GET /api/v1/auth/me`로 현재 계정과 role/status를 확인한다. login, refresh, logout은 기존 인증 흐름을 재사용하고 AdminPage3 전용 API로 새로 만들지 않는다.
- 보호 API 응답의 `X-New-Access-Token` 교체는 기존 `apiRequest` 경로에 맡긴다.
- WebSocket 기능은 우선 admin 콘솔 필수 범위가 아니며, v1에서는 HTTP 기반 조회와 운영 액션을 먼저 완성한다.

## 프로젝트 컨벤션

- 상태 관리는 이미 프로젝트에 포함된 `@tanstack/react-query`를 사용한다. Phase 01에서 `QueryClientProvider`가 없으면 `app/providers.tsx`에 추가한다.
- 서버 상태는 React Query에 둔다. 탭, 선택된 row id, modal open 여부, form draft 같은 UI 상태만 component state로 둔다.
- query key는 `['pfmAdmin', domain, resource, params]` 형태로 고정한다. 예: `['pfmAdmin', 'simulations', 'list', { status, userId, page, size }]`.
- mutation 후 invalidate 범위는 가장 작은 관련 범위로 제한한다. 예: 계정 요청 review는 account requests와 users만, job cancel은 해당 job/detail/events와 부모 simulation만 갱신한다.
- `sync`를 지원하는 job 계열 endpoint는 기본값이 `true`이므로 passive 조회에서도 query param을 생략하지 않는다. 기본 조회와 polling은 명시적으로 `sync=false`를 붙이고, Lab 동기화는 사용자가 누르는 "Sync Lab" 버튼에서만 `sync=true`로 실행한다.
- active job은 `sync=false` 기준 10초 polling을 허용하고 terminal 상태(`completed`, `failed`, `cancelled`)가 되면 즉시 중단한다. 화면에는 마지막 cache refresh 시각과 마지막 Lab sync 시각을 구분해 표시한다.
- 결과 field catalog와 field file list는 비용이 큰 API이므로 자동 polling하지 않는다. 사용자의 명시적 버튼 또는 필터 적용 시에만 호출한다.
- 탭, 필터, pagination, 선택된 `simulationId`/`jobId`/`resultId`는 URL query string에 반영한다. 새로고침과 공유 링크가 같은 화면 상태를 복원해야 한다.
- Next.js App Router 기준으로 route `page.tsx`는 가능한 얇게 유지하고, 상호작용이 많은 AdminPage3 본문은 client component로 둔다.
- 공통 에러 표시는 `ApiError` 기반으로 통일하고, `details`가 있는 오류는 접이식 진단 패널에 원본 JSON을 보존한다.

## 주요 API 범위

- 인증 확인: `GET /api/v1/auth/me`
- 시스템: `GET /api/v1/system/health`, `GET /api/v1/system/ready`
- 계정 요청: `GET /api/v1/admin/account-requests`, `PATCH /api/v1/admin/account-requests/{requestId}`
- 사용자: `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/{userId}`
- 시뮬레이션: `GET /api/v1/admin/simulations`, `GET /api/v1/simulations/{simulationId}`, `GET /api/v1/simulations/{simulationId}/input-preview`
- 작업: `GET /api/v1/simulations/{simulationId}/jobs?sync={true|false}`, `GET /api/v1/jobs/{jobId}?sync={true|false}`, `GET /api/v1/jobs/{jobId}/events?sync={true|false}`, `POST /api/v1/jobs/{jobId}/cancel`
- 결과: `GET /api/v1/simulations/{simulationId}/results`, `GET /api/v1/results/{resultId}`, `GET /api/v1/results/{resultId}/fields`, `GET /api/v1/results/{resultId}/fields/{fieldName}/files`, `GET /api/v1/results/{resultId}/files/{fileId}/download`
- 시각화: `POST /api/v1/results/{resultId}/visualizations`, `GET /api/v1/visualizations/{visualizationId}`, `PATCH /api/v1/visualizations/{visualizationId}`, `DELETE /api/v1/visualizations/{visualizationId}`, `GET /api/v1/visualizations/{visualizationId}/screenshot`
- WebSocket: `WS /api/v1/jobs/{jobId}/monitor/ws`, `WS /api/v1/visualizations/{visualizationId}/ws`는 endpoint는 존재하지만 AdminPage3 v1 범위에서는 구현하지 않는다.

## v1 범위 제외 API

- Public 계정 요청 생성과 로그인/refresh는 기존 사용자 인증 흐름에서 처리한다. AdminPage3는 `GET /api/v1/auth/me`로 현재 관리자 여부만 확인한다.
- chat session 계열 API는 사용자 PFM workflow 기능이므로 AdminPage3 v1에서 직접 연결하지 않는다.
- `POST /api/v1/simulations`, `PATCH /api/v1/simulations/{simulationId}`, `POST /api/v1/simulations/{simulationId}/jobs`는 사용자 워크벤치의 생성/수정/제출 기능이다. AdminPage3 v1은 전체 조회, 상태 확인, 취소, 결과 검증 중심으로 제한한다.
- WebSocket monitor/proxy endpoint는 후속 실시간 운영 phase에서 별도 설계한다.

## 전체 완료 기준

- AdminPage3에서 관리자 권한 사용자가 시스템, 계정, 사용자, 시뮬레이션, 작업, 결과 상태를 확인할 수 있다.
- 실행 중인 작업을 안전하게 취소할 수 있다.
- Lab 또는 visualization upstream 오류의 `details`를 운영자가 읽을 수 있는 형태로 표시한다.
- 결과 field/file 조회는 비용이 큰 API임을 고려해 사용자의 명시적 액션으로 호출한다.
- URL query string으로 주요 화면 상태가 복원된다.
- React Query query key와 invalidate 규칙이 Phase 01 컨벤션대로 적용된다.
- 모든 주요 API 실패 상태가 사용자에게 조용히 묻히지 않고 화면에 표시된다.

