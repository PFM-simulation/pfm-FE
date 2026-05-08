# Phase 02: System and Accounts

## 목표

AdminPage3의 첫 운영 범위를 만든다. 관리자는 시스템 준비 상태를 보고, 계정 생성 요청을 승인 또는 거절하며, 기존 사용자의 role/status를 수정할 수 있어야 한다.

## 구현 범위

- AdminPage3 기본 레이아웃을 만든다.
- 상단 운영 상태 영역을 추가한다.
- 계정 요청 관리 탭을 추가한다.
- 사용자 관리 탭을 추가한다.
- 관리자 권한 부족, 인증 만료, 비활성 계정 상태를 명확히 안내한다.

## 사용할 API

- `GET /api/v1/auth/me`
- `GET /api/v1/system/health`
- `GET /api/v1/system/ready`
- `GET /api/v1/admin/account-requests?status={status}&page={page}&size={size}`
- `PATCH /api/v1/admin/account-requests/{requestId}`
- `GET /api/v1/admin/users`
- `PATCH /api/v1/admin/users/{userId}`

## UI 구성

- 상단 요약:
  - 전체 status 또는 ready badge
  - `api`, `ai`, `lab`, `storage` 상태 카드
  - 마지막 갱신 시간
  - 수동 새로고침 버튼
- 계정 요청:
  - `pending`, `approved`, `rejected` 필터
  - 이름, login userId, organization, purpose, status, requestedAt 표시
  - `pending` 요청에만 approve/reject 액션 표시
  - 승인 modal에서 role 선택 기본값은 `user`
  - 거절 modal에서 reason 입력
- 사용자 관리:
  - loginId, name, organization, role, status, createdAt 표시
  - role 변경 select
  - status 변경 select
  - 변경 전 확인 dialog

## 상태와 에러 처리

- AdminPage3 진입 시 `GET /api/v1/auth/me`로 현재 계정이 `role=admin`, `status=active`인지 확인한다.
- health와 ready는 독립적으로 로딩하고, 하나가 실패해도 다른 영역은 표시한다.
- `403 FORBIDDEN`이면 화면 전체에 관리자 권한이 필요하다는 안내를 표시한다.
- 계정 승인 중 `409 CONFLICT`가 오면 이미 처리된 요청으로 표시하고 목록을 새로고침한다.
- 사용자 수정에서 `400` 또는 `VALIDATION_ERROR`가 오면 role/status 중 하나 이상 필요하다는 메시지를 표시한다.
- 성공 후에는 관련 목록을 다시 조회한다.

## 완료 기준

- 관리자가 시스템 상태와 준비 상태를 한 화면에서 확인할 수 있다.
- 현재 계정의 admin 권한과 active 상태를 확인한 뒤 화면을 렌더링한다.
- pending 계정 요청을 승인하고 생성 role을 지정할 수 있다.
- pending 계정 요청을 거절하고 reason을 보낼 수 있다.
- 전체 사용자 목록을 보고 role/status를 수정할 수 있다.
- 모든 mutation 성공 후 화면 데이터가 최신 상태로 갱신된다.

