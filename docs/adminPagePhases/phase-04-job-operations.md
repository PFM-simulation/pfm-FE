# Phase 04: Job Operations

## 목표

관리자가 선택한 시뮬레이션의 실행 작업 상태를 운영 관점에서 확인하고, cache-only 조회와 Lab 동기화를 명확히 분리하며, 진행 중인 작업을 취소하고 upstream 오류를 진단할 수 있게 한다.

## 구현 범위

- Simulation detail 내부에 `Jobs` 영역을 추가한다.
- job 목록은 기본적으로 `sync=false`로 조회한다.
- 선택한 job은 URL `jobId`와 동기화한다.
- job detail과 event log를 제공한다.
- `Cache Refresh` 버튼은 `sync=false`로 호출한다.
- `Sync Lab` 버튼은 `sync=true`로 호출한다.
- active job만 10초 간격 cache-only polling을 수행한다.
- active job cancel 액션과 확인 dialog를 제공한다.
- Lab upstream 오류 details를 운영 진단 패널로 표시한다.
- WebSocket monitor UI는 v1에서 제외한다.

## 사용할 API

- `GET /api/v1/simulations/{simulationId}/jobs?sync={true|false}`
- `GET /api/v1/jobs/{jobId}?sync={true|false}`
- `GET /api/v1/jobs/{jobId}/events?sync={true|false}`
- `POST /api/v1/jobs/{jobId}/cancel`

## API Helper

- 모든 job 조회 helper는 `sync` query를 반드시 명시한다.
- API 명세의 기본값은 `sync=true`이므로 helper 기본값도 코드에서 보이게 둔다.
- passive 조회, polling, 탭 진입 조회는 `sync=false`를 사용한다.
- 사용자가 `Sync Lab`을 누른 경우에만 `sync=true`를 사용한다.
- `jobId`, `simulationId` path segment는 `encodeURIComponent`를 적용한다.

## UI 구성

- job 목록:
  - `jobId`
  - `status`
  - `mpiNodes`
  - `mpiProcesses`
  - `submittedAt`
  - `startedAt`
  - `finishedAt`
- job detail:
  - `labJobId`
  - `progress`
  - `currentStep`
  - `resultId`
  - `errorMessage`
  - MPI node allocation
- 액션:
  - `Cache Refresh`
  - `Sync Lab`
  - `Cancel Job`
- event log:
  - `type`
  - `message`
  - `createdAt`

## 상태 규칙

- active 상태:
  - `submitted`
  - `pending`
  - `running`
- terminal 상태:
  - `completed`
  - `failed`
  - `cancelled`
- active job이 선택되어 있으면 10초 간격으로 `sync=false` polling을 수행한다.
- terminal 상태가 되면 polling을 중단한다.
- `sync=true` 호출은 자동 polling에 사용하지 않는다.
- simulation이 바뀌면 `jobId` query를 제거한다.
- `jobId`가 `404 NOT_FOUND`이면 query에서 제거하고 toast를 표시한다.

## Cancel 정책

- active job에서만 cancel 버튼을 활성화한다.
- `labJobId`가 없으면 cancel 버튼을 비활성화하거나, 서버 `409 CONFLICT`를 명확히 표시한다.
- cancel 전 확인 dialog를 표시한다.
- cancel 성공 후 invalidate 범위:
  - 선택 simulation의 job list
  - 선택 job detail
  - 선택 job events
  - simulation detail
  - simulation results
- cancel 실패의 `502 UPSTREAM_LAB_ERROR`는 진단 패널로 표시한다.

## Upstream 진단 패널

`UPSTREAM_LAB_ERROR` 또는 job 관련 `UPSTREAM_REQUEST_ERROR`에는 가능한 경우 아래 필드를 표시한다.

- `operation`
- `upstreamStatus`
- `upstreamErrorType`
- `retryable`
- `configuredLabServerMode`
- `failureCategory`
- `actionGuide`

details 원본 JSON도 접을 수 있는 영역으로 보존한다.

## 에러 처리

- `401 UNAUTHORIZED`: 로그인 또는 세션 만료 안내
- `403 FORBIDDEN`: 관리자 권한 또는 리소스 접근 권한 없음 안내
- `404 NOT_FOUND`: 선택 id 제거 후 목록 유지
- `409 CONFLICT`: 이미 종료된 작업 또는 `labJobId` 없음으로 안내
- `502 UPSTREAM_LAB_ERROR`: 운영 진단 패널 표시

## 완료 조건

- 선택 simulation의 job 목록을 cache-only로 조회할 수 있다.
- job detail과 event log를 조회할 수 있다.
- `Cache Refresh`는 `sync=false`, `Sync Lab`은 `sync=true`를 호출한다.
- active job polling은 `sync=false`로만 수행된다.
- terminal job에서는 polling이 멈춘다.
- active job cancel이 가능하다.
- cancel 성공 후 관련 목록과 상세가 갱신된다.
- Lab upstream 오류 details가 운영자가 조치할 수 있는 형태로 표시된다.
