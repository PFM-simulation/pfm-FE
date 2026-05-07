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
- 보호 API 응답의 `X-New-Access-Token` 교체는 기존 `apiRequest` 경로에 맡긴다.
- WebSocket 기능은 우선 admin 콘솔 필수 범위가 아니며, v1에서는 HTTP 기반 조회와 운영 액션을 먼저 완성한다.

## 주요 API 범위

- 시스템: `GET /api/v1/system/health`, `GET /api/v1/system/ready`
- 계정 요청: `GET /api/v1/admin/account-requests`, `PATCH /api/v1/admin/account-requests/{requestId}`
- 사용자: `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/{userId}`
- 시뮬레이션: `GET /api/v1/admin/simulations`, `GET /api/v1/simulations/{simulationId}`, `GET /api/v1/simulations/{simulationId}/input-preview`
- 작업: `GET /api/v1/simulations/{simulationId}/jobs`, `GET /api/v1/jobs/{jobId}`, `POST /api/v1/jobs/{jobId}/cancel`, `GET /api/v1/jobs/{jobId}/events`
- 결과: `GET /api/v1/simulations/{simulationId}/results`, `GET /api/v1/results/{resultId}`, `GET /api/v1/results/{resultId}/fields`, `GET /api/v1/results/{resultId}/fields/{fieldName}/files`, `GET /api/v1/results/{resultId}/files/{fileId}/download`
- 시각화: `POST /api/v1/results/{resultId}/visualizations`, `GET /api/v1/visualizations/{visualizationId}`, `PATCH /api/v1/visualizations/{visualizationId}`, `DELETE /api/v1/visualizations/{visualizationId}`, `GET /api/v1/visualizations/{visualizationId}/screenshot`

## 전체 완료 기준

- AdminPage3에서 관리자 권한 사용자가 시스템, 계정, 사용자, 시뮬레이션, 작업, 결과 상태를 확인할 수 있다.
- 실행 중인 작업을 안전하게 취소할 수 있다.
- Lab 또는 visualization upstream 오류의 `details`를 운영자가 읽을 수 있는 형태로 표시한다.
- 결과 field/file 조회는 비용이 큰 API임을 고려해 사용자의 명시적 액션으로 호출한다.
- 모든 주요 API 실패 상태가 사용자에게 조용히 묻히지 않고 화면에 표시된다.

