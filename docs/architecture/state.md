# 상태 문서 - pfm-FE

## 2026-06-29 Admin Console URL State
| State | Owner | Source of Truth | Persisted | Notes |
| --- | --- | --- | --- | --- |
| admin active tab | `components/pages/admin/adminUrlState.ts` + `AdminPage3` | `tab` query parameter | URL only | 허용 값은 `overview`, `account-requests`, `users`, `simulations`, `cms-posts`, `cms-content`다. 잘못된 값은 `overview`로 정규화한다. |
| CMS posts tab state | `AdminPage` local state | User form input in `cms-posts` tab | No | 게시물 form state만 소유하고 CMS 생성은 `createCmsRecord` helper로 위임한다. |
| CMS content tab state | `AdminPage2` local state | User content view/edit selection in `cms-content` tab | No | 멤버/졸업생/페이지/팝업 목록과 edit view 전환만 소유하고 CMS 조회/수정/삭제는 `lib/api/cms.ts` helper로 위임한다. |

## 2026-06-22 Login Email Verification State
| State | Owner | Source of Truth | Persisted | Notes |
| --- | --- | --- | --- | --- |
| login email verification required | `components/pages/auth/LoginPage.tsx` | `/api/v1/auth/login` response `user.emailVerified` | No | `false`이면 `/simulation2`로 이동하지 않고 이메일 인증 모달을 연다. |
| temporary unverified token pair | `lib/auth.ts` + `authTokenStorage` | login response token pair | `sessionStorage` until verification/cancel | 이메일 인증 코드 발송/확인 API 호출에만 사용한다. 사용자가 모달을 닫거나 `다시 로그인`을 누르면 삭제한다. |
| email verification modal input | `LoginPage` local state | User email/code input | No | 이메일은 login response `user.email`이 있으면 초기값으로 사용하고, code는 6자리 숫자만 입력되도록 제한한다. |
| email verification request state | `LoginPage` local state | `requestEmailVerification` pending/success/error | No | 발송 성공 시 만료 시각을 표시한다. SMTP 또는 validation 오류는 modal 내부에 표시한다. |
| email verification confirm state | `LoginPage` local state | `confirmEmailVerification` pending/success/error | No | `emailVerified=true` 응답이 확인되면 `/simulation2`로 이동한다. |
| protected PFM email gate | `components/pages/simulation/simulation2/pfmAuthGate.tsx` | `/api/v1/auth/me` response `emailVerified` | No | 보호 route와 login redirect guard는 `emailVerified=true` 계정만 인증 완료로 취급한다. |
| password reset dialog input | `LoginPage` local state | User id/email/code/password input | No | 코드 요청 전에는 로그인 아이디와 인증된 이메일만 받고, 요청 수락 후 인증 코드와 새 비밀번호 form을 노출한다. |
| password reset code request state | `LoginPage` local state | `requestPasswordResetCode` pending/success/error | No | 계정 존재 여부를 노출하지 않는 backend 메시지를 그대로 표시한다. |
| password reset submit state | `LoginPage` local state | `resetPassword` pending/success/error | No | 비밀번호와 확인값 일치 여부를 UI에서 먼저 검증하고, code 유효성과 저장은 backend가 함께 처리한다. |

## 2026-06-22 VTK Custom Field State
| State | Owner | Source of Truth | Persisted | Notes |
| --- | --- | --- | --- | --- |
| custom field expression draft | `CustomFieldSelector` local state | User input in the field selector | No | 수식 검증 전 임시 입력이다. 선택 가능한 field에 없는 이름이 있거나 구문이 잘못되면 상위 selected field state로 전달하지 않는다. |
| encoded custom field selection | `Simulation2Page` selected field state and visualization pane field state | Valid custom expression from `CustomFieldSelector` | No | 값은 `custom-field:{encodedExpression}` 형태이며 backend API에 field name으로 직접 전달하지 않는다. `VtkResultViewer`가 실제 source field 목록으로 해석한다. |
| supplemental custom field content cache | `useVtkSupplementalFieldCache` | `getResultFieldTimestepContent` responses for referenced source fields | No | 기존 `useVtkTimestepCache`가 첫 번째 source field를 current/cache 기준으로 유지하고, 이 hook은 나머지 source field만 같은 cache window에서 보조 로드한다. |
| custom field render model | `VtkResultViewer` + `vtkCustomField.ts` | Current source field VTK models and parsed expression AST | No | source field point/grid가 호환될 때 custom scalar array를 계산해 렌더링 scalar로 사용한다. 호환되지 않으면 viewer-local error를 표시한다. |
| custom analysis series colors | `VtkResultViewer` local state | User color input in Analysis / Tools | No | source field series와 custom formula series별 graph color를 관리한다. 컬러맵 state와 별개이며 backend에 저장하지 않는다. |

## 2026-06-19 Visualization Split View State
| State | Owner | Source of Truth | Persisted | Notes |
| --- | --- | --- | --- | --- |
| visualization split mode | `Simulation2Page` local state | User selection in `VisualizationContextPanel` layout buttons | No | Values are single, 2-way split, and 4-way split. Mode changes clamp the active pane index and do not create or close backend visualization sessions. |
| selected visualization pane | `Simulation2Page` + `ResultWorkspace` | User click/focus on a VTK pane | No | The selected pane receives a 5px blue inset frame. In split mode, that pane owns the fixed top viewer toolbar/status portal and the right-side VTK tools portal. Unselected panes keep their own VTK scene state but hide controls. |
| visualization pane field state | `Simulation2Page` local state | Field changes from the selected pane toolbar or right context panel | No | Each split pane can keep its own selected result field. The right field control updates only the currently selected pane. |
| visualization split size state | `ResultWorkspace` local state | User drag or keyboard adjustment on split handles | No | 2-way split stores a column percentage. 4-way split stores column and row percentages. Values are clamped to keep panes usable. |

## 2026-06-20 PFM Draft Session Store
| State | Owner | Source of Truth | Persisted | Notes |
| --- | --- | --- | --- | --- |
| chat input draft | `components/simulation/sessions/usePfmDraftStore.ts` | User text in the active `/simulation2` chat input | `sessionStorage` via Zustand persist | Stored by chat session id, with a temporary new-session key before a backend session exists. Cleared once the message reaches the backend or when the user starts a new blank session. If a later simulation detail/availability step fails after send success, the already-sent message is not restored as a draft. |
| editable parameter draft | `components/simulation/sessions/usePfmDraftStore.ts` + `Simulation2Page` | User edits in `ParameterPanel` before backend save | `sessionStorage` via Zustand persist | Stored by simulation id and restored into edit mode after reload. Cleared on parameter save success, parameter edit cancel, session delete, or TTL expiry. |
| manual extra parameter input draft | `components/simulation/sessions/usePfmDraftStore.ts` + `Simulation2Page` | Raw text for extra parameter fields while editing | `sessionStorage` via Zustand persist | Kept beside `EditableSimulationParameters` so text entry can survive reload without forcing lossy number/string array reformatting. |
| recent simulation file bundle | `components/simulation/sessions/usePfmDraftStore.ts` | Most recently viewed generated input file or Result Explorer text excerpt | `sessionStorage` via Zustand persist | Keeps only one small text bundle under a store-safe content limit. Oversized content stores only metadata and content length. Generated input content can hydrate `workflow.inputFileContent`; result excerpts are retained for user continuity. VTK XML content, binary downloads, auth tokens, and backend source-of-truth state are excluded. |

중요한 상태 모델과 상태 전이를 이 문서에 기록한다.

## 상태 종류
| State | Owner | Source of Truth | Persisted | Notes |
| --- | --- | --- | --- | --- |
| `workflow.jobStatus` | `components/pages/simulation/Simulation2Page.tsx` | `GET /api/v1/jobs/{jobId}/events?sync=true` 후 `GET /api/v1/jobs/{jobId}?sync=false` cache-only response, submit/cancel response, WS status hint | No | UI-local workflow state. WS message는 hint이며, 실행 중 job은 event sync로 backend cache를 갱신한 뒤 `getJob(jobId, { sync: false })`를 확정 source로 읽는다. |
| job monitor connection | `Simulation2Page` refs | Browser WebSocket lifecycle | No | job monitor WS는 실행 중 job 상태 힌트를 받으며, 실패 시 polling fallback으로 전환한다. |
| job/result list state | `components/simulation/results/JobResultListCard.tsx` | `listSimulationJobs(simulationId, { sync: false })`, `listSimulationResults(simulationId)` | No | 사용자 자동 목록 조회는 Lab sync 비용을 피하기 위해 cache-only job query를 사용한다. 화면은 job을 기준으로 Task 표 행을 만들고, `result.jobId`가 같은 result만 별도 Result 상태로 연결한다. |
| selected result state | `Simulation2Page` local state | 사용자가 `JobResultListCard` Task 표의 result 셀을 선택한 값 | No | result 선택은 `selectedResultSummary`만 갱신하며 visualization 생성 API를 호출하지 않는다. result가 없는 Task는 선택할 result가 없으며 Result Explorer 빈 안내를 유지한다. |
| result explorer state | `components/simulation/results/ResultExplorerPanel.tsx` local state | `getResult`, 기본 파일 다운로드 state | No | result detail은 선택 시 자동 조회한다. Field catalog와 field file 조회/다운로드 기능은 제공하지 않으며, 기본 파일 다운로드 오류만 panel 영역에 표시한다. |
| selected result field state | `Simulation2Page` local state + `ResultExplorerPanel`/`VtkResultViewer` callback | 사용자가 Result Explorer의 detail field 후보 또는 VTK viewer field select에서 선택한 field | No | 선택 field가 실제 `getResult(resultId)` 후보에 있으면 direct VTK viewer field로 사용한다. field 변경 시 새 field metadata에 기존 current timestep이 있으면 같은 timestep을 유지한다. |
| `workflow.visualizableResultId` | `Simulation2Page` workflow state | `listSimulationResults(simulationId)`의 최신 completed result | No | `시각화 열기` 버튼 활성화 판단에만 사용한다. 실제 표시 field는 `getResult(resultId)`의 field 후보에서 결정한다. |
| direct VTK viewer open state | `Simulation2Page` workflow state + `selectedResultField` | 사용자 `시각화 열기`/`시각화 종료` intent | No | `workflow.resultId`, `workflow.visualizationStatus='active'`, `selectedResultField`가 있으면 `ResultWorkspace`가 VTK viewer를 표시한다. backend visualization session id나 viewer URL은 사용하지 않는다. |
| direct VTK timestep cache | `components/simulation/viewer/useVtkTimestepCache.ts` | API server `timesteps` metadata and timestep content responses | No | metadata는 viewer open 동안 약 10초 주기로 polling하고, content는 current timestep 기준 ±5 window를 중심으로 cache한다. current timestep content를 먼저 받아 viewer가 렌더링한 뒤 주변 buffer timestep content를 요청한다. 새 current timestep 선택 시 새 buffer prefetch는 멈추고, 이전 current in-flight request는 buffer 우선순위로 낮춘다. 같은 timestep의 buffer in-flight request는 current로 승격해 재사용한다. current request가 in-flight 제한에 막힐 때만 필요한 수의 buffer request를 abort한다. 이미 완료된 buffer content는 window 또는 retained cache budget 안에서 보관한다. |
| direct VTK render model | `components/simulation/viewer/vtkRectilinearPointCloud.ts` + `VtkResultViewer` | API server timestep content response and PVTR/VTR XML content | No | content 응답의 `physical_time`을 우선 물리 시간으로 사용하고, 없으면 XML content의 FieldData/TimeValue 기반 물리 시간 메타데이터를 fallback으로 사용한다. XML content는 points, 가능한 surface cell topology를 포함한 view model로 변환해 VTK.js scene과 viewer 상단 상태 표시에 주입한다. 물리 시간 메타데이터가 없으면 timestep index를 시간으로 추정하지 않는다. 파싱/render 오류는 viewer-local error로 표시한다. |
| direct VTK render mode state | `VtkResultViewer` local state | 사용자가 선택한 `points`, `surface`, `wireframe` render mode | No | Surface 또는 wireframe 선택값은 유지한다. Surface cell topology가 있으면 VTK actor representation을 surface 또는 wireframe으로 전환하고, topology가 없으면 실제 적용 representation만 points mode로 보정하며 toolbar status에 요청 mode와 적용 mode 차이를 표시한다. |
| direct VTK viewer background color state | `VtkResultViewer` local state | 사용자가 브라우저 color picker에서 선택한 hex color | No | VTK renderer background에만 적용되는 UI-local 표현 상태다. 변경 시 backend API나 timestep content cache를 다시 호출하지 않는다. |
| direct VTK 2D lock state | `VtkResultViewer` local state | 사용자가 toolbar 버튼 또는 Range 도구의 switch에서 선택한 2D view lock 값 | No | 켜짐 상태에서는 확대/축소와 pan으로 바뀐 focal/distance는 유지하고, camera position만 y축 시선 방향으로 제한한다. 회전은 x-z 평면 내 view-up 변화만 허용하며, 토글 UI는 켜짐 상태를 짙은 색상과 `2D` 라벨로 표시한다. |
| direct VTK camera axes overlay state | `VtkResultViewer` + `components/simulation/viewer/vtkCameraAxes.ts` | VTK camera position, focal point, view-up에서 계산한 X/Y/Z overlay vector | No | 캔버스 좌측 상단에 현재 카메라 시점 기준 X/Y/Z 축 방향을 SVG overlay로 표시한다. 카메라 reset/fit/2D lock/interactor pointer 또는 wheel event 후 requestAnimationFrame에서 갱신하며 API나 timestep cache를 호출하지 않는다. |
| direct VTK profile line style state | `VtkResultViewer` local state | 사용자가 Profile 도구에서 선택한 line hex color와 solid/dashed/dotted style | No | start/end coordinate가 모두 선택되면 별도 VTK line actor에만 적용되는 UI-local 표현 상태다. 변경 시 backend API나 timestep content cache를 다시 호출하지 않는다. |
| direct VTK color map state | `VtkResultViewer` + `components/simulation/viewer/vtkColorMaps.ts` | 사용자가 선택한 color map template 또는 사용자 팔레트 stop 색상/위치/의미 label 조작 값 | No | 선택한 color map은 VTK.js lookup table과 scalar legend row 계산에만 사용한다. 사용자 stop label은 legend 의미로 보존하고, stop 위치 의미와 적용 scalar 값은 UI-local view model로 표시한다. 변경 시 backend API나 Lab Server를 호출하지 않는다. |
| direct VTK scalar range state | `VtkResultViewer` + `components/simulation/viewer/vtkAnalysis.ts` | 사용자의 range mode/manual min/max와 현재/cached scalar range | No | Auto Current, Cached Global, Manual 중 하나를 VTK lookup table과 legend 기준으로 적용한다. Cached Global은 현재 ±5 sliding-window cache만 사용한다. |
| direct VTK tool help dialog state | `VtkResultViewer` local state | 사용자가 컬러맵 또는 분석 도구의 도움말 버튼을 누른 값 | No | `colorMap`, `range`, `probe`, `profile`, `stats`, `time`, `export` 중 열린 도움말 dialog만 추적한다. 도움말은 정적 UI 설명이며 API나 분석 계산을 호출하지 않는다. |
| direct VTK analysis state | `VtkResultViewer` + `components/simulation/viewer/vtkAnalysis.ts` | 현재 렌더링 model, cached model list, 사용자의 probe/line/ROI/bin/threshold 입력 | No | point probe, line profile, histogram, ROI stats, cached phase fraction, cached mass check, CSV export는 브라우저 view model에서 계산한다. 추가 backend endpoint나 Lab Server 호출은 없다. |
| direct VTK timestep recovery state | `VtkResultViewer` | 현재 timestep, draft timestep, 마지막 ready timestep, 이동 전 timestep ref | No | 선택 timestep content 로드가 실패하면 마지막 이동 전 timestep으로 되돌리고 destructive toast로 알린다. content 실패는 viewer 내부 red fallback panel로 표시하지 않는다. |
| direct VTK timestep direct input state | `VtkResultViewer` + `components/simulation/viewer/vtkTimestepInput.ts` | 사용자가 입력한 timestep draft와 validation error | No | 0부터 마지막 timestep 사이의 정수만 commit할 수 있다. Enter 또는 적용 버튼으로 기존 `commitTimestep` 경계에 연결되며, 실제 API content 요청은 기존 current timestep 기준 ±5 sliding window cache 정책을 그대로 따른다. |
| direct VTK tools portal state | `Simulation2Page` + `VisualizationContextPanel` + `VtkResultViewer` | 우측 시각화 context panel의 DOM host | No | `/simulation2` 워크벤치에서는 color map, scalar range, probe/profile/stats/time/export UI를 중앙 viewer 내부가 아니라 우측 context panel host에 portal 렌더링한다. viewer 계산 상태와 다운로드 handler는 `VtkResultViewer`가 계속 소유한다. |
| `workflow.errorDetails` | `Simulation2Page` workflow state | Backend error envelope normalized input | No | `ApiErrorNotice`/`ApiErrorDetailsPanel`로 사용자에게 표시한다. 새 사용자 요청 시작 또는 관련 backend action 성공 시 stale notice가 남지 않도록 `null`로 정리한다. 422 validation은 draft/editing context를 유지하고 invalid field set을 파라미터 입력 강조에 사용한다. |
| workbench active tab | `components/pages/simulation/Simulation2Page.tsx` | 사용자 중앙 탭 선택과 result/visualization intent | No | 값은 `chat`, `visualization`, `resultExplorer` 중 하나다. result row 선택은 Result Explorer 탭으로, visualization open 성공은 Visualization 탭으로 전환한다. |
<<<<<<< HEAD
| workbench panel collapse state | `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx` | 사용자 좌/우 패널 toggle | No | 좌측 세션 트리와 우측 context panel 표시 여부만 제어한다. workflow/API 상태와 분리한다. |
| workbench panel width state | `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx` local state | 사용자가 데스크톱 layout에서 좌측 또는 우측 패널 경계 handle을 drag하거나 키보드로 조절한 폭 | No | 좌측 세션 트리와 우측 context panel의 grid column 폭에만 적용되는 UI-local 상태다. 중앙 workspace가 최소 폭을 유지하도록 각 패널 폭은 min/max 범위로 제한하며 workflow/API 상태와 분리한다. |
| workbench height state | `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx` local state | 사용자가 워크벤치 하단 전체 높이 handle을 drag하거나 키보드로 조절한 높이 | No | 좌측 세션 트리, 중앙 workspace, 우측 context panel의 공통 세로 높이에 적용되는 UI-local 상태다. 내부 채팅/VTK viewer 높이 handle을 두지 않고, 하단 전체 handle을 아래로 내리면 세 패널이 같은 기준으로 함께 늘어난다. |
=======
| workbench panel collapse state | `components/simulation/workbench/PfmWorkbenchLayout.tsx` | 사용자 좌/우 패널 toggle | No | 좌측 세션 트리와 우측 context panel 표시 여부만 제어한다. workflow/API 상태와 분리한다. |
| workbench panel width state | `components/simulation/workbench/PfmWorkbenchLayout.tsx` local state | 사용자가 데스크톱 layout에서 좌측 또는 우측 패널 경계 handle을 drag하거나 키보드로 조절한 폭 | No | 좌측 세션 트리와 우측 context panel의 grid column 폭에만 적용되는 UI-local 상태다. 중앙 workspace가 최소 폭을 유지하도록 각 패널 폭은 min/max 범위로 제한하며 workflow/API 상태와 분리한다. |
| workbench height state | `components/simulation/workbench/PfmWorkbenchLayout.tsx` local state | 사용자가 워크벤치 하단 전체 높이 handle을 drag하거나 키보드로 조절한 높이 | No | 좌측 세션 트리, 중앙 workspace, 우측 context panel의 공통 세로 높이에 적용되는 UI-local 상태다. 내부 채팅/VTK viewer 높이 handle을 두지 않고, 하단 전체 handle을 아래로 내리면 세 패널이 같은 기준으로 함께 늘어난다. |
>>>>>>> origin/dev
| workbench panel scroll state | Browser scroll containers in `PfmWorkbenchLayout`, `SimulationTreeSidebar`, tab views, context panels | 사용자 패널별 스크롤 위치 | No | 좌측, 중앙, 우측 패널은 조절 가능한 workbench 높이 안에서 독립적인 내부 스크롤 경계를 가진다. 중앙 `WorkbenchTabs`는 content height만 전달하고, 채팅 탭은 message timeline만 스크롤해 하단 입력 영역을 유지하며 Result Explorer 탭은 자체 content 스크롤을 가진다. 스크롤 위치는 브라우저 UI-local 상태이며 API 상태와 분리한다. |
| simulation tree expansion state | `components/simulation/workbench/SimulationTreeSidebar.tsx` | 사용자 tree row toggle, 현재 session/simulation 자동 expansion | No | chat session -> linked simulation -> selected simulation jobs 구조를 표시한다. simulation job 패널을 펼치면 해당 simulation을 선택해 cache-only job query가 실제 목록을 다시 읽도록 한다. |
| simulation tree pagination state | `components/simulation/workbench/SimulationTreeSidebar.tsx` + `useChatSessions` | backend chat session page/total response, user previous/next intent, current simulation job page | No | 세션 목록은 좌측 패널 상단 컨트롤에서 `GET /api/v1/chat-sessions?page&size` 응답의 page/total로 이동한다. 현재 simulation의 job 목록은 이미 로드된 cache-only jobs 배열을 8개 단위로 나눠 표시하고, active job이 있으면 해당 job page로 자동 보정한다. |
| chat session mutation state | `useChatSessions` + `SimulationTreeSidebar`/`ChatPanel` + `Simulation2Page` | 사용자 rename/delete intent, `PATCH/DELETE /api/v1/chat-sessions/{sessionId}` response | No | 좌측 트리는 row-level editing/deleting pending state와 rename validation error를 관리하고, 채팅 header는 현재 session title edit/delete pending state를 관리한다. rename 성공은 session/simulation 목록을 다시 읽고 현재 session이면 current chat session summary와 workflow title을 갱신한다. delete 성공은 목록을 다시 읽고 현재 session이면 workflow와 visualization state를 초기화한다. |

## Enum 값
| Enum | Value | Meaning | Terminal | Notes |
| --- | --- | --- | --- | --- |
| `JobStatus` | `submitted` | Backend에 job 제출됨 | No | queued-like. 취소 가능하지만 running spinner는 사용하지 않는다. |
| `JobStatus` | `pending` | 실행 대기 중 | No | queued-like. 취소 가능하지만 running spinner는 사용하지 않는다. |
| `JobStatus` | `running` | 실행 중 | No | active. 진행률/currentStep 표시와 취소가 가능하다. |
| `JobStatus` | `completed` | 실행 완료 | Yes | polling/WS를 종료하고 result availability를 확인한다. |
| `JobStatus` | `failed` | 실행 실패 | Yes | polling/WS를 종료하고 `errorMessage`를 표시한다. |
| `JobStatus` | `cancelled` | 사용자 또는 backend에 의해 취소됨 | Yes | polling/WS를 종료하되 partial result 가능성 때문에 result availability를 제한적으로 확인한다. |

## 상태 전이 규칙
| From | To | Trigger | Validator | Side Effects |
| --- | --- | --- | --- | --- |
| `draft` | `queued` | `submitSimulationJob(..., { autoVisualization: false })` 성공 | backend submit API | `jobId`, `jobStatus` 반영 후 job monitor WS와 polling fallback 시작 |
| any workflow error state | request/action in progress or success state | 채팅 요청 재시도, job cancel 성공, direct VTK viewer 열기/닫기 성공 | latest user intent or backend success response | 이전 `workflow.error`와 `workflow.errorDetails`를 비워 성공한 요청 뒤 과거 `ApiErrorNotice`가 남지 않게 한다. |
| `draft` | `draft` | simulation patch 또는 job submit `VALIDATION_ERROR` | backend 422 details | `workflow.errorDetails`를 저장하고 파라미터 패널/editing context를 유지한다. invalid field는 입력 border와 details panel에 표시된다. |
| `submitted` / `pending` / `running` | `cancelled` | `cancelJob(jobId)` 성공 | `isCancellableJobStatus` | local workflow를 즉시 cancelled로 반영하고 job/result/simulation list refresh |
| `submitted` / `pending` / `running` | current job state 유지 | `cancelJob(jobId)` 실패 | backend error envelope | local workflow를 거짓 cancelled로 바꾸지 않고 `workflow.errorDetails`를 표시하며 polling/WS를 유지한다. |
| `submitted` / `pending` / `running` | `completed` / `failed` / `cancelled` | `listJobEvents(jobId, { sync: true })` 후 `getJob(jobId, { sync: false })` terminal 응답 | `isTerminalJobStatus` | polling/WS 정리, result availability 확인 |
| job monitor WS active | polling fallback active | WS close/error 또는 reconnect 실패 | active job status | `listJobEvents`는 `{ sync: true }`, `getJob`은 `{ sync: false }`로 호출 |
| result row selected | selected result summary changed | 사용자 Task 표의 result 셀 click | result id exists | 상세/요약 선택 상태만 갱신. visualization 생성 없음 |
| selected result summary changed | result detail loaded | `ResultExplorerPanel` mounted with result id | result id exists | `getResult(resultId)`로 상세/기본 파일/excerpt/field 후보를 표시한다. |
| result detail loaded | result detail field candidate selected | 사용자 detail field 후보 클릭 | field name exists in result detail | Result Explorer는 field 선택 state만 갱신하고 field catalog/file API는 호출하지 않는다. |
| basic result file download requested | file download completed or action error | 사용자 기본 파일 다운로드 클릭 | file id exists | `downloadResultFile` binary helper를 사용하고 실패해도 explorer 전체 상태는 유지한다. |
| visualizable result available | direct VTK viewer active | 사용자 `시각화 열기` 명시 액션 | completed result + actual result field candidate | backend visualization session 생성 없이 `workflow.resultId`, `selectedResultField`, `fieldsAvailable`, `visualizationStatus='active'`를 설정한다. |
| selected result field changed | direct VTK cache reset | 사용자가 Result Explorer 또는 VTK viewer field 선택 변경 | selected field exists | `useVtkTimestepCache`가 result/field 변경을 감지해 metadata/content cache를 초기화하고 새 field의 timestep metadata를 조회한다. 새 field에 기존 current timestep이 있으면 유지하고, 없으면 새 field의 첫 timestep으로 보정한다. |
| direct VTK viewer active | timestep metadata refreshed | viewer mount, 10초 polling, visibility 복귀, 수동 refresh | result id + field name exists | `listResultFieldTimesteps`를 호출하고 current timestep이 유효하지 않으면 첫 timestep으로 보정한다. 10초 주기 polling은 silent background refresh라 VTK loading overlay를 켜지 않는다. |
| current timestep changed | content sliding window changed | debounced slider commit, 0부터 마지막 timestep 사이 정수 직접 입력 commit, 또는 ±1/±5 step button | timestep exists in metadata 또는 입력값에서 가장 가까운 metadata timestep | 새 buffer prefetch를 멈추고 새 current timestep content를 가장 먼저 `getResultFieldTimestepContent(...includePieces=true)`로 가져온다. 이전 current in-flight request는 buffer 우선순위로 낮추고, 선택 timestep이 이미 buffer in-flight request로 진행 중이면 abort하지 않고 current로 승격해 재사용한다. current request가 in-flight 제한에 막히는 경우에만 일부 buffer request를 abort하고, 이미 완료된 buffer response는 window 또는 retained cache budget 안에서 보관한다. `VtkResultViewer`가 current content를 렌더링한 다음 `prefetchBufferedTimesteps` intent로 주변 buffer timestep을 요청한다. 새 current content의 backend `physical_time` 또는 VTK 물리 시간 메타데이터가 있으면 viewer 상단 물리 시간 표시도 함께 갱신한다. |
| direct VTK color map state changed | VTK lookup table and scalar legend refreshed | 사용자가 color map template 선택 또는 사용자 팔레트 stop 추가/삭제/색상/위치/의미 label 변경 | stop position is 0..1 and color comes from the browser color picker | 현재 렌더링 model의 scalar range에 맞춰 `ColorTransferFunction`을 다시 만들고 색상별 의미/수치 표와 gradient marker를 갱신한다. API 서버 content/cache는 다시 요청하지 않는다. |
| direct VTK viewer background color changed | VTK renderer background refreshed | 사용자가 viewer toolbar의 background color picker를 변경 | browser color picker가 반환한 `#RRGGBB` 값 | 현재 VTK renderer background만 다시 설정하고 render window를 다시 그린다. API 서버 content/cache는 다시 요청하지 않는다. |
| direct VTK 2D lock enabled | VTK camera constrained to x-z editor axis | 사용자가 2D lock toolbar 버튼 또는 switch를 켬 | current VTK scene exists | 현재 zoom/pan 상태를 보존하면서 camera position을 focal point 기준 +Y 방향으로 제한한다. lock이 켜진 동안 pointer/wheel interaction 후에도 focal point와 distance는 유지하고 view-up의 x-z 평면 성분만 보존한다. |
| direct VTK tool help requested | tool help dialog opened | 사용자가 컬러맵 또는 분석 도구의 도움말 버튼 클릭 | known help id | 해당 도구의 사용법을 dialog로 표시한다. 닫기 전까지 열린 도움말 id만 UI-local 상태로 유지한다. |
| direct VTK viewer active | screenshot downloaded | 사용자가 PNG 버튼 클릭 | VTK render window or browser canvas exists | VTK render window `captureImages(..., { resetCamera: false })`로 현재 조작된 카메라 각도, zoom, color map, scalar range를 그대로 저장한다. 실패 시 canvas `toDataURL` fallback을 사용하며 backend screenshot helper는 호출하지 않는다. |
| direct VTK scalar range changed | lookup table, legend, histogram range refreshed | 사용자가 Auto Current/Cached Global/Manual range mode 또는 manual min/max를 적용 | min < max for manual range | VTK `ColorTransferFunction`, mapper scalar range, legend row, histogram 기준 range를 갱신한다. backend content/cache는 다시 요청하지 않는다. |
| direct VTK viewer clicked | point probe or line profile coordinate display updated | 사용자가 VTK canvas 영역 클릭 | current point cloud exists | x-z top view projection으로 nearest point를 찾고 내부 point id state를 갱신한다. 화면에는 probe와 line profile start/end를 x/y/z 좌표 형태로 표시하고, profile start/end가 모두 있으면 VTK line overlay actor를 갱신한다. |
| direct VTK cached models changed | cached phase fraction and mass check refreshed | `useVtkTimestepCache` ready cached content 변경 | cached content parses as VTR/PVTR | cached ±5 window 기준으로만 phase fraction과 mass check를 다시 계산한다. 전체 timestep 강제 로딩은 하지 않는다. |

## 인증 상태
- session, token, role, permission 상태를 여기에 기록한다.
