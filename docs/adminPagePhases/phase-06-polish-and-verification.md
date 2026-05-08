# Phase 06: Polish and Verification

## 목표

AdminPage3를 운영자가 반복적으로 쓰기 좋은 화면으로 다듬고, 권한/에러/성능/회귀 테스트 시나리오를 점검한다.

## 구현 범위

- 탭 구조, 필터, 상세 패널, loading state, empty state를 일관되게 정리한다.
- mutation 액션에는 확인 dialog와 성공/실패 toast를 적용한다.
- upstream error details를 모든 관련 API에서 같은 컴포넌트로 표시한다.
- 비용이 큰 API 호출은 명시적 액션 중심으로 유지한다.
- 자동화 테스트를 추가해 API helper, query key, 에러 details 표시, 핵심 운영 흐름을 보호한다.
- 수동 테스트 체크리스트를 완료한다.

## UX 정리

- AdminPage3 첫 화면은 운영 상태와 pending account requests를 우선 보여준다.
- status badge 색상은 도메인별 enum에 맞춰 일관되게 사용한다.
- 긴 UUID는 monospace와 copy 버튼을 함께 제공한다.
- 긴 JSON details, parameters, composition은 접이식 pre block으로 표시한다.
- destructive action은 cancel job, close visualization, user inactive 변경에만 사용한다.
- empty state는 "데이터 없음"과 "필터 결과 없음"을 구분한다.

## 권한과 에러 시나리오

- access token 없음: 로그인 필요 메시지 표시
- refresh 실패: 세션 만료 메시지 표시
- 일반 user 접근: 관리자 권한 필요 메시지 표시
- inactive 계정: 비활성 계정 메시지 표시
- `NOT_FOUND`: 이미 삭제되었거나 접근할 수 없는 리소스로 안내
- `CONFLICT`: 현재 상태에서 허용되지 않는 작업으로 안내
- `VALIDATION_ERROR`: 검증 실패 필드와 reason 표시
- `UPSTREAM_LAB_ERROR`: operation, failureCategory, actionGuide 표시
- `UPSTREAM_REQUEST_ERROR`: 결과 동기화 또는 다운로드 실패로 안내

## 테스트 시나리오

### 자동화 테스트

- Vitest unit:
  - admin API query builder가 endpoint와 query string을 정확히 만든다.
  - job list/detail/events helper가 `sync` query param을 생략하지 않는다.
  - query key factory가 필터와 pagination 값을 안정적으로 포함한다.
  - mutation별 invalidate 대상이 문서화된 범위를 벗어나지 않는다.
  - `ApiError.details` guard가 upstream diagnostic JSON을 보존한다.
  - download helper가 `Content-Disposition`, `Content-Type`, blob fallback을 처리한다.
- Component test:
  - 공통 error/diagnostic panel이 `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `UPSTREAM_LAB_ERROR`를 다르게 표시한다.
  - `/admin/simulations` 빈 페이지 fallback이 직전 page로 되돌아간다.
- Playwright E2E:
  - 프로젝트에 Playwright가 없으면 Phase 06에서 dev dependency로 추가한다.
  - mock API 기준으로 admin login 후 system/account/simulation 탭 이동이 동작한다.
  - running job 상세에서 cache polling, manual Sync Lab, cancel confirmation 흐름이 동작한다.
  - result detail에서 field list 수동 조회와 file download 버튼이 동작한다.

### 수동 테스트

- 시스템 상태:
  - health와 ready를 정상 조회한다.
  - health만 실패해도 ready 영역은 유지된다.
- 계정 요청:
  - pending 목록을 조회한다.
  - user role로 승인한다.
  - admin role로 승인한다.
  - reason을 포함해 거절한다.
  - 이미 처리된 요청의 `409 CONFLICT`를 표시한다.
- 사용자:
  - 전체 목록을 조회한다.
  - role을 user에서 admin으로 변경한다.
  - status를 active에서 inactive로 변경한다.
  - role/status가 모두 없는 요청을 보내지 않는다.
- 시뮬레이션:
  - status 필터가 query에 반영된다.
  - owner userId 필터가 query에 반영된다.
  - 필터, page, 선택된 simulationId가 URL query string에서 복원된다.
  - 빈 다음 페이지 응답 시 직전 page로 되돌아간다.
  - 상세 조회와 input preview 조회가 동작한다.
  - input preview의 `409 CONFLICT`를 표시한다.
- Job:
  - sync=true 상세 조회가 동작한다.
  - sync=false cache-only 조회가 동작한다.
  - job list와 events 조회도 sync query param을 명시한다.
  - active job cache polling이 terminal 상태에서 중단된다.
  - sync=true가 자동 반복 호출되지 않는다.
  - 이벤트 목록을 시간순으로 표시한다.
  - running job cancel 성공 후 목록을 갱신한다.
  - cancel 실패의 upstream details를 표시한다.
- 결과:
  - 결과 목록과 상세 summary를 조회한다.
  - field 목록을 수동으로 조회한다.
  - field file list pagination과 timestep filter가 동작한다.
  - fromTimestep이 toTimestep보다 큰 경우 오류를 표시한다.
  - 파일 다운로드가 attachment로 동작하고 filename/content-type이 보존된다.
- 시각화:
  - visualization session을 생성한다.
  - viewerUrl을 표시한다.
  - 허용되지 않은 viewerUrl은 iframe에 렌더링하지 않는다.
  - field, colormap, viewAngle, timestep 제어가 동작한다.
  - screenshot png 요청이 동작한다.
  - visualization close가 동작한다.
  - active visualization이 있는 상태에서 detail drawer를 닫을 때 close 확인 UX가 동작한다.

## 완료 기준

- 모든 phase의 핵심 사용자 흐름이 수동 테스트로 확인된다.
- 운영자가 API 실패 원인을 화면에서 파악할 수 있다.
- 비용이 큰 결과 catalog API가 자동 polling되지 않는다.
- React Query key/invalidate/polling 규칙이 README와 Phase 01 기준을 따른다.
- URL query string으로 주요 화면 상태가 복원된다.
- Vitest unit/component 테스트와 Playwright 핵심 E2E가 통과한다.
- TypeScript build와 lint가 통과한다.
- AdminPage3가 기존 CMS admin page와 기능적으로 분리되어 있다.

