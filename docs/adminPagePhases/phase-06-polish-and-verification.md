# Phase 06: Polish and Verification

## 목표

AdminPage3 PFM 운영 콘솔을 반복 사용 가능한 운영 도구로 다듬고, API helper, query key, URL 복원, 권한, 오류, 비용이 큰 API 호출 정책을 테스트로 고정한다.

## 구현 범위

- 전체 UI polish
- loading, empty, filtered empty, error 상태 정리
- 공통 status badge와 diagnostics panel 정리
- URL query 복원 검증
- 접근 권한과 세션 만료 UX 정리
- 비용이 큰 sync/catalog API가 자동 반복 호출되지 않도록 보호
- unit/type/UI/E2E 테스트 추가 또는 갱신

## UX 정리

- Shell:
  - 콘솔 제목
  - 로그인 관리자 정보
  - 전체 새로고침 버튼
  - 접근 차단 안내
- 탭:
  - `System`
  - `Requests`
  - `Users`
  - `Simulations`
- Simulation detail 내부:
  - `Jobs`
  - `Results`
  - `Visualization`
- 긴 UUID는 monospace와 copy 버튼을 제공한다.
- JSON 형태의 `composition`, `parameters`, `details`는 접을 수 있는 pre block으로 표시한다.
- destructive action은 확인 dialog를 사용한다.
- status badge 색상은 domain enum 기준으로 일관되게 유지한다.
- text overflow, table horizontal scroll, mobile width에서 레이아웃이 깨지지 않게 한다.

## 권한과 에러 시나리오

- `GET /auth/me` 실패:
  - 로그인 필요 또는 세션 만료 안내
- `role !== "admin"`:
  - 관리자 권한 필요 안내
- `status !== "active"`:
  - 비활성 계정 안내
- `UNAUTHORIZED`:
  - 재로그인 또는 토큰 갱신 실패 안내
- `FORBIDDEN`:
  - 권한 부족 안내
- `NOT_FOUND`:
  - 선택 id query 제거 후 목록 유지
- `CONFLICT`:
  - 현재 상태에서 수행할 수 없는 요청으로 안내
- `VALIDATION_ERROR`:
  - field, reason, message, actual, minimum, maximum을 가능한 범위에서 표시
- `UPSTREAM_LAB_ERROR`:
  - operation, upstreamStatus, retryable, configuredLabServerMode, failureCategory, actionGuide 표시
- `UPSTREAM_REQUEST_ERROR`:
  - 결과 동기화 또는 다운로드 실패로 안내

## Unit Test Plan

- API query builder:
  - account requests status/page/size 직렬화
  - admin simulations status/userId/page/size 직렬화
  - job list/detail/events가 `sync` query를 항상 포함
  - field file list가 `page`, `size`, `timestep`, `fromTimestep`, `toTimestep`을 정확히 직렬화
- path encoding:
  - `simulationId`, `jobId`, `resultId`, `fieldName`, `fileId`, `visualizationId` path segment encoding
- query key:
  - root는 `['pfmAdmin']`
  - id, filter, page, size, sync 옵션이 key에 포함
- error formatter:
  - `UPSTREAM_LAB_ERROR` details 보존
  - `VALIDATION_ERROR` invalidFields와 validationErrors 표시
  - `CONFLICT` 사용자 메시지 fallback
- download helper:
  - blob 반환
  - filename 추출
  - contentType 보존
  - filename header가 없을 때 fallback 적용

## Type/Static Check

- `npx tsc --noEmit --pretty false`
- 기존 admin helper test 실행
- lint script가 있다면 AdminPage3 관련 파일을 대상으로 실행한다.

## UI/E2E Test Plan

- admin이 아니면 콘솔 접근 차단
- inactive 계정이면 콘솔 접근 차단
- system health/ready 표시
- pending account request approve 성공 후 requests/users 갱신
- pending account request reject 성공 후 requests 갱신
- 이미 처리된 request `409 CONFLICT` 표시와 목록 재조회
- user role/status 수정 후 users 갱신
- 현재 로그인 관리자 본인 수정 시 `/auth/me` 재조회
- simulation status/owner/page/detail URL 복원
- `/admin/simulations` 빈 다음 페이지 fallback
- simulation `404` 선택 id 제거
- input preview `409 CONFLICT` 표시
- job `Cache Refresh`는 `sync=false` 호출
- job `Sync Lab`은 `sync=true` 호출
- active job polling은 `sync=false`로만 동작
- terminal job에서 polling 중단
- job cancel 성공 후 관련 query invalidate
- result field list는 수동 버튼 전에는 호출하지 않음
- result field file list는 수동 버튼 전에는 호출하지 않음
- field file path segment encode 검증
- download attachment filename/contentType 보존
- visualization 생성, 조회, 제어, screenshot, close
- unsafe viewerUrl iframe 차단과 새 창 fallback

## 운영 체크리스트

- `X-New-Access-Token` header가 오면 저장된 access token을 교체한다.
- WebSocket 기반 job monitor와 visualization control은 v1 UI 범위에서 제외한다.
- public account request, chat, user simulation create/patch/submit 기능은 AdminPage3에 넣지 않는다.
- 자동 polling은 active job cache-only polling으로 제한한다.
- result field/file catalog는 자동 polling하지 않는다.
- `sync=true` Lab 호출은 명시 버튼 액션으로만 수행한다.
- `/admin/simulations` pagination metadata 부재는 백엔드 개선 후보로 문서화한다.

## 완료 조건

- 모든 phase의 핵심 사용자 흐름이 수동 또는 자동 테스트로 확인된다.
- AdminPage3가 기존 CMS admin 기능과 분리된 PFM 운영 콘솔로 동작한다.
- 주요 화면 상태가 URL query로 복원된다.
- expensive API 호출 정책이 테스트 또는 코드 구조로 보호된다.
- 운영자가 upstream 오류 원인과 조치 가이드를 화면에서 확인할 수 있다.
- TypeScript check와 관련 테스트가 통과한다.
