# Phase 04: Job Operations

## 목표

관리자가 실행 작업 상태를 운영 관점에서 추적하고, 필요 시 진행 중 작업을 취소하며, Lab upstream 오류의 진단 정보를 확인할 수 있게 한다.

## 구현 범위

- 시뮬레이션 상세 안에 job 목록과 job 상세 영역을 추가한다.
- job 상세 조회에서 `sync=true`와 `sync=false`를 선택할 수 있게 한다.
- active job에는 제한적인 cache-only polling을 적용한다.
- job event log를 시간순으로 표시한다.
- 취소 가능한 job에 cancel 액션을 제공한다.
- Lab submit/cancel/monitor 오류의 `details`를 운영 진단 패널로 표시한다.

## 사용할 API

- `GET /api/v1/simulations/{simulationId}/jobs?sync={true|false}`
- `GET /api/v1/jobs/{jobId}?sync={true|false}`
- `GET /api/v1/jobs/{jobId}/events?sync={true|false}`
- `POST /api/v1/jobs/{jobId}/cancel`

## UI 구성

- job 목록:
  - jobId, status, mpiNodes, mpiProcesses, submittedAt, startedAt, finishedAt 표시
  - submitted, pending, running 상태는 active badge로 표시
  - completed, failed, cancelled는 terminal badge로 표시
- job 상세:
  - labJobId, progress, currentStep, resultId, errorMessage 표시
  - MPI node allocation을 별도 줄로 표시
  - `sync=false` cache refresh 버튼과 `sync=true` Sync Lab 버튼 제공
  - 마지막 cache refresh 시각과 마지막 Lab sync 시각을 분리 표시
- 이벤트:
  - event type, message, createdAt 표시
  - 실패 이벤트는 warning 또는 destructive tone으로 표시
- 취소:
  - `submitted`, `pending`, `running` 상태에서만 버튼 활성화
  - 취소 전 확인 dialog 표시

## 상태와 에러 처리

- active job(`submitted`, `pending`, `running`)은 `sync=false` 기준 10초 polling을 수행한다.
- terminal job(`completed`, `failed`, `cancelled`)이 되면 polling을 중단한다.
- jobs list, job detail, job events는 endpoint 기본값이 `sync=true`이므로 모든 호출에서 `sync` query param을 명시한다.
- `sync=true`는 자동 polling하지 않고 사용자가 `Sync Lab` 버튼을 누를 때만 실행한다.
- `409 CONFLICT`는 이미 종료된 작업이거나 labJobId 없음으로 안내한다.
- `502 UPSTREAM_LAB_ERROR`는 운영 진단 패널을 열어 `operation`, `upstreamStatus`, `retryable`, `configuredLabServerMode`, `failureCategory`, `actionGuide`를 표시한다.
- `sync=true` 호출이 실패해도 cache-only 조회 버튼으로 다시 확인할 수 있게 한다.
- cancel 성공 후 job 상세, 이벤트, 부모 시뮬레이션 상태를 다시 조회한다.
- WebSocket monitor는 v1 필수 구현에서 제외한다. 필요한 경우 후속 phase에서 `WS /api/v1/jobs/{jobId}/monitor/ws`를 별도 설계한다.

## 완료 기준

- 관리자가 시뮬레이션에 연결된 job 목록을 볼 수 있다.
- 개별 job의 최신 상태를 sync 또는 cache-only로 조회할 수 있다.
- active job cache polling이 terminal 상태에서 멈춘다.
- Lab sync는 명시적 버튼으로만 실행된다.
- job 이벤트 로그를 볼 수 있다.
- 진행 중 job을 취소할 수 있다.
- Lab upstream 오류 details가 운영자가 조치할 수 있는 형태로 표시된다.

