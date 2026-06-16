# 상태 문서 - pfm-FE

중요한 상태 모델과 상태 전이를 이 문서에 기록한다.

## 상태 종류
| State | Owner | Source of Truth | Persisted | Notes |
| --- | --- | --- | --- | --- |
| `workflow.jobStatus` | `components/pages/Simulation2Page.tsx` | `GET /api/v1/jobs/{jobId}/events?sync=true` 후 `GET /api/v1/jobs/{jobId}?sync=false` cache-only response, submit/cancel response, WS status hint | No | UI-local workflow state. WS message는 hint이며, 실행 중 job은 event sync로 backend cache를 갱신한 뒤 `getJob(jobId, { sync: false })`를 확정 source로 읽는다. |
| job monitor connection | `Simulation2Page` refs | Browser WebSocket lifecycle | No | job monitor WS와 visualization WS는 별도 ref/lifecycle로 관리한다. WS 실패 시 polling fallback으로 전환한다. |
| job/result list state | `components/simulation/JobResultListCard.tsx` | `listSimulationJobs(simulationId, { sync: false })`, `listSimulationResults(simulationId)` | No | 사용자 자동 목록 조회는 Lab sync 비용을 피하기 위해 cache-only job query를 사용한다. |
| selected result state | `Simulation2Page` local state | 사용자가 `JobResultListCard`의 result row를 선택한 값 | No | result row 선택은 `selectedResultSummary`만 갱신하며 visualization 생성 API를 호출하지 않는다. |
| result explorer state | `components/simulation/ResultExplorerPanel.tsx` local state | `getResult`, user-triggered `listResultFields`, selected field file filters | No | result detail은 선택 시 자동 조회하지만 field catalog는 사용자 액션 전 자동 호출하지 않는다. field/file/download 오류는 panel 영역에만 표시한다. |
| selected result field state | `Simulation2Page` local state + `ResultExplorerPanel` callback | 사용자가 Result Explorer에서 선택한 field | No | 선택 field가 실제 `getResult(resultId)` 후보에 있으면 visualization 생성 body의 field 우선순위 1순위로 사용한다. |
| `workflow.visualizableResultId` | `Simulation2Page` workflow state | `listSimulationResults(simulationId)`의 최신 completed result | No | `시각화 열기` 버튼 활성화 판단에만 사용한다. 실제 생성 field는 `getResult(resultId)`의 field 후보에서 결정한다. |
| visualization connection | `Simulation2Page` refs | Backend visualization resource와 browser WebSocket lifecycle | No | visualization WS는 backend proxy URL helper를 사용하며 job polling lifecycle에 종속되지 않는다. |
| visualization control state | `Simulation2Page` local state + `VisualizationControlBar` props | Backend `GET /visualizations/{id}` metadata and last successful user control action | No | field/colormap/timestep/camera/screenshot pending/error state는 UI-local이며, PATCH 성공 후 detail sync로 서버 상태를 다시 읽는다. |
| visualization action/connection error state | `Simulation2Page` local state | `updateVisualization`, screenshot, visualization WS reconnect failure | No | control/screenshot/WS 오류는 viewer 세션을 닫지 않고 `ApiErrorNotice`로 표시한다. WS `1013` 최대 재시도 후에는 “viewer는 계속 사용 가능” 안내를 남긴다. |
| `workflow.errorDetails` | `Simulation2Page` workflow state | Backend error envelope normalized input | No | `ApiErrorNotice`/`ApiErrorDetailsPanel`로 사용자에게 표시한다. 422 validation은 draft/editing context를 유지하고 invalid field set을 파라미터 입력 강조에 사용한다. |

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
| visualizable result available | visualization created | 사용자 `시각화 열기` 명시 액션 | completed result + actual result field candidate | 기존 active visualization을 닫고 `createVisualization(resultId, body)` 호출 |
| selected result field changed | visualization create field preference changed | 사용자가 Result Explorer의 field 선택 변경 | selected field exists in actual `getResult` field candidates | 선택 field가 실제 후보에 있으면 create body의 `field`로 우선 사용한다. 없으면 `phase` 또는 첫 field fallback을 사용한다. |
| visualization created | visualization metadata synced | `createVisualization` 성공 직후 | visualization id exists | `getVisualization(visualizationId)` 1회 호출로 fields/timestep metadata를 채운다. |
| visualization active | visualization control updated | 사용자가 기본 viewer control 조작 | non-empty PATCH body | `updateVisualization(visualizationId, body)` 호출 후 `getVisualization`으로 재동기화한다. |
| visualization active | screenshot downloaded | 사용자가 PNG 버튼 클릭 | active visualization id exists | `downloadVisualizationScreenshot` binary helper로 파일을 저장하며 visualization 상태는 변경하지 않는다. |

## 인증 상태
- session, token, role, permission 상태를 여기에 기록한다.
