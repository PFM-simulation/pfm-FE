# Phase 03: Simulation Admin

## 목표

관리자가 전체 PFM 시뮬레이션을 조회하고, 상태와 소유자 기준으로 필터링하며, 특정 시뮬레이션의 상세 정보와 연결 작업/결과의 입구를 확인할 수 있게 한다.

## 구현 범위

- 시뮬레이션 관리 탭을 추가한다.
- 전체 시뮬레이션 목록을 관리자 API로 조회한다.
- 상태 필터와 owner userId 검색 필터를 제공한다.
- 선택한 시뮬레이션의 상세 패널 또는 drawer를 제공한다.
- 상세 패널에서 입력 미리보기, 작업 목록, 결과 목록으로 이어지는 버튼을 제공한다.
- AdminPage3 v1의 시뮬레이션 상세는 read-only로 유지한다. 시뮬레이션 생성, 파라미터 수정, 실행 제출은 사용자 워크벤치 범위다.

## 사용할 API

- `GET /api/v1/admin/simulations?status={status}&userId={userId}&page={page}&size={size}`
- `GET /api/v1/simulations/{simulationId}`
- `GET /api/v1/simulations/{simulationId}/input-preview`
- `GET /api/v1/simulations/{simulationId}/jobs?sync=false`
- `GET /api/v1/simulations/{simulationId}/results`

## UI 구성

- 목록:
  - title, owner.name, owner.userId, status, createdAt, lastExecutedAt 표시
  - status badge 색상은 simulation enum 기준으로 고정한다.
  - status filter는 전체, draft, ready, queued, running, completed, failed를 제공한다.
  - owner userId input은 정확한 UUID 검색용으로 둔다.
  - page/size controls를 둔다.
- 상세 패널:
  - simulationId, title, status, chatSessionId 표시
  - simulationType, alloySystem, composition, parameters 표시
  - isExecutable, missingFields 표시
  - input preview 보기 버튼
  - jobs/results 섹션으로 이동 또는 펼침 버튼

## 상태와 에러 처리

- `/admin/simulations` 응답은 명세상 page metadata를 포함하지 않는다. UI는 요청 page/size를 자체 상태로 유지하고, 다음 페이지 버튼은 응답 items 길이가 size와 같을 때만 활성화한다.
- `items.length === size` 전략은 전체 개수가 size의 배수일 때 빈 다음 페이지를 만들 수 있다. 백엔드에 `total`, `hasNext`, cursor 중 하나를 추가 요청하는 것을 우선 권장한다.
- 백엔드 변경이 불가능하면 빈 페이지 응답 시 직전 page로 되돌리고 "더 이상 시뮬레이션이 없습니다" toast를 표시한 뒤 다음 버튼을 비활성화한다.
- 필터나 owner userId가 변경되면 page를 항상 `1`로 초기화한다.
- `status`, `userId`, `page`, `size`, `simulationId`는 URL query string에 반영한다.
- 상세 조회에서 `404 NOT_FOUND`가 오면 목록에서 사라진 리소스로 안내하고 상세 패널을 닫는다.
- input preview에서 `409 CONFLICT`가 오면 아직 실행 가능한 상태가 아니라고 표시한다.
- 상세 패널의 job 목록 입구는 `sync=false`로만 조회한다. Lab 동기화는 Phase 04의 `Sync Lab` 액션에서 처리한다.
- `403 FORBIDDEN`은 관리자라도 리소스 접근이 제한된 경우로 보고 권한 메시지를 표시한다.

## 완료 기준

- 관리자가 전체 시뮬레이션 목록을 볼 수 있다.
- status와 owner userId 필터가 API query에 반영된다.
- 빈 페이지 fallback과 URL 상태 복원이 동작한다.
- 선택한 시뮬레이션의 주요 PFM 파라미터와 실행 가능 여부를 확인할 수 있다.
- 실행 가능한 시뮬레이션의 input preview를 볼 수 있다.
- 작업/결과 상세 phase로 이어질 수 있는 UI 연결점이 있다.

