# Phase 01: Foundation

## 목표

PFM admin console을 구현하기 위한 API helper, 타입, 공통 에러 처리 기반을 만든다. 이 phase에서는 화면을 완성하지 않고, 이후 phase가 같은 호출 방식과 데이터 타입을 재사용할 수 있게 정리한다.

## 구현 범위

- `lib/api/admin.ts` 또는 동등한 admin API helper 모듈을 추가한다.
- 기존 `lib/apiClient.ts`의 `apiRequest`, `authFetch`, `ApiError`를 그대로 사용한다.
- `@tanstack/react-query` 기반 서버 상태 관리 규칙을 추가한다.
- `QueryClientProvider`가 아직 없으면 `app/providers.tsx`에 추가한다.
- enum 타입을 API 명세와 동일하게 정의한다.
- admin 전용 응답 타입과 request parameter 타입을 정리한다.
- 파일 다운로드처럼 JSON이 아닌 응답은 `authFetch`를 직접 사용하는 helper로 분리한다.

## 사용할 API

- `GET /api/v1/auth/me`
- `GET /api/v1/system/health`
- `GET /api/v1/system/ready`
- `GET /api/v1/admin/account-requests`
- `PATCH /api/v1/admin/account-requests/{requestId}`
- `GET /api/v1/admin/users`
- `PATCH /api/v1/admin/users/{userId}`
- `GET /api/v1/admin/simulations`
- 이후 phase에서 쓸 job/result/visualization 조회 helper의 타입도 같은 파일 또는 도메인별 파일에 둔다.
- job 계열 조회 helper는 `sync` 기본값에 의존하지 않고 항상 query param을 명시한다.

## 타입 설계

- `AccountRequestStatus`: `pending`, `approved`, `rejected`
- `UserRole`: `user`, `admin`
- `UserStatus`: `active`, `inactive`
- `SimulationStatus`: `draft`, `ready`, `queued`, `running`, `completed`, `failed`
- `JobStatus`: `submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`
- `ResultStatus`: `completed`, `failed`
- `VisualizationStatus`: `created`, `active`, `closed`, `failed`
- `AdminSimulationSummary`는 `owner.userId`, `owner.name`, `lastExecutedAt`을 포함한다.

## React Query 규칙

- query key root는 항상 `['pfmAdmin']`으로 시작한다.
- list query는 필터와 pagination 값을 key에 포함한다.
- detail query는 resource id와 `sync` 옵션을 key에 포함한다.
- mutation은 성공 후 관련 query만 invalidate한다.
- `refetchOnWindowFocus`는 admin console에서 기본 `false`로 둔다. 운영자가 명시적으로 새로고침하거나 active job cache polling이 동작할 때만 갱신한다.
- 기본 `staleTime`은 30초로 둔다. system health/ready는 15초, active job cache polling은 10초로 둔다.
- `sync=true` query는 `enabled: false`로 두고 버튼 클릭 시 `refetch()`로만 실행한다.
- `GET /simulations/{simulationId}/jobs`, `GET /jobs/{jobId}`, `GET /jobs/{jobId}/events`는 API 기본값이 `sync=true`이므로 helper에서 `sync`를 필수 옵션으로 받는다.

권장 query key:

- `['pfmAdmin', 'system', 'health']`
- `['pfmAdmin', 'system', 'ready']`
- `['pfmAdmin', 'auth', 'me']`
- `['pfmAdmin', 'accountRequests', 'list', { status, page, size }]`
- `['pfmAdmin', 'users', 'list']`
- `['pfmAdmin', 'simulations', 'list', { status, userId, page, size }]`
- `['pfmAdmin', 'simulations', 'detail', simulationId]`
- `['pfmAdmin', 'jobs', 'list', simulationId, { sync }]`
- `['pfmAdmin', 'jobs', 'detail', jobId, { sync }]`
- `['pfmAdmin', 'jobs', 'events', jobId, { sync }]`
- `['pfmAdmin', 'results', 'detail', resultId]`
- `['pfmAdmin', 'results', 'fieldFiles', resultId, fieldName, params]`

## URL 상태 규칙

- URL query string에 `tab`, `status`, `userId`, `page`, `size`, `simulationId`, `jobId`, `resultId`를 반영한다.
- 필터 변경 시 `page`는 `1`로 되돌린다.
- 선택된 resource id가 URL에 있지만 API가 `404`를 반환하면 id query를 제거하고 toast로 안내한다.
- modal 내부의 임시 입력값은 URL에 넣지 않는다.

## 에러 처리

- `ApiError.code`와 `ApiError.status`를 화면에서 직접 사용할 수 있게 유지한다.
- `UNAUTHORIZED`는 로그인 만료 또는 인증 실패로 안내한다.
- `FORBIDDEN`은 관리자 권한 부족 또는 비활성 계정으로 안내한다.
- `UPSTREAM_LAB_ERROR`, `UPSTREAM_REQUEST_ERROR`는 `details`를 접이식 진단 패널에 넘길 수 있게 원본을 보존한다.
- `VALIDATION_ERROR`는 `details.invalidFields`, `details.validationErrors`가 있으면 필드 강조에 사용할 수 있게 보존한다.
- 공통 진단 패널은 `status`, `code`, `message`, `details`, `retryable`, `actionGuide`를 표시할 수 있어야 한다.

## UI 구성

이 phase에서는 UI를 만들지 않는다. 단, 이후 `AdminPage3.tsx`에서 사용할 수 있도록 helper 함수 이름과 반환 타입을 명확히 한다.

권장 helper 이름:

- `getCurrentAccount()`
- `getSystemHealth()`
- `getSystemReady()`
- `listAdminAccountRequests(params)`
- `reviewAccountRequest(requestId, body)`
- `listAdminUsers()`
- `updateAdminUser(userId, body)`
- `listAdminSimulations(params)`
- `listSimulationJobs(simulationId, { sync })`
- `getJob(jobId, { sync })`
- `listJobEvents(jobId, { sync })`
- `downloadResultFile(resultId, fileId)`
- `buildAdminQueryKeys`

## 완료 기준

- TypeScript에서 admin API helper가 import 가능한 상태다.
- React Query provider와 query key factory가 준비되어 있다.
- 모든 helper가 `/api/v1` 전체 경로를 정확히 사용한다.
- protected endpoint는 기존 token refresh 흐름을 탄다.
- JSON API와 binary/download API 호출 방식이 분리되어 있다.
- job 계열 조회 helper가 `sync` query param을 항상 명시한다.
- API 명세의 enum과 응답 필드명이 camelCase 그대로 반영되어 있다.
- URL query string과 component state의 책임 경계가 문서대로 반영되어 있다.

