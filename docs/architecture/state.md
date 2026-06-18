# 상태 문서 - pfm-FE

중요한 상태 모델과 상태 전이를 이 문서에 기록한다.

## 상태 종류
| State | Owner | Source of Truth | Persisted | Notes |
| --- | --- | --- | --- | --- |
| `workflow.jobStatus` | `components/pages/Simulation2Page.tsx` | `GET /api/v1/jobs/{jobId}/events?sync=true` 후 `GET /api/v1/jobs/{jobId}?sync=false` cache-only response, submit/cancel response, WS status hint | No | UI-local workflow state. WS message는 hint이며, 실행 중 job은 event sync로 backend cache를 갱신한 뒤 `getJob(jobId, { sync: false })`를 확정 source로 읽는다. |
| job monitor connection | `Simulation2Page` refs | Browser WebSocket lifecycle | No | job monitor WS는 실행 중 job 상태 힌트를 받으며, 실패 시 polling fallback으로 전환한다. |
| job/result list state | `components/simulation/JobResultListCard.tsx` | `listSimulationJobs(simulationId, { sync: false })`, `listSimulationResults(simulationId)` | No | 사용자 자동 목록 조회는 Lab sync 비용을 피하기 위해 cache-only job query를 사용한다. |
| selected result state | `Simulation2Page` local state | 사용자가 `JobResultListCard`의 result row를 선택한 값 | No | result row 선택은 `selectedResultSummary`만 갱신하며 visualization 생성 API를 호출하지 않는다. |
| result explorer state | `components/simulation/ResultExplorerPanel.tsx` local state | `getResult`, user-triggered `listResultFields`, selected field file filters | No | result detail은 선택 시 자동 조회하지만 field catalog는 사용자 액션 전 자동 호출하지 않는다. field/file/download 오류는 panel 영역에만 표시한다. |
| selected result field state | `Simulation2Page` local state + `ResultExplorerPanel`/`VtkResultViewer` callback | 사용자가 Result Explorer 또는 VTK viewer field select에서 선택한 field | No | 선택 field가 실제 `getResult(resultId)` 후보에 있으면 direct VTK viewer field로 사용한다. |
| `workflow.visualizableResultId` | `Simulation2Page` workflow state | `listSimulationResults(simulationId)`의 최신 completed result | No | `시각화 열기` 버튼 활성화 판단에만 사용한다. 실제 표시 field는 `getResult(resultId)`의 field 후보에서 결정한다. |
| direct VTK viewer open state | `Simulation2Page` workflow state + `selectedResultField` | 사용자 `시각화 열기`/`시각화 종료` intent | No | `workflow.resultId`, `workflow.visualizationStatus='active'`, `selectedResultField`가 있으면 `ResultWorkspace`가 VTK viewer를 표시한다. backend visualization session id나 viewer URL은 사용하지 않는다. |
| direct VTK timestep cache | `components/simulation/useVtkTimestepCache.ts` | API server `timesteps` metadata and timestep content responses | No | metadata는 viewer open 동안 약 10초 주기로 polling하고, content는 current timestep 기준 ±5 window만 cache한다. window 밖 content는 버린다. |
| direct VTK render model | `components/simulation/vtkRectilinearPointCloud.ts` + `VtkResultViewer` | API server PVTR/VTR XML content | No | XML content를 point cloud view model로 변환해 VTK.js scene에 주입한다. 파싱/render 오류는 viewer-local error로 표시한다. |
| direct VTK color map state | `VtkResultViewer` + `components/simulation/vtkColorMaps.ts` | 사용자가 선택한 color map template 또는 사용자 팔레트 stop 조작 값 | No | 선택한 color map은 VTK.js lookup table과 scalar legend row 계산에만 사용한다. 변경 시 backend API나 Lab Server를 호출하지 않는다. |
| direct VTK scalar range state | `VtkResultViewer` + `components/simulation/vtkAnalysis.ts` | 사용자의 range mode/manual min/max와 현재/cached scalar range | No | Auto Current, Cached Global, Manual 중 하나를 VTK lookup table과 legend 기준으로 적용한다. Cached Global은 현재 ±5 sliding-window cache만 사용한다. |
| direct VTK analysis state | `VtkResultViewer` + `components/simulation/vtkAnalysis.ts` | 현재 렌더링 model, cached model list, 사용자의 probe/line/ROI/bin/threshold 입력 | No | point probe, line profile, histogram, ROI stats, cached phase fraction, cached mass check, CSV export는 브라우저 view model에서 계산한다. 추가 backend endpoint나 Lab Server 호출은 없다. |
| direct VTK timestep recovery state | `VtkResultViewer` | 현재 timestep, draft timestep, 마지막 ready timestep, 이동 전 timestep ref | No | 선택 timestep content 로드가 실패하면 마지막 이동 전 timestep으로 되돌리고 destructive toast로 알린다. content 실패는 viewer 내부 red fallback panel로 표시하지 않는다. |
| direct VTK tools portal state | `Simulation2Page` + `VisualizationContextPanel` + `VtkResultViewer` | 우측 시각화 context panel의 DOM host | No | `/simulation2` 워크벤치에서는 color map, scalar range, probe/profile/stats/time/export UI를 중앙 viewer 내부가 아니라 우측 context panel host에 portal 렌더링한다. viewer 계산 상태와 다운로드 handler는 `VtkResultViewer`가 계속 소유한다. |
| `workflow.errorDetails` | `Simulation2Page` workflow state | Backend error envelope normalized input | No | `ApiErrorNotice`/`ApiErrorDetailsPanel`로 사용자에게 표시한다. 새 사용자 요청 시작 또는 관련 backend action 성공 시 stale notice가 남지 않도록 `null`로 정리한다. 422 validation은 draft/editing context를 유지하고 invalid field set을 파라미터 입력 강조에 사용한다. |
| workbench active tab | `components/pages/Simulation2Page.tsx` | 사용자 중앙 탭 선택과 result/visualization intent | No | 값은 `chat`, `visualization`, `resultExplorer` 중 하나다. result row 선택은 Result Explorer 탭으로, visualization open 성공은 Visualization 탭으로 전환한다. |
| workbench panel collapse state | `components/simulation/workbench/PfmWorkbenchLayout.tsx` | 사용자 좌/우 패널 toggle | No | 좌측 세션 트리와 우측 context panel 표시 여부만 제어한다. workflow/API 상태와 분리한다. |
| workbench panel scroll state | Browser scroll containers in `PfmWorkbenchLayout`, `SimulationTreeSidebar`, tab views, context panels | 사용자 패널별 스크롤 위치 | No | 좌측, 중앙, 우측 패널은 viewport 기준 고정 workbench 높이 안에서 독립적인 내부 스크롤 경계를 가진다. 중앙 `WorkbenchTabs`는 content height만 전달하고, 채팅 탭은 message timeline만 스크롤해 하단 입력 영역을 유지하며 Result Explorer 탭은 자체 content 스크롤을 가진다. 스크롤 위치는 브라우저 UI-local 상태이며 API 상태와 분리한다. |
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
| result row selected | selected result summary changed | 사용자 result row click | result id exists | 상세/요약 선택 상태만 갱신. visualization 생성 없음 |
| selected result summary changed | result detail loaded | `ResultExplorerPanel` mounted with result id | result id exists | `getResult(resultId)`로 상세/기본 파일/excerpt/field 후보를 표시한다. |
| result detail loaded | field catalog loaded | 사용자 `필드 카탈로그` 클릭 | selected result id exists | `listResultFields(resultId)`를 1회 호출하고 field 요약을 표시한다. |
| field selected | field files loaded | 사용자 field 선택 또는 `파일 조회` 클릭 | field name exists and filters valid | `listResultFieldFiles(resultId, fieldName, filters)` 호출. `timestep`이 있으면 range query는 보내지 않는다. |
| field file download requested | file download completed or action error | 사용자 파일 다운로드 클릭 | file id exists | `downloadResultFile` binary helper를 사용하고 실패해도 explorer 전체 상태는 유지한다. |
| visualizable result available | direct VTK viewer active | 사용자 `시각화 열기` 명시 액션 | completed result + actual result field candidate | backend visualization session 생성 없이 `workflow.resultId`, `selectedResultField`, `fieldsAvailable`, `visualizationStatus='active'`를 설정한다. |
| selected result field changed | direct VTK cache reset | 사용자가 Result Explorer 또는 VTK viewer field 선택 변경 | selected field exists | `useVtkTimestepCache`가 result/field 변경을 감지해 metadata/content cache를 초기화하고 새 field의 timestep metadata를 조회한다. |
| direct VTK viewer active | timestep metadata refreshed | viewer mount, 10초 polling, visibility 복귀, 수동 refresh | result id + field name exists | `listResultFieldTimesteps`를 호출하고 current timestep이 유효하지 않으면 첫 timestep으로 보정한다. 10초 주기 polling은 silent background refresh라 VTK loading overlay를 켜지 않는다. |
| current timestep changed | content sliding window changed | debounced slider commit 또는 ±1/±5 step button | timestep exists in metadata | window 밖 cache를 버리고 새 window의 미보유 timestep만 `getResultFieldTimestepContent(...includePieces=true)`로 가져온다. |
| direct VTK color map state changed | VTK lookup table and scalar legend refreshed | 사용자가 color map template 선택 또는 사용자 팔레트 stop 추가/삭제/색상/위치 변경 | stop position is 0..1 and color comes from the browser color picker | 현재 렌더링 model의 scalar range에 맞춰 `ColorTransferFunction`을 다시 만들고 색상별 수치 표를 갱신한다. API 서버 content/cache는 다시 요청하지 않는다. |
| direct VTK viewer active | screenshot downloaded | 사용자가 PNG 버튼 클릭 | VTK render window or browser canvas exists | VTK render window `captureImages(..., { resetCamera: false })`로 현재 조작된 카메라 각도, zoom, color map, scalar range를 그대로 저장한다. 실패 시 canvas `toDataURL` fallback을 사용하며 backend screenshot helper는 호출하지 않는다. |
| direct VTK scalar range changed | lookup table, legend, histogram range refreshed | 사용자가 Auto Current/Cached Global/Manual range mode 또는 manual min/max를 적용 | min < max for manual range | VTK `ColorTransferFunction`, mapper scalar range, legend row, histogram 기준 range를 갱신한다. backend content/cache는 다시 요청하지 않는다. |
| direct VTK viewer clicked | point probe or line profile point updated | 사용자가 VTK canvas 영역 클릭 | current point cloud exists | x-z top view projection으로 nearest point를 찾고 probe state를 갱신한다. Line Profile Mode가 켜져 있으면 start/end point를 순서대로 갱신한다. |
| direct VTK cached models changed | cached phase fraction and mass check refreshed | `useVtkTimestepCache` ready cached content 변경 | cached content parses as VTR/PVTR | cached ±5 window 기준으로만 phase fraction과 mass check를 다시 계산한다. 전체 timestep 강제 로딩은 하지 않는다. |

## 인증 상태
- session, token, role, permission 상태를 여기에 기록한다.
