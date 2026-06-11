# Phase 03: Visualization Sync In-flight Guard

## 작업 유형

- 문서화
- 후속 구현 유형: 리팩토링, 외부 연동 메서드 제어

## 문제 정의

visualization metadata sync는 visualization이 살아 있는 동안 7초마다 `getVisualization`을 호출한다. 현재 stale visualization id guard는 있으나, 이전 sync 요청이 끝나기 전에 다음 interval tick이 시작되는 중복 요청 자체는 막지 않는다.

Lab/Trame 연동이 느려지면 같은 visualization id에 대해 여러 metadata sync가 동시에 실행될 수 있고, 응답 순서에 따라 field, timestep, viewerUrl 상태가 불필요하게 반복 갱신될 수 있다.

## 코드 근거

- `components/pages/Simulation2Page.tsx:2098-2126`: `syncVisualizationFromServer(visualizationId)`가 stale id와 current id를 검사하지만 in-flight 중복 요청 guard는 없다.
- `components/pages/Simulation2Page.tsx:2131-2153`: visualization이 active이면 즉시 1회 sync 후 7초마다 `syncVisualizationFromServer(vizId)`를 호출한다.
- `components/pages/Simulation2Page.tsx:1927-1987`: missing visualization session이면 stale 처리와 local state reset을 수행한다.
- `components/pages/Simulation2Page.tsx:2075-2093`: visualization id/status 변경 시 WebSocket 연결과 cleanup을 처리한다.

## 목표

- 같은 visualization id에 대한 metadata sync 중복 실행을 방지한다.
- missing session 처리, stale id 처리, 7초 interval 동작은 유지한다.
- visualization update 직후 수동 sync는 필요한 경우 즉시 수행되도록 보장한다.

## 비목표

- polling interval 7초 변경
- visualization WebSocket protocol 변경
- `getVisualization` 응답 DTO 변경
- Lab Server client 구현 변경

## 해결 계획

1. visualization sync in-flight ref를 추가한다.
   - 기본값: `visualizationSyncInFlightRef = useRef<string | null>(null)`.
   - 같은 `visualizationId`가 이미 sync 중이면 interval tick은 skip한다.
   - 다른 visualization id로 전환되면 기존 in-flight 결과는 stale guard로 무시한다.

2. request sequence guard를 함께 유지한다.
   - 기본값: `visualizationSyncSeqRef`를 두고 sync 시작 시 증가시킨다.
   - 응답 적용 전 `seq`와 current id를 모두 확인한다.
   - `clearStaleVisualizationSession`이 호출되면 해당 id를 stale set에 추가하고 active ref를 무효화한다.

3. manual update 후 sync 정책을 분리한다.
   - `runVisualizationUpdate` 이후 호출되는 `syncVisualizationFromServer`는 interval tick보다 우선한다.
   - 단, 같은 id가 이미 interval sync 중이면 새 요청을 강제로 겹치지 않고, 기존 sync 완료 후 다음 tick에서 반영되도록 한다.
   - 사용자가 즉시 반영을 기대하는 field/colormap/timestep은 `updateVisualization` 응답으로 먼저 local state에 반영한다.

4. error handling은 기존 기준을 유지한다.
   - missing session error는 `clearStaleVisualizationSession`으로 처리한다.
   - 일반 sync 실패는 console warning만 남기고 UI fatal error로 올리지 않는다.

## 리뷰 보완 사항

- 기존 계획은 `syncInFlightRef`와 sequence guard 중 무엇을 기본으로 둘지 모호했다.
- 구현 기본값은 두 방식을 함께 사용한다. in-flight ref는 중복 요청을 줄이고, sequence guard는 늦은 응답 반영을 막는다.
- 수동 control update 직후의 사용자 체감 반영과 interval sync의 backend metadata 보정 역할을 분리해야 한다.

## 상세 구현 단계

1. ref를 추가한다.
   - `visualizationSyncInFlightRef: useRef<string | null>`
   - `visualizationSyncSeqRef: useRef(0)`
   - hook 추출 후에는 `useVisualizationSession` 내부로 이동한다.

2. sync 시작 조건을 명확히 한다.
   - `visualizationIdRef.current === visualizationId`인 경우만 시작한다.
   - `staleVisualizationIdsRef.current`에 포함된 id는 시작하지 않는다.
   - `visualizationSyncInFlightRef.current === visualizationId`이면 interval tick은 skip한다.

3. sync 종료 처리를 고정한다.
   - `finally`에서 in-flight ref가 현재 visualization id와 같을 때만 `null`로 되돌린다.
   - stale 처리로 id가 바뀐 경우 이전 요청의 finally가 새 sync 상태를 지우지 않게 한다.

4. 응답 적용 조건을 고정한다.
   - request seq가 최신이다.
   - current visualization id가 요청 id와 같다.
   - stale set에 요청 id가 없다.
   - 위 조건을 통과할 때만 `setWorkflow`를 실행한다.

5. 수동 control update와 interval sync 우선순위를 정한다.
   - `updateVisualization` 응답의 `updated.field`, `updated.colormap`, `updated.timestep`은 즉시 local state에 반영한다.
   - metadata sync는 viewerUrl, websocketUrl, fieldsAvailable, currentTimestep, totalTimesteps를 보완한다.
   - 같은 id가 이미 sync 중이면 수동 update 직후 추가 sync를 겹쳐 실행하지 않는다.

6. missing session 처리의 단일 진입점을 유지한다.
   - `isMissingVisualizationSessionError(err)`는 항상 `clearStaleVisualizationSession(visualizationId)`로 연결한다.
   - clear 과정에서 interval, reconnect timer, WebSocket, control state가 정리되어야 한다.

## 상태/인터페이스 기본값

- `visualizationAvailability`는 result가 있으면 `available`, session이 stale이면 viewer 관련 값만 reset한다.
- `visualizationStatus === 'failed' | 'closed'`이면 interval을 시작하지 않는다.
- WebSocket push와 metadata polling이 모두 field 정보를 줄 수 있으나, 최종 보정은 `getVisualization` 응답이 담당한다.
- 일반 sync 실패는 사용자의 현재 작업을 막지 않는다.

## 회귀 방지 포인트

- visualization 생성 직후 viewer iframe이 기존처럼 표시되어야 한다.
- `fieldsAvailable`가 WebSocket으로 들어오는 경우 기존처럼 control bar에 반영되어야 한다.
- stale session이 감지되면 viewer가 숨겨지고 재생성 안내 상태가 유지되어야 한다.
- fullscreen 상태에서 viewer가 사라지면 기존처럼 fullscreen이 닫혀야 한다.

## 테스트 및 검증

- `components/pages/Simulation2Page.test.tsx`에 다음 시나리오를 추가한다.
  - 7초 interval tick이 연속 발생해도 같은 visualization id의 `getVisualization`이 중복 in-flight로 실행되지 않는다.
  - 첫 sync가 늦게 resolve되고 visualization id가 변경되면 이전 응답을 반영하지 않는다.
  - missing session error가 발생하면 sync interval이 정리되고 viewer가 숨겨진다.
  - `updateVisualization` 성공 후 local field/timestep은 즉시 반영되고, metadata sync가 최종 값을 보완한다.
- fake timers로 interval cleanup을 검증한다.

## 완료 기준

- 동일 visualization id에 대해 metadata sync가 동시에 2개 이상 실행되지 않는다.
- visualization 전환 또는 stale 처리 후 이전 sync 응답이 workflow를 덮지 않는다.
- 기존 viewer 표시, control bar, WebSocket, missing session 처리 동작이 유지된다.
- 관련 테스트가 interval 중복 방지와 stale 응답 무시를 검증한다.

## 관련 문서/후속 업데이트

- 외부 연동 fallback/retry 정책을 공식화하는 경우 `docs/architecture/flow.md` 또는 Lab Server 관련 문서 업데이트가 필요할 수 있다.
- API 계약 변경은 없으므로 `docs/api/*` 업데이트는 필요 없다.
- 이 문서는 `.codex/ref_docs/refactoring` 아래의 사용자 요청 기반 참고 계획서이며 공식 프로젝트 명세가 아니다.
