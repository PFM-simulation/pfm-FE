# Phase 02: System and Accounts

## 목표

관리자가 AdminPage3에 진입한 뒤 시스템 상태를 확인하고, 계정 요청을 승인/거절하며, 기존 사용자의 role/status를 운영할 수 있게 한다. 이 phase는 관리자 콘솔의 기본 운영 루프를 완성한다.

## 구현 범위

- 최상위 shell과 `System`, `Requests`, `Users` 탭을 구성한다.
- `/auth/me` 결과가 active admin이 아니면 콘솔 내용을 표시하지 않는다.
- 시스템 health/readiness를 카드로 표시한다.
- 계정 요청 목록을 status와 pagination으로 조회한다.
- pending 계정 요청에 승인/거절 dialog를 제공한다.
- 전체 사용자 목록을 조회하고 role/status 수정 dialog를 제공한다.

## 사용할 API

- `GET /api/v1/auth/me`
- `GET /api/v1/system/health`
- `GET /api/v1/system/ready`
- `GET /api/v1/admin/account-requests?status={status}&page={page}&size={size}`
- `PATCH /api/v1/admin/account-requests/{requestId}`
- `GET /api/v1/admin/users`
- `PATCH /api/v1/admin/users/{userId}`

## UI 구성

- 상단 shell:
  - 제목: `PFM Admin Console`
  - 현재 관리자 이름, loginId, organization 표시
  - 전체 Refresh 버튼
- `System` 탭:
  - Health 카드: overall status, api, ai, lab, storage, timestamp
  - Readiness 카드: ready, ai, lab, storage
  - 자동 polling 없이 수동 refresh 중심
- `Requests` 탭:
  - status filter: all, pending, approved, rejected
  - 목록 column: name, login id, organization, purpose, status, requestedAt, actions
  - pagination: page, size, total 기반 previous/next
  - pending request에만 Approve/Reject 버튼 표시
- 승인 dialog:
  - role select: `user`, `admin`
  - 기본 role은 `user`
- 거절 dialog:
  - reason textarea
  - reason은 optional
- `Users` 탭:
  - 목록 column: name, loginId, organization, role, status, createdAt, actions
  - edit dialog에서 role/status를 select로 수정

## 상태와 에러 처리

- `/auth/me` loading 중에는 전체 화면 spinner를 표시한다.
- `/auth/me` 실패는 로그인 필요 안내로 처리한다.
- active admin이 아니면 권한 필요 안내를 표시한다.
- health/ready 실패는 각 카드 내부 alert로 표시한다.
- account request approve/reject 성공 후 accountRequests와 users query를 invalidate한다.
- account request `409 CONFLICT`는 이미 처리된 요청으로 안내하고 accountRequests를 다시 조회한다.
- user update 성공 후 users query를 invalidate한다.
- 수정 대상이 현재 로그인 관리자일 수 있으므로 `/auth/me`도 invalidate한다.
- user update에서 role/status 중 하나 이상이 없으면 클라이언트에서 저장 버튼을 비활성화하거나 서버 `VALIDATION_ERROR`를 표시한다.

## 완료 조건

- active admin만 AdminPage3에 접근할 수 있다.
- System 탭에서 health와 readiness를 확인할 수 있다.
- 계정 요청을 status별로 조회하고 pending 요청을 승인/거절할 수 있다.
- 승인 후 생성될 role을 선택할 수 있다.
- 전체 사용자 목록을 보고 role/status를 수정할 수 있다.
- 401, 403, 409, 422 에러가 조용히 묻히지 않고 화면에 표시된다.
