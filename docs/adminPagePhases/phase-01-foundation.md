# Phase 01: Foundation

## 목표

AdminPage3가 커져도 무너지지 않도록 API helper, 타입, React Query, URL 상태, 공통 에러 처리, 다운로드 처리의 기반을 먼저 만든다. 이 phase는 화면 기능을 많이 늘리기보다 이후 phase가 같은 규칙으로 붙을 수 있는 바닥을 고정한다.

## 구현 범위

- `lib/api/admin.ts` 또는 동등한 PFM admin API helper 모듈을 둔다.
- AdminPage3 진입 권한 확인을 위해 `GET /api/v1/auth/me` helper를 제공한다.
- system, account request, users, simulations, jobs, results, visualizations에 필요한 타입과 query key를 정의한다.
- JSON API는 `apiRequest`, attachment/screenshot 다운로드는 `authFetch` 기반 helper를 사용한다.
- `QueryClientProvider`가 없으면 app provider 계층에 추가한다.
- `ApiError` 기반 공통 표시 유틸을 AdminPage3에서 재사용할 수 있게 정리한다.

## 사용할 API

- `GET /api/v1/auth/me`
- `GET /api/v1/system/health`
- `GET /api/v1/system/ready`
- `GET /api/v1/admin/account-requests`
- `PATCH /api/v1/admin/account-requests/{requestId}`
- `GET /api/v1/admin/users`
- `PATCH /api/v1/admin/users/{userId}`
- `GET /api/v1/admin/simulations`
- `GET /api/v1/simulations/{simulationId}`
- `GET /api/v1/simulations/{simulationId}/input-preview`
- `GET /api/v1/simulations/{simulationId}/jobs?sync={true|false}`
- `GET /api/v1/jobs/{jobId}?sync={true|false}`
- `GET /api/v1/jobs/{jobId}/events?sync={true|false}`
- `POST /api/v1/jobs/{jobId}/cancel`
- `GET /api/v1/simulations/{simulationId}/results`
- `GET /api/v1/results/{resultId}`
- `GET /api/v1/results/{resultId}/fields`
- `GET /api/v1/results/{resultId}/fields/{fieldName}/files`
- `GET /api/v1/results/{resultId}/files/{fileId}/download`
- `POST /api/v1/results/{resultId}/visualizations`
- `GET /api/v1/visualizations/{visualizationId}`
- `PATCH /api/v1/visualizations/{visualizationId}`
- `DELETE /api/v1/visualizations/{visualizationId}`
- `GET /api/v1/visualizations/{visualizationId}/screenshot`

## 타입과 helper

- enum type:
  - `AccountRequestStatus`: `pending`, `approved`, `rejected`
  - `UserRole`: `user`, `admin`
  - `UserStatus`: `active`, `inactive`
  - `SimulationStatus`: `draft`, `ready`, `queued`, `running`, `completed`, `failed`
  - `JobStatus`: `submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`
  - `ResultStatus`: `completed`, `failed`
  - `ResultFileType`: `input`, `output`, `log`, `metadata`, `image`, `other`
  - `VisualizationStatus`: `created`, `active`, `closed`, `failed`
- list helper는 query object를 받아 빈 값은 query string에서 제거한다.
- path parameter는 모두 `encodeURIComponent`로 인코딩한다.
- job list/detail/events helper는 `sync`를 필수 옵션으로 받아 query string에 항상 포함한다.
- result download와 visualization screenshot은 `Blob`, `filename`, `contentType`을 반환한다.
- `Content-Disposition`에서 filename을 추출하고 없으면 API 응답의 파일명 또는 안전한 fallback을 사용한다.

## React Query 규칙

- query key root는 `['pfmAdmin']`.
- 권장 key 형태:
  - `['pfmAdmin', 'auth', 'me']`
  - `['pfmAdmin', 'system', 'health']`
  - `['pfmAdmin', 'accountRequests', 'list', params]`
  - `['pfmAdmin', 'users', 'list']`
  - `['pfmAdmin', 'simulations', 'list', params]`
  - `['pfmAdmin', 'simulations', 'detail', simulationId]`
  - `['pfmAdmin', 'jobs', 'detail', jobId, { sync }]`
  - `['pfmAdmin', 'results', 'fieldFiles', resultId, fieldName, params]`
  - `['pfmAdmin', 'visualizations', 'detail', visualizationId]`
- mutation 후 invalidate는 영향 범위를 좁힌다.
- 전체 refresh 버튼은 현재 탭과 연결된 주요 query를 refetch한다.

## URL 상태 규칙

- URL query에 반영할 값:
  - `tab`
  - `status`
  - `ownerUserId`
  - `page`
  - `size`
  - `simulationId`
  - `jobId`
  - `resultId`
  - `visualizationId`
- 필터가 바뀌면 `page=1`로 초기화한다.
- 선택된 resource id가 URL에 있지만 API가 `404`를 반환하면 id query를 제거하고 toast로 안내한다.
- modal/dialog 내부의 임시 입력값은 URL에 넣지 않는다.

## 상태와 에러 처리

- `401 UNAUTHORIZED`: PFM 로그인 필요 안내와 로그인 화면 이동 버튼 표시.
- `403 FORBIDDEN`: active admin 계정 필요 안내.
- `404 NOT_FOUND`: 선택 id 제거, 목록 기준으로 복귀.
- `409 CONFLICT`: 현재 상태에서 액션 불가 메시지 표시.
- `VALIDATION_ERROR`: 사용자 입력 또는 timestep 범위 오류로 표시하고 `details.validationErrors`를 보존.
- `UPSTREAM_LAB_ERROR`, `UPSTREAM_REQUEST_ERROR`: 운영 진단 패널에 `operation`, `upstreamStatus`, `retryable`, `configuredLabServerMode`, `failureCategory`, `actionGuide` 등 표시.

## 완료 조건

- AdminPage3에서 `GET /auth/me`를 통해 active admin 여부를 판별할 수 있다.
- PFM admin API helper와 타입이 phase 02~05 구현에 필요한 endpoint를 포괄한다.
- React Query Provider와 query key 규칙이 적용되어 있다.
- job helper는 `sync` query를 생략하지 않는다.
- 다운로드 helper가 JSON API helper와 분리되어 있다.
- URL query와 공통 에러 처리 규칙이 문서와 코드에 반영되어 있다.
- helper 단위 테스트가 query string, path encoding, query key, blob 다운로드를 검증한다.
