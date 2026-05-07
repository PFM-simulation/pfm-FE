# Phase 01: Foundation

## 목표

PFM admin console을 구현하기 위한 API helper, 타입, 공통 에러 처리 기반을 만든다. 이 phase에서는 화면을 완성하지 않고, 이후 phase가 같은 호출 방식과 데이터 타입을 재사용할 수 있게 정리한다.

## 구현 범위

- `lib/api/admin.ts` 또는 동등한 admin API helper 모듈을 추가한다.
- 기존 `lib/apiClient.ts`의 `apiRequest`, `authFetch`, `ApiError`를 그대로 사용한다.
- enum 타입을 API 명세와 동일하게 정의한다.
- admin 전용 응답 타입과 request parameter 타입을 정리한다.
- 파일 다운로드처럼 JSON이 아닌 응답은 `authFetch`를 직접 사용하는 helper로 분리한다.

## 사용할 API

- `GET /api/v1/system/health`
- `GET /api/v1/system/ready`
- `GET /api/v1/admin/account-requests`
- `PATCH /api/v1/admin/account-requests/{requestId}`
- `GET /api/v1/admin/users`
- `PATCH /api/v1/admin/users/{userId}`
- `GET /api/v1/admin/simulations`
- 이후 phase에서 쓸 job/result/visualization 조회 helper의 타입도 같은 파일 또는 도메인별 파일에 둔다.

## 타입 설계

- `AccountRequestStatus`: `pending`, `approved`, `rejected`
- `UserRole`: `user`, `admin`
- `UserStatus`: `active`, `inactive`
- `SimulationStatus`: `draft`, `ready`, `queued`, `running`, `completed`, `failed`
- `JobStatus`: `submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`
- `ResultStatus`: `completed`, `failed`
- `VisualizationStatus`: `created`, `active`, `closed`, `failed`
- `AdminSimulationSummary`는 `owner.userId`, `owner.name`, `lastExecutedAt`을 포함한다.

## 에러 처리

- `ApiError.code`와 `ApiError.status`를 화면에서 직접 사용할 수 있게 유지한다.
- `UNAUTHORIZED`는 로그인 만료 또는 인증 실패로 안내한다.
- `FORBIDDEN`은 관리자 권한 부족 또는 비활성 계정으로 안내한다.
- `UPSTREAM_LAB_ERROR`, `UPSTREAM_REQUEST_ERROR`는 `details`를 접이식 진단 패널에 넘길 수 있게 원본을 보존한다.
- `VALIDATION_ERROR`는 `details.invalidFields`, `details.validationErrors`가 있으면 필드 강조에 사용할 수 있게 보존한다.

## UI 구성

이 phase에서는 UI를 만들지 않는다. 단, 이후 `AdminPage3.tsx`에서 사용할 수 있도록 helper 함수 이름과 반환 타입을 명확히 한다.

권장 helper 이름:

- `getSystemHealth()`
- `getSystemReady()`
- `listAdminAccountRequests(params)`
- `reviewAccountRequest(requestId, body)`
- `listAdminUsers()`
- `updateAdminUser(userId, body)`
- `listAdminSimulations(params)`

## 완료 기준

- TypeScript에서 admin API helper가 import 가능한 상태다.
- 모든 helper가 `/api/v1` 전체 경로를 정확히 사용한다.
- protected endpoint는 기존 token refresh 흐름을 탄다.
- JSON API와 binary/download API 호출 방식이 분리되어 있다.
- API 명세의 enum과 응답 필드명이 camelCase 그대로 반영되어 있다.

