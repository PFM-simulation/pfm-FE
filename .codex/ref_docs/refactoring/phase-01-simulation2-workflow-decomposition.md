# Phase 01: Simulation2Page Workflow Decomposition

## 작업 유형

- 문서화
- 후속 구현 유형: 리팩토링, 컨트롤러/라우트/UI 경계 작업, 서비스 로직 분리

## 문제 정의

`Simulation2Page`가 PFM simulation 화면의 UI 렌더링뿐 아니라 채팅 세션, simulation draft, job monitoring, result availability, visualization session, WebSocket, polling, cleanup까지 대부분의 흐름을 한 파일에서 직접 조합한다.

이 구조는 기능 변경 시 영향 범위를 읽기 어렵게 만들고, `.codex`의 계층별 책임 분리 원칙과 충돌할 위험이 있다. 특히 UI component가 business orchestration과 외부 연동 제어를 함께 소유하면 polling race, cleanup 누락, 테스트 복잡도가 커진다.

## 코드 근거

- `components/pages/Simulation2Page.tsx:31-83`: chat, simulation, job, result, visualization API helper를 한 화면 컴포넌트가 직접 import한다.
- `components/pages/Simulation2Page.tsx:716-779`: messages, workflow, job polling ref, job WebSocket ref, visualization WebSocket ref, visualization sync interval ref, form state가 같은 component scope에 있다.
- `components/pages/Simulation2Page.tsx:1536-2153`: job polling fallback, job monitor WebSocket, visualization WebSocket, visualization metadata sync가 같은 파일에 있다.
- `components/pages/Simulation2Page.tsx:2269-2479`: chat message 전송, chat session 생성, simulation 생성/수정, job 제출 흐름이 같은 파일에 있다.
- `components/pages/Simulation2Page.tsx:2638-3560`: sidebar, parameter editor, result explorer, visualization iframe, chat log, error/loading UI 렌더링도 같은 파일에 있다.

## 목표

- `Simulation2Page`를 화면 조립과 이벤트 연결 중심으로 축소한다.
- job monitoring, visualization session, chat/simulation workflow를 hook 또는 application module로 분리한다.
- 기존 API 계약, endpoint, DTO, 화면 동작은 변경하지 않는다.
- 리팩토링 후에도 사용자가 보는 PFM simulation 생성, 실행, 중단, 결과 조회, 시각화 흐름이 동일해야 한다.

## 비목표

- backend API endpoint 변경
- DTO 또는 DB schema 변경
- 새로운 상태 관리 라이브러리 도입
- UI 디자인 개편
- 레거시 `PFMSimulationPage`나 `SimulationPage` 정리

## 해결 계획

1. `Simulation2Page`의 상태를 세 그룹으로 분리한다.
   - workflow 상태: simulation id, job id, status, result id, visualization id, progress, currentStep, error
   - UI 상태: sidebar tab, popover, fullscreen, editor open/closed, input textarea
   - resource 상태: polling interval, WebSocket, reconnect timer, visualization session cleanup ref

2. 다음 hook 경계를 기본값으로 사용한다.
   - `usePfmSimulationWorkflow`: chat session 생성/복구, message 전송, simulation 생성/수정, job submit orchestration
   - `useJobMonitor`: job polling fallback, job WebSocket, job event fetch, job cancel 후 monitor cleanup
   - `useVisualizationSession`: visualization create/get/update/delete, visualization WebSocket, metadata sync interval, stale session 처리

3. 첫 구현 단위는 hook 파일 추가가 아니라 내부 private helper 추출부터 시작한다.
   - 먼저 `Simulation2Page` 내부 함수를 기능 영역별로 모아 의존성을 명확히 한다.
   - 그 다음 hook으로 이동한다.
   - 이 순서를 기본값으로 삼아 대규모 파일 이동에 따른 회귀를 줄인다.

4. hook 반환값은 view model 형태로 고정한다.
   - UI가 직접 API DTO를 조립하지 않도록 한다.
   - UI는 `workflow`, `actions`, `resourceState`, `errors` 형태의 명시적 값을 받는다.

5. API wrapper import는 hook 또는 application module에서만 사용한다.
   - `Simulation2Page`는 최종적으로 `lib/api/*` 직접 import를 줄이고, hook이 제공하는 action만 호출한다.
   - `scripts/check-pfm-api-boundaries.mjs`의 의도와 맞춘다.

## 리뷰 보완 사항

- 기존 계획은 hook 이름과 큰 방향은 있으나 어떤 상태와 action이 어느 hook으로 이동해야 하는지 부족했다.
- 구현자는 한 번에 파일을 크게 나누기보다, 먼저 현재 component 내부에서 영역별 helper를 정렬한 뒤 hook으로 이동해야 한다.
- `Simulation2Page`가 최종적으로 어떤 책임만 남겨야 하는지 명확히 고정해야 한다.

## 상세 구현 단계

1. 현재 `Simulation2Page`를 코드 이동 없이 영역별로 정렬한다.
   - session/chat restore 영역
   - simulation draft/parameter update 영역
   - job monitor 영역
   - result availability 영역
   - visualization session 영역
   - render-only 영역

2. hook 추출 전 public surface를 먼저 정의한다.
   - `usePfmSimulationWorkflow` 반환값 기본값:
     - `workflow`
     - `messages`
     - `editableParams`
     - `uiFlags`
     - `sendMessage`
     - `updateSimulationParameters`
     - `startSimulation`
     - `resetSessionState`
   - `useJobMonitor` 반환값 기본값:
     - `startJobMonitoring`
     - `stopJobMonitoring`
     - `cancelCurrentJob`
     - `cancelJobById`
     - `isMonitoring`
   - `useVisualizationSession` 반환값 기본값:
     - `openVisualization`
     - `closeVisualization`
     - `resyncVisualization`
     - `runVisualizationUpdate`
     - `downloadScreenshot`
     - `visualizationControlState`

3. hook 간 의존 방향을 고정한다.
   - `usePfmSimulationWorkflow`는 job monitor와 visualization hook을 직접 import하지 않는다.
   - `Simulation2Page`가 hook action을 조합한다.
   - job monitor는 result availability callback을 인자로 받는다.
   - visualization hook은 `resultId`, `preferredField`, `workflow snapshot updater`를 인자로 받는다.

4. 상태 업데이트 방식은 reducer 도입 없이 시작한다.
   - 기본값은 현재 `setWorkflow(prev => ...)` 패턴 유지.
   - reducer는 후속 phase로 분리한다.
   - 이유: hook 추출과 state machine 변경을 한 번에 하면 회귀 범위가 커진다.

5. 파일 배치 기본값을 정한다.
   - `components/pages/Simulation2Page.tsx`: 화면 조립과 props wiring
   - `components/pages/simulation2/usePfmSimulationWorkflow.ts`
   - `components/pages/simulation2/useJobMonitor.ts`
   - `components/pages/simulation2/useVisualizationSession.ts`
   - `components/pages/simulation2/workflowTypes.ts`
   - `components/pages/simulation2/workflowMappers.ts`

6. 이동 순서는 가장 독립적인 영역부터 진행한다.
   - 1차: status mapper, label, small pure helper 이동
   - 2차: visualization session hook 이동
   - 3차: job monitor hook 이동
   - 4차: chat/simulation workflow hook 이동
   - 5차: `Simulation2Page` render props 정리

## 상태/인터페이스 기본값

- `WorkflowState`는 API DTO가 아니라 UI view model로 유지한다.
- `JobSummary`, `JobDetail`, `ResultSummary`, `VisualizationDetail`은 API DTO로 유지하고 hook 반환값에서 그대로 확산하지 않는다.
- hook은 `ApiError`를 그대로 throw하지 않고, UI가 표시할 수 있는 `errorDetails` 또는 `unknown` error를 반환한다.
- `Simulation2Page`는 hook 내부 resource ref에 직접 접근하지 않는다.

## 회귀 방지 포인트

- session restore 중 active job이면 기존처럼 monitoring이 재개되어야 한다.
- job WebSocket 연결 성공 시 fallback polling이 멈춰야 한다.
- visualization은 backend가 자동 생성하지 않고 사용자 액션으로만 생성되어야 한다.
- beforeunload/unmount 시 visualization session cleanup은 유지되어야 한다.
- parameter validation error는 기존처럼 parameter card에 표시되어야 한다.

## 테스트 및 검증

- `components/pages/Simulation2Page.test.tsx`의 기존 테스트를 리팩토링 후 모두 통과시킨다.
- 추가해야 할 시나리오:
  - 기존 session restore 후 active job monitoring이 시작된다.
  - WebSocket 연결 성공 시 fallback polling이 중단된다.
  - WebSocket 종료 시 active job이면 fallback polling이 시작된다.
  - visualization session 생성 후 iframe과 control bar가 렌더링된다.
  - unmount 시 polling interval, reconnect timer, WebSocket, visualization sync interval이 정리된다.
- boundary 검증:
  - `npm run test:boundaries` 또는 동일 스크립트로 `Simulation2Page`의 API boundary 위반을 확인한다.

## 완료 기준

- `Simulation2Page`에서 job monitor와 visualization session 세부 구현이 별도 hook 또는 module로 이동되어 있다.
- `Simulation2Page`는 UI 렌더링과 action wiring 중심으로 읽힌다.
- 기존 PFM simulation 생성, 실행, 중단, 결과 표시, visualization 표시 동작이 유지된다.
- 기존 테스트와 boundary check가 통과한다.
- 코드 이동으로 인해 공식 문서와 실제 구조가 달라졌다면 `docs/architecture/component.md`, `docs/architecture/flow.md`, `docs/architecture/state.md` 업데이트가 후속 작업에 포함된다.

## 관련 문서/후속 업데이트

- 공식 명세 업데이트 필요 가능성 있음:
  - `docs/architecture/component.md`
  - `docs/architecture/flow.md`
  - `docs/architecture/state.md`
- API 계약 변경은 없으므로 `docs/api/*` 업데이트는 기본적으로 필요 없다.
- 이 문서는 `.codex/ref_docs/refactoring` 아래의 사용자 요청 기반 참고 계획서이며 공식 프로젝트 명세가 아니다.
