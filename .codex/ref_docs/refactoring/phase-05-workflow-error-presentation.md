# Phase 05: Workflow Error Presentation

## 작업 유형

- 문서화
- 후속 구현 유형: 리팩토링, 컨트롤러/라우트/UI 경계 작업

## 문제 정의

`Simulation2Page`는 에러를 `error`, `workflow.error`, `workflow.errorDetails`, `visualizationActionError`, `visualizationConnectionError` 등 여러 상태로 나누어 관리한다. 이 중 `workflow.errorDetails`가 있는 경우에는 `ApiErrorNotice`로 상세 표시되지만, `workflow.error`만 있는 경우에는 사용자가 명확한 alert를 보지 못할 수 있다.

문자열 에러와 structured `ApiError`를 같이 처리하는 기준을 명확히 해야 loading/error/success UI가 일관된다.

## 코드 근거

- `components/pages/Simulation2Page.tsx:1016-1022`: 복구된 simulation이 failed이면 `workflow.error`만 설정하고 `errorDetails`는 설정하지 않는다.
- `components/pages/Simulation2Page.tsx:3499-3506`: `workflow.errorDetails`가 있을 때만 `ApiErrorNotice`를 표시한다.
- `components/pages/Simulation2Page.tsx:3553-3557`: global `error`는 `!workflow.error`일 때만 표시된다.
- `components/pages/Simulation2Page.tsx:2355-2368`: message 처리 실패 시 global `error`와 `workflow.error`, `errorDetails`를 함께 설정한다.
- `components/pages/Simulation2Page.tsx:2450-2465`: parameter update 실패 시 `workflow.errorDetails`를 설정한다.

## 목표

- workflow 실패 상태가 항상 사용자에게 명확하게 표시되게 한다.
- 문자열 에러와 `ApiError` 기반 structured error를 같은 표시 체계로 연결한다.
- validation error의 field highlighting과 상세 표시를 유지한다.

## 비목표

- backend error envelope 변경
- `ApiError` class 변경
- error message 문구 전면 개편
- toast 시스템 교체

## 해결 계획

1. workflow error 표시 기준을 표준화한다.
   - 기본값: `workflow.errorDetails`가 있으면 `ApiErrorNotice`를 사용한다.
   - `workflow.error`만 있으면 일반 destructive alert 또는 `ApiErrorNotice`에 문자열 error를 전달해 표시한다.
   - global `error`는 workflow와 무관한 page-level error에만 사용한다.

2. workflow 상태에 error source를 명시하는 것을 검토한다.
   - 구현 기본값은 새 타입 추가 없이 기존 `workflow.error`와 `workflow.errorDetails`를 사용한다.
   - 새 field가 필요할 경우 `WorkflowState` 내부 view state로만 추가하고 API DTO와 혼용하지 않는다.

3. error 생성 helper를 도입한다.
   - 기본값: `toWorkflowErrorDetails(err)`가 있는 경로는 계속 사용한다.
   - 문자열만 있는 실패는 `{ code: 'UNKNOWN_ERROR', message }` 형태로 normalize 가능한 객체를 만들지 여부를 구현 시 결정하되, UI에서 누락되지 않게 한다.
   - API 계약으로 노출하지 않는다.

4. validation 표시 동작을 보존한다.
   - `workflowErrorCategory === 'validation'`일 때 parameter card에 표시하는 기존 동작을 유지한다.
   - invalid field class 계산은 변경하지 않는다.

## 리뷰 보완 사항

- 기존 계획은 “표준화”라는 방향은 있으나 화면 위치별 책임이 충분히 명확하지 않았다.
- `error`, `workflow.error`, `workflow.errorDetails`, visualization error는 서로 다른 용도이므로 표시 위치를 고정해야 한다.
- 문자열 error를 무조건 `ApiError`처럼 꾸미기보다, 사용자에게 누락 없이 보이게 하는 것을 1차 목표로 둔다.

## 상세 구현 단계

1. error source별 표시 위치를 고정한다.
   - `workflow.errorDetails`: chat timeline 내부 `ApiErrorNotice` 상세 표시
   - `workflow.error`: `workflow.errorDetails`가 없을 때 chat timeline 내부 간단 error notice 표시
   - `error`: workflow 밖 page-level 또는 session-level 실패 표시
   - `visualizationActionError`, `visualizationConnectionError`: visualization card 내부 표시

2. 간단 workflow error notice를 추가한다.
   - 기본값: `workflow.error && !workflow.errorDetails` 조건에서 destructive alert 또는 `ApiErrorNotice` compact 표시
   - 표시 위치는 기존 `workflow.errorDetails` notice와 같은 chat timeline 영역으로 한다.
   - 중복 assistant message append는 기존 dedupe ref를 유지한다.

3. 문자열 error normalize helper를 만든다.
   - 기본 이름: `toDisplayError(error: string | unknown)`.
   - string이면 `{ code: 'UNKNOWN_ERROR', message: string }`으로 감싸는 방식 또는 string 그대로 `ApiErrorNotice`에 전달하는 방식 중 구현이 단순한 쪽을 사용한다.
   - 외부 API DTO로 노출하지 않는다.

4. global error 조건을 재정리한다.
   - `error && !workflow.error` 조건은 유지하되, workflow error가 보이는 경우 global error를 숨긴다는 의도를 주석으로 남긴다.
   - session restore 실패처럼 workflow와 page-level error가 동시에 설정되는 경우 하나만 보이게 한다.

5. failed restore 상태를 보강한다.
   - `sim.status === 'failed'` 복구 경로에서 `workflow.error`만 있어도 UI notice가 보이도록 한다.
   - backend error detail이 없는 케이스이므로 `errorDetails`를 임의로 API error처럼 만들지는 않는다.

## 상태/표시 기본값

- validation error는 parameter card와 chat timeline 양쪽에서 기존처럼 확인 가능해야 한다.
- non-validation workflow error는 chat timeline에 한 번 표시한다.
- visualization control error는 visualization 영역 안에서 표시한다.
- toast는 사용자의 action 실패를 즉시 알리는 보조 수단이며, persistent error 표시는 화면 state가 담당한다.

## 회귀 방지 포인트

- assistant error message dedupe가 깨지면 같은 실패 메시지가 반복될 수 있으므로 `lastAssistantNoteRef` 로직은 유지한다.
- parameter validation field highlight는 `workflow.errorDetails` 기반이므로 string-only error와 섞지 않는다.
- global error와 workflow error가 동시에 두 개의 alert로 보이지 않아야 한다.
- loading spinner가 error 상태와 동시에 무기한 표시되지 않아야 한다.

## 테스트 및 검증

- `components/pages/Simulation2Page.test.tsx`에 다음 시나리오를 추가한다.
  - failed restored simulation이 `workflow.error`만 가진 경우에도 화면에 error notice가 보인다.
  - `workflow.errorDetails`가 있는 validation error는 기존처럼 details와 parameter highlight가 유지된다.
  - global `error`와 workflow error가 동시에 있을 때 중복 표시되지 않는다.
  - visualization control error는 기존 위치에 표시된다.
- `ApiErrorNotice` 자체 동작은 기존 common component 테스트가 있다면 유지한다.

## 완료 기준

- `workflow.error`만 있는 실패도 사용자가 볼 수 있는 error UI로 표시된다.
- structured error details가 있는 경우 기존 상세 정보가 유지된다.
- global error와 workflow error의 표시 책임이 분명하다.
- loading/error/success 상태가 동시에 모순되게 보이지 않는다.

## 관련 문서/후속 업데이트

- error state 흐름을 공식화하는 경우 `docs/architecture/flow.md` 또는 `docs/architecture/state.md` 업데이트가 필요할 수 있다.
- API error envelope 변경은 없으므로 `docs/api/*` 업데이트는 필요 없다.
- 이 문서는 `.codex/ref_docs/refactoring` 아래의 사용자 요청 기반 참고 계획서이며 공식 프로젝트 명세가 아니다.
