# 흐름 문서 - pfm-FE

주요 기능 흐름을 단계별로 기록한다.

## 흐름 템플릿
### Flow Name
- Actor:
- Entry point:
- Preconditions:
- Steps:
- Validation:
- Empty state:
- Error state:
- Permission behavior:
- Retry or recovery:
- Side effects:
- Related API:
- Related DB tables:

## Simulation2 인증 진입 흐름
### `/simulation2` 페이지 인증 확인
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2`, `/simulation2?session={sessionId}`
- Preconditions: 브라우저 `sessionStorage`에 `access_token`이 있을 수 있다.
- Steps:
  1. `app/simulation2/page.tsx`가 `getAccessToken()`으로 토큰 존재 여부를 확인한다.
  2. 토큰이 없으면 `/pfm_chat/login`으로 이동한다.
  3. 토큰이 있으면 `getMe()`로 `GET /api/v1/auth/me`를 1회 호출해 토큰 유효성을 확인한다.
  4. 확인에 성공하면 `Simulation2Page`를 마운트한다.
  5. `Simulation2Page` 내부에서는 `/api/v1/auth/me`를 서버 상태 확인이나 polling 용도로 호출하지 않는다.
- Validation: `getMe()` 실패는 인증 실패로 보고 로그인 페이지로 이동한다.
- Empty state: 인증 확인 전에는 loading 화면만 표시한다.
- Error state: 인증 실패는 로그인 페이지 이동으로 처리하고, 기능별 API 실패는 각 요청의 기존 error handling으로 표시한다.
- Permission behavior: `/api/v1/auth/me`는 `/simulation2` 진입 시 token 검증용 1회 호출만 허용한다.
- Retry or recovery: access token 갱신은 `apiRequest`/auth 유틸의 refresh 흐름에 맡기며, 별도 `/auth/me` 주기 호출은 하지 않는다.
- Side effects: 서버 상태 카드는 표시하지 않는다.
- Related API: `GET /api/v1/auth/me`
- Related DB tables: 없음

## Simulation2 버그 리포트 흐름
### Google Form 기반 버그 리포트
- Actor: LLM 기반 PFM 시뮬레이션 사용자
- Entry point: `/simulation2` 페이지 헤더의 `버그 리포트` 버튼
- Preconditions: `/simulation2` 페이지가 렌더링되어 있어야 한다.
- Steps:
  1. 사용자가 `버그 리포트` 버튼을 클릭한다.
  2. 브라우저가 새 탭에서 Google Form URL을 연다.
- Validation: 입력 검증은 Google Form에서 수행한다.
- Empty state: 없음
- Error state: 팝업 차단 또는 네트워크 오류는 브라우저/Google Form 동작을 따른다.
- Permission behavior: 내부 API 권한 검사를 수행하지 않는다.
- Retry or recovery: 사용자가 버튼을 다시 클릭해 새 탭을 다시 열 수 있다.
- Side effects: 현재 PFM 시뮬레이션 세션, job, visualization 상태를 변경하지 않는다.
- Related API: 없음
- Related DB tables: 없음

## Simulation2 세션 이름 변경 흐름
### 세션 목록에서 채팅 세션 rename
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지의 `내 세션` 목록
- Preconditions: 사용자가 세션 목록을 조회할 수 있고, 대상 세션에 접근 권한이 있어야 한다.
- Steps:
  1. 사용자가 세션 row의 이름 변경 버튼을 누른다.
  2. `SessionListCard`가 row 안에서 compact title input과 저장/취소 버튼을 표시한다.
  3. 사용자가 저장하면 UI가 title을 `trim()`하고 빈 문자열 또는 200자 초과를 먼저 차단한다.
  4. 유효한 title이면 `updateChatSession()` helper를 통해 `PATCH /api/v1/chat-sessions/{sessionId}`를 호출한다.
  5. 성공 응답을 받은 뒤 현재 검색어와 page 조건을 유지해 세션 목록을 다시 조회한다.
  6. rename된 세션이 현재 열린 세션이면 `Simulation2Page`가 현재 workflow의 `simulationTitle`을 갱신하고 simulation/session 목록 refresh key를 증가시킨다.
- Validation: title은 1~200자 계약을 따른다. UI는 최소 검증만 수행하고 최종 판단은 backend 422 응답에 맡긴다.
- Empty state: 검색 조건에서 rename된 title이 벗어나면 목록 reload 후 해당 row가 사라질 수 있다.
- Error state: rename 실패 시 edit mode와 입력값을 유지하고 row-level error를 표시한다.
- Permission behavior: 인증과 세션 접근 권한은 backend API가 검증한다.
- Retry or recovery: 사용자는 title을 수정해 저장을 다시 시도하거나 취소로 edit mode를 종료할 수 있다.
- Side effects: backend는 세션 제목 변경 시 연결된 시뮬레이션 제목도 같은 값으로 갱신할 수 있다. 프론트는 별도 simulation detail 검증 호출 없이 목록 refresh로 서버 상태를 다시 읽는다.
- Related API: `PATCH /api/v1/chat-sessions/{sessionId}`, `GET /api/v1/chat-sessions`, `GET /api/v1/simulations`
- Related DB tables: backend 관리 테이블(`chat_sessions`, `simulations`)

## Simulation2 LLM 메시지 흐름
### 채팅 메시지 전송과 LLM 초안 생성
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지의 채팅 입력, legacy PFM workbench 채팅 입력
- Preconditions: 사용자가 입력한 메시지가 비어 있지 않아야 하며, 기존 세션이 없으면 새 chat session을 먼저 생성한다.
- Steps:
  1. UI는 세션이 없으면 `createChatSession()` helper로 `POST /api/v1/chat-sessions`를 호출한다.
  2. UI는 `sendChatSessionMessage()` helper로 `POST /api/v1/chat-sessions/{sessionId}/messages`를 호출한다.
  3. helper는 LLM 보조 응답 생성이 포함된 장기 요청임을 반영해 10분 transport timeout을 적용한다.
  4. 응답의 `assistantMessage`는 채팅 메시지로 표시하고, `simulationDraft`가 있으면 workflow의 simulation draft 상태를 갱신한다.
- Validation: 빈 메시지는 UI에서 먼저 차단하고, 최종 body 검증은 backend 422 응답에 맡긴다.
- Empty state: assistant 응답이 없으면 기존 workflow 상태를 유지하고 안내 메시지를 표시한다.
- Error state: timeout, 409 LLM 처리 중, 422 validation, upstream failure는 기존 `ApiErrorNotice` 또는 채팅 오류 메시지로 표시한다.
- Permission behavior: 세션 접근 권한과 인증은 backend API가 검증한다.
- Retry or recovery: 사용자는 timeout 또는 일시 오류 후 같은 메시지를 다시 전송할 수 있다. 같은 세션의 이전 LLM 처리가 진행 중이면 backend 409 응답을 따른다.
- Side effects: backend는 사용자 메시지를 저장하고 LLM proxy를 호출하며, 가능한 경우 시뮬레이션 초안을 생성 또는 갱신한다.
- Related API: `POST /api/v1/chat-sessions`, `POST /api/v1/chat-sessions/{sessionId}/messages`
- Related DB tables: backend 관리 테이블(`chat_sessions`, `chat_messages`, `simulations`)

## Simulation2 Job Monitoring 흐름
### 실행 작업 제출, 모니터링, 취소
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지의 `시뮬레이션 시작`, `작업 취소`, `시뮬레이션 중단` 버튼
- Preconditions: 현재 workflow에 실행 가능한 simulation draft가 있고, 사용자는 대상 simulation/job에 접근 권한이 있어야 한다.
- Steps:
  1. 사용자가 `시뮬레이션 시작`을 누르면 `submitSimulationJob(simulationId, { autoVisualization: false })`로 job을 제출한다.
  2. submit 응답의 `jobId`, `status`를 workflow에 반영하고 `startJobMonitoring(jobId, simulationId)`를 시작한다.
  3. `Simulation2Page`는 `createJobMonitorWebSocketUrl(jobId, { accessToken, sync: false })`로 job monitor WebSocket을 연결한다.
  4. WS 연결 전 또는 WS close/error 이후에는 polling fallback을 사용한다.
  5. polling fallback은 `listJobEvents(jobId, { sync: true })`, `getJob(jobId, { sync: false })`, result availability 조회를 3초 주기로 수행한다. Event polling은 현재 실행 중인 job의 Lab 상태 상세를 먼저 동기화하고, job detail은 그 결과가 반영된 cache-only 응답을 조회한다. Job status/events 요청에는 `JOB_POLL_REQUEST_TIMEOUT_MS` transport timeout을 적용해 single-flight polling이 무기한 점유되지 않게 한다.
  6. WS message는 raw upstream relay이므로 status/progress/message 후보만 힌트로 반영하고, 확정 상태는 event sync 이후 cache-only job detail 응답으로 갱신한다.
  7. `completed`, `failed`, `cancelled` terminal 상태를 감지하면 job monitor WS와 polling fallback을 정리한다.
  8. `completed` 또는 `cancelled`에서 result가 아직 없으면 partial/result 지연 가능성을 고려해 제한된 횟수로 availability를 다시 확인한다.
- Validation: `submitted`, `pending`, `running` job만 취소 요청을 허용한다. `completed`, `failed`, `cancelled`는 terminal로 보고 취소 버튼을 노출하지 않는다.
- Empty state: job이 없으면 `JobResultListCard`는 “아직 실행 작업이 없습니다.”를 표시한다.
- Error state: cancel 실패 시 local workflow를 `cancelled`로 바꾸지 않고 `workflow.errorDetails`를 `ApiErrorNotice`로 표시하며 monitoring은 유지한다. submit `VALIDATION_ERROR`는 failed가 아니라 draft/editing context로 돌아가고 invalid field/details를 파라미터 패널에 표시한다. WS `1013` 또는 browser error는 polling fallback으로 복구한다.
- Permission behavior: job submit/detail/events/cancel 권한은 backend가 검증한다. WS 인증은 browser header 제약 때문에 access token query를 사용하며 URL 전체를 log/toast에 노출하지 않는다.
- Retry or recovery: WS `1008` close는 access token refresh 후 제한 횟수 재연결을 시도하고, 실패하면 polling fallback으로 전환한다. 사용자 수동 새로고침은 현재 사용자 화면에서는 cache-only refresh로 유지한다.
- Side effects: job 상태 전이에 따라 simulation/job/result 목록 refresh key가 증가한다. visualization WS와 job monitor WS는 별도 ref와 lifecycle로 관리된다.
- Related API: `POST /api/v1/simulations/{simulationId}/jobs`, `GET /api/v1/simulations/{simulationId}/jobs?sync=false`, `GET /api/v1/jobs/{jobId}?sync=false`, `GET /api/v1/jobs/{jobId}/events?sync=true`, `POST /api/v1/jobs/{jobId}/cancel`, `WS /api/v1/jobs/{jobId}/monitor/ws?accessToken=...&sync=false`, `GET /api/v1/simulations/{simulationId}/results`
- Related DB tables: backend 관리 테이블(`simulation_jobs`, `job_events`, `simulation_results`)

## Simulation2 Result / Visualization 흐름
### 결과 선택과 명시적 시각화 생성
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지의 Result 탭 result row, `시각화 열기` 버튼
- Preconditions: 현재 workflow에 simulation id가 있고, backend가 result 목록을 반환할 수 있어야 한다.
- Steps:
  1. `JobResultListCard`는 `listSimulationResults(simulationId)`로 result 목록을 조회한다. result 목록 API에는 `sync` 같은 명세 외 query를 붙이지 않는다.
  2. 사용자가 result row를 클릭하면 `Simulation2Page`의 selected result state만 갱신하고, main area의 `ResultExplorerPanel`이 `getResult(resultId)`로 상세, 기본 파일, 로그/BASIC excerpt, field 후보를 불러온다.
  3. row 선택만으로 `POST /api/v1/results/{resultId}/visualizations`를 호출하지 않는다.
  4. `ResultExplorerPanel`의 field catalog는 사용자가 `필드 카탈로그`를 누르기 전 자동 호출하지 않는다. field 선택과 파일 조회는 `listResultFields`, `listResultFieldFiles`, `downloadResultFile` helper를 통해 수행한다.
  5. 사용자가 별도 `시각화 열기` 액션을 누르면 `getResult(resultId)`로 lightweight detail과 field 후보를 다시 확인한다.
  6. 사용자가 Result Explorer에서 field를 골랐고 그 field가 실제 후보에 있으면 우선 사용한다. 없으면 `phase`가 실제 field 후보에 있을 때만 `phase`를 사용하고, 아니면 첫 field를 사용한다. field 후보가 없으면 visualization 생성 요청을 보내지 않는다.
  7. field가 결정되면 `createVisualization(resultId, { field, colormap: 'coolwarm', viewAngle: 'xz' })`를 호출한다.
  8. 생성 직후 `getVisualization(visualizationId)`를 1회 호출해 `fieldsAvailable`, `currentTimestep`, `totalTimesteps`를 동기화한다.
  9. 생성된 visualization은 `getVisualization(visualizationId)` 주기 동기화와 backend proxy WebSocket URL helper로 관리한다.
  10. 기본 viewer control은 `updateVisualization(visualizationId, body)`로 field, colormap, timestep, camera 단위 사용자 액션만 전송한다.
  11. PNG screenshot은 `downloadVisualizationScreenshot(visualizationId, { format: 'png' })` binary helper를 통해 다운로드한다.
- Validation: failed result는 선택할 수 있지만 visualization action은 비활성화한다. `updateVisualization`은 빈 body를 API로 보내지 않는다.
- Empty state: result가 없으면 result list는 “아직 결과가 없습니다.”를 표시하고 `시각화 열기`는 비활성 상태로 남는다.
- Error state: result detail/field/file/download 오류는 Result Explorer의 해당 영역에 `ApiErrorNotice`로 표시한다. 파일 다운로드 실패는 panel 전체 실패로 전파하지 않는다. visualization field 후보가 없거나 생성에 실패하면 viewer 상태만 error로 표시하고 result 선택 상태는 유지한다. control/screenshot 실패는 viewer를 닫지 않고 control 영역의 `ApiErrorNotice`로 표시한다. visualization WS `1013`은 제한 재시도 후 “실시간 연결이 불안정하지만 viewer는 계속 사용할 수 있음” 안내를 남긴다.
- Permission behavior: result/detail/visualization 권한 검증은 backend API가 수행한다.
- Retry or recovery: visualization metadata sync 실패는 경고로 남기고 세션을 즉시 닫지 않는다. 사용자는 다시 `시각화 열기` 또는 `시각화 동기화`를 시도할 수 있다.
- Side effects: 새 visualization 생성 전 기존 active visualization은 `deleteVisualization` helper로 닫는다. unload cleanup은 keepalive helper를 사용한다.
- Related API: `GET /api/v1/simulations/{simulationId}/results`, `GET /api/v1/results/{resultId}`, `GET /api/v1/results/{resultId}/fields`, `GET /api/v1/results/{resultId}/fields/{fieldName}/files`, `GET /api/v1/results/{resultId}/files/{fileId}/download`, `POST /api/v1/results/{resultId}/visualizations`, `GET /api/v1/visualizations/{visualizationId}`, `PATCH /api/v1/visualizations/{visualizationId}`, `DELETE /api/v1/visualizations/{visualizationId}`, `GET /api/v1/visualizations/{visualizationId}/screenshot`, `WS /api/v1/visualizations/{visualizationId}/ws?accessToken=...`
- Related DB tables: backend 관리 테이블(`simulation_results`, `visualization_sessions`)

## Phase 7 회귀 검증 흐름
### API helper와 UI 경계 검증
- Actor: pfm-FE 개발자
- Entry point: Phase 1~6 관련 API helper, Simulation2 화면, visualization control 변경
- Preconditions: 변경 사항이 저장되어 있고 의존성이 설치되어 있어야 한다.
- Steps:
  1. `npm run test:boundaries`로 `Simulation2Page`가 raw resource endpoint 또는 `apiRequest`/`authFetch`를 직접 사용하지 않는지 확인한다.
  2. `npm run test:run`으로 API helper contract, component state, page orchestration 회귀 테스트를 실행한다.
  3. `npx tsc --noEmit --pretty false`로 TypeScript 계약을 확인한다.
  4. helper-to-endpoint 정책이 바뀌면 `docs/api/frontend-backend-api-map.md`와 관련 `lib/api/*.test.ts`를 함께 갱신한다.
- Validation: path/query/body/binary/WebSocket URL 규칙은 `lib/api/*.test.ts`에서, UI intent 분리는 component/page test에서 검증한다.
- Empty state: 변경된 API helper나 UI 경계가 없으면 `test:boundaries`, TypeScript check, 관련 smoke test만 실행할 수 있다.
- Error state: 테스트가 실패하면 구현 또는 테스트 기대값을 backend 계약과 Phase 문서 기준으로 맞춘 뒤 다시 실행한다.
- Permission behavior: 검증 명령은 로컬 개발 환경에서만 실행하며 token, secret, access URL 전체를 로그에 남기지 않는다.
- Retry or recovery: Vitest 설정 로딩이 샌드박스 제한에 막히면 같은 명령을 승인된 로컬 실행 경로에서 재시도한다.
- Side effects: `test:boundaries`는 파일을 수정하지 않고 실패 시 non-zero exit만 반환한다.
- Related API: 프론트 public API 추가 없음. backend 사용 맵은 `docs/api/frontend-backend-api-map.md`를 따른다.
- Related DB tables: 없음
