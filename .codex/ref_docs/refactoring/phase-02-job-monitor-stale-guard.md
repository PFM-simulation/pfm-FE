# Phase 02: Job Monitor Stale Guard

## 작업 유형

- 문서화
- 후속 구현 유형: 리팩토링, 서비스 로직 작성

## 문제 정의

job polling fallback과 job monitor WebSocket snapshot이 비동기로 실행되는 동안 사용자가 session을 전환하거나 job을 취소하면, 이전 job 요청의 응답이 늦게 도착해 현재 workflow 상태를 덮을 수 있다.

현재 cleanup은 interval, timer, WebSocket을 정리하지만 이미 시작된 `getJob` 또는 `listJobEvents` 요청의 응답을 완전히 취소하지는 않는다. 따라서 응답 적용 시점에 현재 workflow의 `jobId`와 요청 대상 `jobId`를 다시 검증해야 한다.

## 코드 근거

- `components/pages/Simulation2Page.tsx:1536-1560`: `pollJobStatus(jobId)`가 `getJob(jobId, { sync: false })` 응답을 받은 뒤 현재 workflow의 job과 일치하는지 확인하지 않고 `setWorkflow`를 수행한다.
- `components/pages/Simulation2Page.tsx:1563-1568`: `fetchJobEvents(jobId)`가 현재 job 검증 없이 events를 반영한다.
- `components/pages/Simulation2Page.tsx:1077-1103`: cleanup은 interval, reconnect timer, job WebSocket, visualization WebSocket을 정리하지만 in-flight HTTP 응답 자체에는 guard가 없다.
- `components/pages/Simulation2Page.tsx:1450-1470`: unmount cleanup도 timer/WebSocket/interval 정리 중심이다.

## 목표

- session 전환, job 취소, unmount 직전 시작된 job HTTP 응답이 현재 workflow를 오염시키지 않게 한다.
- fallback polling과 WebSocket snapshot이 동일한 stale guard 규칙을 사용하게 한다.
- 기존 polling interval, WebSocket reconnect, terminal 처리 정책은 유지한다.

## 비목표

- AbortController 기반 네트워크 취소 도입
- polling interval 변경
- WebSocket protocol 또는 backend event payload 변경
- job status enum 변경

## 해결 계획

1. job monitor identity를 명시한다.
   - 기본값: `{ jobId, simulationId, generation }` 형태의 monitor token을 ref로 관리한다.
   - `startJobMonitoring(jobId, simulationId)`가 호출될 때 generation을 증가시키고 active token을 갱신한다.
   - `closeJobMonitorWS`, `stopJobPollingFallback`, session reset, cancel 성공 시 active token을 무효화한다.

2. `pollJobStatus`의 응답 적용 전에 guard를 수행한다.
   - 요청 시작 시 token snapshot을 받는다.
   - 응답 후 `activeToken.jobId === jobId`, `activeToken.generation === requestGeneration`을 만족할 때만 `setWorkflow`를 실행한다.
   - workflow 내부에서도 `prev.jobId`가 존재하고 요청 job과 다르면 이전 상태를 그대로 반환한다.

3. `fetchJobEvents`에도 같은 guard를 적용한다.
   - 요청 대상 job이 현재 active job이 아니면 events를 반영하지 않는다.
   - terminal 후 result availability 추가 확인 중인 경우에는 같은 generation에서만 허용한다.

4. `refreshJobMonitorSnapshot`과 WebSocket `onmessage`에서 같은 token을 전달한다.
   - WebSocket message가 늦게 도착한 경우 `jobMonitorJobIdRef.current`와 token generation을 검사한다.
   - WebSocket `onclose`에서 fallback polling을 시작하기 전에 active token이 아직 유효한지 확인한다.

5. error handling은 유지한다.
   - 기존 `pollJobStatus` catch가 `null`을 반환하는 정책은 유지한다.
   - stale 응답은 error로 표시하지 않고 조용히 무시한다.

## 리뷰 보완 사항

- 기존 계획은 guard 필요성은 설명했지만, token이 언제 생성되고 언제 폐기되는지 충분히 구체적이지 않았다.
- fallback polling, WebSocket message, WebSocket close, manual cancel이 모두 같은 identity 기준을 써야 한다.
- stale 응답은 실패가 아니라 의도된 무시이므로 사용자 error로 올리지 않는다는 기준을 명확히 한다.

## 상세 구현 단계

1. monitor token 타입을 정의한다.
   - 기본 형태:
     - `jobId: string`
     - `simulationId: string`
     - `generation: number`
   - 위치 기본값: `useJobMonitor` 추출 전에는 `Simulation2Page` 내부 type으로 두고, hook 추출 시 hook 파일로 이동한다.

2. token 생성 시점을 고정한다.
   - `startJobMonitoring(jobId, simulationId)` 진입 직전에 generation을 증가시킨다.
   - 증가된 generation을 `activeJobMonitorTokenRef.current`에 저장한다.
   - fallback polling 시작과 WebSocket 연결은 같은 token snapshot을 받는다.

3. token 무효화 시점을 고정한다.
   - `resetSessionState`
   - `cleanupActiveResources`
   - `closeJobMonitorWS`
   - `stopWorkflow`에서 cancel 성공 후
   - `cancelJobById`에서 현재 job cancel 성공 후
   - terminal status 확인 후 polling과 WebSocket을 모두 닫는 시점

4. 응답 적용 helper를 만든다.
   - 기본 이름: `isCurrentJobMonitorToken(tokenSnapshot)`.
   - 비교 기준:
     - active token이 존재한다.
     - active token의 `generation`이 snapshot과 같다.
     - active token의 `jobId`가 snapshot과 같다.
     - active token의 `simulationId`가 snapshot과 같다.

5. `pollJobStatus` 적용 위치를 구체화한다.
   - `getJob` 호출 전 token snapshot을 받는다.
   - `getJob` 응답 후 `setWorkflow` 호출 전에 snapshot을 검사한다.
   - `setWorkflow(prev => ...)` 내부에서도 `prev.jobId`가 있고 요청 job과 다르면 `prev`를 반환한다.
   - 반환 status도 stale이면 `null`로 취급한다.

6. `fetchJobEvents` 적용 위치를 구체화한다.
   - `listJobEvents` 호출 전 token snapshot을 받는다.
   - 응답 후 token이 유효할 때만 `events`를 반영한다.
   - stale이면 기존 events를 유지한다.

7. WebSocket handler 적용 위치를 구체화한다.
   - `onmessage`: hint를 workflow에 반영하기 전에 token을 검사한다.
   - `onclose`: fallback polling 재시작 전에 token을 검사한다.
   - `onerror`: fallback polling 재시작 전에 token을 검사한다.
   - reconnect timer callback: token이 유효할 때만 reconnect 또는 fallback을 수행한다.

## 상태 전이 기본값

- stale 응답은 `workflow.stage`, `workflow.jobStatus`, `workflow.events`, `isLoading`을 변경하지 않는다.
- terminal status가 유효 token으로 확인된 경우에만 monitor를 종료한다.
- cancel 성공 후에는 local state를 `cancelled`로 바꾸고, 이전 running 응답이 도착해도 되돌리지 않는다.
- result availability 확인은 job token이 유효할 때만 수행한다.

## 회귀 방지 포인트

- WebSocket 연결 성공 후 fallback polling을 멈추는 기존 동작은 유지한다.
- WebSocket이 비정상 종료되면 active job에 한해 fallback polling을 시작한다.
- auth close code `1008`의 token refresh 후 reconnect 정책은 유지한다.
- job events가 비어 있거나 fetch 실패해도 job status polling은 계속 동작한다.

## 테스트 및 검증

- `components/pages/Simulation2Page.test.tsx`에 다음 시나리오를 추가한다.
  - session 전환 직후 이전 job polling 응답이 resolve되어도 새 workflow를 덮지 않는다.
  - job cancel 성공 후 이전 polling tick의 `getJob` 응답이 도착해도 status가 running으로 되돌아가지 않는다.
  - WebSocket close handler가 이전 generation이면 fallback polling을 재시작하지 않는다.
  - active job이면 기존처럼 fallback polling이 시작된다.
- 기존 테스트 중 WebSocket fallback 관련 테스트를 유지한다.
- fake timers를 사용하는 테스트에서는 interval 정리 후 pending timers가 남지 않는지 확인한다.

## 완료 기준

- 모든 job status/event 업데이트가 active job identity를 통과한 경우에만 workflow에 반영된다.
- session 전환과 job cancel 시 이전 job 응답이 UI를 되돌리지 않는다.
- 기존 job monitoring 성공/실패/terminal 흐름은 유지된다.
- 테스트가 stale 응답 무시와 기존 fallback 동작을 모두 검증한다.

## 관련 문서/후속 업데이트

- API 계약 변경은 없으므로 `docs/api/*` 업데이트는 필요 없다.
- monitoring state model을 hook/module로 분리하는 경우 `docs/architecture/state.md` 또는 `docs/architecture/flow.md` 업데이트가 필요할 수 있다.
- 이 문서는 `.codex/ref_docs/refactoring` 아래의 사용자 요청 기반 참고 계획서이며 공식 프로젝트 명세가 아니다.
