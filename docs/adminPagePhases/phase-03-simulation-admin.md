# Phase 03: Simulation Admin

## 목표

관리자가 전체 PFM 시뮬레이션을 운영 관점에서 조회하고, 상태와 소유자 기준으로 필터링하며, 선택한 시뮬레이션의 상세 정보와 input preview를 확인할 수 있게 한다.

이 phase는 read-only 운영 화면을 만드는 단계다. 시뮬레이션 생성, 파라미터 수정, 실행 제출은 일반 워크벤치 기능으로 남긴다.

## 구현 범위

- `Simulations` 탭을 AdminPage3 콘솔에 추가한다.
- 관리자 전체 시뮬레이션 목록을 `/admin/simulations`로 조회한다.
- status 필터와 owner userId 검색 필터를 제공한다.
- page/size controls를 제공한다.
- 선택한 simulation은 오른쪽 split panel 또는 drawer에 표시한다.
- simulation detail은 운영자가 디버깅에 필요한 원본성 정보를 최대한 보존해 보여준다.
- input preview는 실행 가능 상태일 때 우선 노출하고, 사용자가 버튼을 눌렀을 때만 호출한다.
- Phase 04/05에서 붙을 Jobs, Results 영역의 anchor 또는 placeholder를 마련한다.

## 사용할 API

- `GET /api/v1/admin/simulations?status={status}&userId={userId}&page={page}&size={size}`
- `GET /api/v1/simulations/{simulationId}`
- `GET /api/v1/simulations/{simulationId}/input-preview`

## API Helper

- `listAdminSimulations(params)`:
  - `status`가 `all`이면 query에 넣지 않는다.
  - `userId`가 빈 문자열이면 query에 넣지 않는다.
  - `page`, `size`는 항상 명시한다.
- `getSimulationDetail(simulationId)`:
  - path segment는 `encodeURIComponent`를 적용한다.
- `getSimulationInputPreview(simulationId)`:
  - 수동 버튼 액션에서만 호출한다.

## UI 구성

- 목록 컬럼:
  - `title`
  - `owner.name`
  - `owner.userId`
  - `status`
  - `createdAt`
  - `lastExecutedAt`
- 필터:
  - status: `all`, `draft`, `ready`, `queued`, `running`, `completed`, `failed`
  - owner userId: UUID 문자열 검색 입력
  - size: 기본 `20`, 최대 `100`
- 페이지:
  - `Previous`, `Next`
  - 현재 page 표시
  - `/admin/simulations` 응답에는 `total`이 없으므로 총 페이지 수를 표시하지 않는다.
- 상세 패널:
  - `simulationId`, `title`, `status`, `chatSessionId`
  - `simulationType`, `alloySystem`
  - `composition`, `parameters`는 접을 수 있는 JSON/pre block으로 표시
  - `isExecutable`, `missingFields`
  - input preview 버튼, `filename`, `summary`, `generatedAt`, `content`

## URL 상태 규칙

- `tab=simulations`를 사용한다.
- `status`, `ownerUserId`, `page`, `size`, `simulationId`를 URL query에 반영한다.
- status 또는 owner userId가 바뀌면 page를 `1`로 초기화한다.
- 선택한 simulation row는 `simulationId` query와 동기화한다.
- URL의 `simulationId`가 `404 NOT_FOUND`이면 query에서 제거하고 toast로 안내한다.

## Pagination Fallback

- `items.length === size`일 때만 `Next`를 활성화한다.
- 다음 page 요청 결과가 빈 배열이면 직전 page로 되돌리고 "더 이상 시뮬레이션이 없습니다." toast를 표시한다.
- 이 fallback은 백엔드가 `total` 또는 `hasNext`를 제공할 때 제거할 수 있다.
- 백엔드 개선 후보:
  - `/admin/simulations` 응답에 `page`, `size`, `total` 추가
  - 또는 `hasNext` 추가

## 상태와 에러 처리

- 목록 loading, empty, filtered empty 상태를 분리한다.
- `401 UNAUTHORIZED`: 로그인 또는 세션 만료 안내
- `403 FORBIDDEN`: 관리자 권한 또는 리소스 접근 권한 없음 안내
- `404 NOT_FOUND`: 선택 id 제거 후 목록 유지
- input preview `409 CONFLICT`: "아직 실행 가능한 상태가 아닙니다."로 표시
- `UPSTREAM_REQUEST_ERROR` 또는 네트워크 실패는 공통 에러 패널로 표시한다.

## 완료 조건

- 관리자가 전체 시뮬레이션 목록을 조회할 수 있다.
- status와 owner userId 필터가 API query와 URL query에 반영된다.
- page/size 상태가 URL에서 복원된다.
- `/admin/simulations`의 total 없는 pagination fallback이 동작한다.
- 선택한 simulation detail이 URL `simulationId`로 복원된다.
- 실행 가능한 simulation에서 input preview를 수동 조회할 수 있다.
- Phase 04/05에서 Jobs와 Results 영역을 붙일 위치가 준비되어 있다.
