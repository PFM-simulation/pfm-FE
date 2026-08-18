# Frontend Backend API Map

> 전체 backend 참고 계약과 현재 frontend 소비·도달성의 2026-07-11 대조 결과는 [Backend Contract Coverage Audit](./backend-contract-coverage-audit-2026-07-11.md)에 있다. 해당 문서는 비규범 감사 스냅샷이며, 이 문서의 실제 frontend helper map이나 canonical API 계약을 대신하지 않는다.

## 2026-08-09 Electric Potential Sidebar Contract

| Frontend helper/component | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `runElectricPotentialAnalysis`, `requestDohyenDerivedOutput`, `getDohyenDerivedOutputState` | `POST /api/v1/results/{resultId}/derived-outputs/dohyen`, `GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}` | 오른쪽 sidebar의 `convert to electrochemical potential energy` 클릭은 실제 output timestep label로 POST를 먼저 호출한다. POST/GET lifecycle은 camelCase allowlist, 요청 timestep 일치, 상태 enum, nullable timestamp/error shape를 API adapter에서 검증한다. POST 응답이 `queued`/`running`이면 같은 result/timestep의 GET lifecycle을 `completed`/`failed`까지 폴링한다. create timeout/network/502는 상태 GET으로만 조정하며 POST를 blind retry하지 않는다. | `lib/api/resultDerivedOutputs.test.ts`, `components/simulation/viewer/electricPotentialSource.test.ts`, `ElectricPotentialPanel.test.tsx` |
| `getDohyenDerivedOutputContent`, `loadElectricPotentialContent` | `GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content`, `GET .../content/{chunkNumber}?content_version=...` | lifecycle `completed` 뒤 canonical camelCase Dohyen manifest를 조회하고 `tool=dohyen`, 요청 timestep, 고정 `field=ElectricPotential_V`, 연속 파일 범위를 검증한다. `1..totalChunks` binary body와 네 검증 헤더를 순서대로 읽고 `files[].offsetBytes/sizeBytes`로 PVTR/VTR을 복원한 뒤 기존 viewer DTO로 변환한다. `include_pieces`/`includePieces`는 보내지 않는다. Manifest `409`는 lifecycle readiness polling, chunk version `409`는 누적 bytes 폐기 후 1회 manifest restart로 구분한다. Retryable read는 기존 최대 3회 정책을 사용한다. | `lib/api/resultDerivedOutputs.test.ts`, `lib/api/visualizationContentChunks.test.ts`, `lib/api/visualizationContentRetry.test.ts`, `components/simulation/viewer/electricPotentialSource.test.ts`, `VtkRequestCache.test.ts` |
| `ElectricPotentialPanel`, `ResultWorkspace`, `VtkResultViewer` | Dohyen derived-output endpoint family | 버튼은 exact `iP1` field가 있는 selected pane의 현재 실제 timestep으로 분석을 요청한다. 별도 popup이나 viewer를 만들지 않는다. `queued`/`running`과 completed content 로딩 동안 해당 pane의 기존 `VtkTimestepLoadingOverlay`를 재사용하고, 완료 뒤 같은 `VtkResultViewer`의 현재 timestep source를 `ElectricPotential_V` content로 교체하며 오른쪽 버튼 아래에 loaded field를 표시한다. 원본과 `ElectricPotential_V` content는 공유 `VtkRequestCache`에 field별 key로 함께 보존한다. 이때 버튼은 `convert to previous field`로 바뀌고, 복귀 클릭은 새 backend 요청 없이 derived override를 해제한다. 같은 result/timestep의 파생 cache가 있으면 재변환 클릭도 POST/lifecycle/content GET을 반복하지 않고 cache entry를 활성화한다. `ElectricPotential_V` 진입 시 `Cool warm` diverging color map을 적용하고 일반 field 복귀 시 이전 사용자 color map을 복원한다. 일반 backend Field selector에는 derived field를 삽입하지 않고, field/timestep 변경도 pane별 derived override와 loaded 상태를 해제한다. | `ElectricPotentialPanel.test.tsx`, `VisualizationContextPanel.test.tsx`, `ResultWorkspace.test.tsx`, `VtkRequestCache.test.ts`, `vtkColorMaps.test.ts` |

## 2026-08-06 Simulation Execution Request URL Contract Audit

| Contract boundary | Backend contract | Previous frontend gap | Current frontend contract |
| --- | --- | --- | --- |
| Job create resource path | `POST /api/v1/simulations/{simulationId}/jobs` | `lib/api/jobs.ts`의 path는 일치했지만 browser API client가 환경에 따라 backend absolute URL을 직접 만들었다. | Browser는 exact same-origin path를 호출하고 `app/api/v1/[...path]`가 path/query/body를 보존해 PFM backend로 전달한다. |
| PFM API origin | PFM API server가 `/api/v1/*`를 소유한다. | `NEXT_PUBLIC_PFM_LLM_URL`을 마지막 fallback으로 사용해 LLM worker에 simulation/auth path를 보낼 수 있었다. | `NEXT_PUBLIC_PFM_API_URL` 또는 legacy `NEXT_PUBLIC_PFM_API_BASE_URL`만 허용한다. 둘 다 없으면 `500 CONFIGURATION_ERROR`다. |
| Proxy failure | 공통 frontend adapter가 backend 오류를 정규화해야 한다. | Next proxy의 실제 code `UPSTREAM_FETCH_FAILED`가 문서의 `UPSTREAM_REQUEST_ERROR`와 달랐다. | `502 UPSTREAM_REQUEST_ERROR`, `details.retryable=true`로 통일한다. |
| Job body/response and state | `title`, `autoVisualization`, optional `description`/`mpiNodes`/`tdbFile`; canonical snapshot이 실행 가능해야 하고 active Job은 최대 하나다. | URL origin 경계 외 body serializer와 Job DTO/path parameter는 backend 명세와 일치했지만 terminal source를 새 session/simulation으로 복제했다. | 기존 `submitSimulationJob` DTO와 no-blind-retry/Job monitor 계약을 유지하며, active Job이 없으면 terminal 이력이 있어도 현재 `simulationId`로 순차 제출한다. |

## 2026-07-28 Historical Experiment Parameter Import

수동 파라미터 편집의 입력 템플릿 드롭다운은 세 출처로 구분한다. `Lab 서버 기본 템플릿` 그룹에는 backend가 반환한 official template 목록을 그대로 표시하고, `빈 템플릿`과 `과거 실험 기록` 그룹에는 각각 하나의 action item만 둔다. TDB 선택은 입력 템플릿 dropdown과 분리된 control이며, 수동 파라미터 편집 화면과 실행 검토 dialog가 같은 job-control 상태를 공유한다.

| Frontend helper/component | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `listHistoricalJobInputs` | `GET /api/v1/job-inputs` | `page`, `pageSize`로 본인 소유의 Lab input 조회 가능 Job만 읽는다. 목록은 Lab 원문을 선조회하지 않는다. | `lib/api/jobs.test.ts`, `HistoricalExperimentImportDialog.test.tsx` |
| `getHistoricalJobInputFile` | `GET /api/v1/jobs/{jobId}/input` | 왼쪽 Job을 선택한 시점에만 Lab이 보관한 실제 `AA_PFM_input.TXT`를 읽는다. 오른쪽에는 별도 metadata 요약 card 없이 filename header와 원문 preview만 표시하고, 원문이 panel의 남은 높이를 사용한다. | `lib/api/jobs.test.ts`, `HistoricalExperimentImportDialog.test.tsx` |
| `getHistoricalJobInputPayload` | `GET /api/v1/jobs/{jobId}/input-payload` | 파일 미리보기에 사용하지 않는다. 사용자가 `불러오기`를 누른 시점에 payload를 조회하지만 frontend는 `unmappedInputNames` 등 compatibility metadata로 선제 차단하지 않는다. 선택된 `jobId`를 backend simulation 생성 흐름에 전달하고 backend 응답을 authoritative하게 처리한다. 과거 기록 action은 Lab template 선선택이나 input-file preview 성공을 요구하지 않는다. | `lib/api/jobs.test.ts`, `HistoricalExperimentImportDialog.test.tsx` |
| `HistoricalExperimentImportDialog` | historical Job list + input file/payload | desktop은 좌측 scroll Job 목록/우측 actual input file preview, 작은 viewport는 상하 영역으로 전환한다. `불러오기`와 `취소`를 modal footer에 유지하고 close 후 template dropdown으로 focus를 복귀한다. | `HistoricalExperimentImportDialog.test.tsx`, `Simulation2Page.test.tsx` |
| `createSimulation` | `POST /api/v1/simulations` | 과거 기록 불러오기는 `{ title, chatSessionId?, sourceJobId }`를 보내고 backend가 저장한 `lab_parameter_dictionary_v1` snapshot만 editor에 hydration한다. 순차 Job 실행과 terminal parameter view는 이 endpoint를 호출하지 않고 현재 session/simulation을 유지한다. 빈 템플릿은 dictionary empty-form을 local draft로 표시할 뿐 simulation을 생성하지 않으며, 저장·실행 전 official Lab template 선택이 필요하다. | `lib/api/simulations.test.ts`, `simulationParameterMappers.test.ts`, `Simulation2Page.test.tsx` |
| `getThermodynamicDatabases`, `Simulation2Page`, `ParameterPanel`, `PreRunReviewDialog` | `GET /api/v1/thermodynamic-databases` | 공식 template이 선택되거나 실행 검토 dialog를 열면 current exact TDB filename catalog를 한 번 조회하고, 수동 파라미터 편집 화면과 실행 검토 dialog의 독립 TDB control에 같은 목록을 표시한다. 목록은 template/alloy family로 좁혀진 allowlist가 아니므로 어떤 case에서도 목록의 exact 파일명을 임의 선택할 수 있다. 선택하지 않으면 `tdbFile`을 생략해 선택 case의 기본 TDB를 사용한다. catalog 실패는 optional control의 안내로만 표시하고 기본 실행을 막지 않는다. | `lib/api/simulations.test.ts`, `ParameterPanel.test.tsx`, `PreRunReviewDialog.test.tsx`, `Simulation2Page.test.tsx` |
| `getThermodynamicDatabaseCapabilities`, `Simulation2Page`, `PeriodicTableCompositionEditor` | `GET /api/v1/thermodynamic-databases/{tdbFile}/capabilities` | 파라미터 편집 화면에서 유효 TDB가 바뀔 때 exact 파일명의 capabilities JSON을 조회한다. 응답의 `elements`와 `phases`가 선택 TDB의 동적 원소·상 메타데이터이며 `VA`, `/-`는 주기율표 입력 대상에서 제외한다. frontend filename allowlist나 로컬 TDB catalog로 지원 여부를 추정하지 않는다. | `lib/api/simulations.test.ts`, `ParameterPanel.test.tsx`, `Simulation2Page.test.tsx` |
| `getThermodynamicDatabasePreview`, `ParameterPanel` | `GET /api/v1/thermodynamic-databases/{tdbFile}/preview` | 사용자가 가능한 상 조회를 실행할 때 선택한 exact 파일명의 preview JSON을 조회하고 `content`를 프로젝트 내부 PyCalphad 계산 API에 전달한다. frontend에 복사된 TDB 파일이나 filename별 계산 whitelist를 사용하지 않는다. | `lib/api/simulations.test.ts`, `ParameterPanel.test.tsx`, `phase-calculator/test_phase_equilibrium.py` |
| `PreRunReviewDialog`, `submitSimulationJob` | `POST /api/v1/simulations/{simulationId}/jobs` | 실행 확인 dialog에서는 과거 실험 식별용 `title`(최대 200자), `description`(최대 2,000자), 입력 템플릿과 분리된 TDB 선택(파라미터 편집 화면과 공유하는 상위 소유 state), MPI 노드를 받는다. `title`은 공백 제거 후 비면 simulation title로 fallback하고, 빈 description은 생략한다. strict body에는 `title`, 선택 `description`, 선택 `tdbFile`(exact), 선택 `mpiNodes`, 그리고 `autoVisualization: false`를 보낸다. `inputTemplate/parameters`는 포함하지 않는다. canonical snapshot이 실행 가능하고 active Job이 없으면 현재 `simulationId`로 다음 Job을 제출한다. | `PreRunReviewDialog.test.tsx`, `lib/api/jobs.test.ts`, `Simulation2Page.test.tsx` |

## 2026-07-27 LLM Canonical Parameter Contract

`POST /api/v1/chat-sessions/{sessionId}/messages`는 메시지 저장 성공과 simulation parameter write 성공을 분리한다. HTTP `201`이어도 `draftUpdateAllowed=false`이면 frontend는 기존 canonical server snapshot, unsaved local parameter draft, input preview와 result context를 유지한다.

| Frontend helper/component | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `sendChatSessionMessage`, `didChatMessageUpdateSimulationDraft` | `POST /api/v1/chat-sessions/{sessionId}/messages` | Request는 `{ content }`만 보내고 helper의 10분 transport timeout을 사용한다. 응답은 assistant와 `simulationDraft`를 소비하며, `draftUpdateFailureReason`은 `missing_current_param`, `empty_current_param`, `simulation_not_editable`, `canonical_contract_downgrade`, `unchanged_parameter_echo`의 닫힌 집합이다. | `lib/api/chatSessions.test.ts` |
| `Simulation2Page` chat orchestration | chat message + simulation detail | `draftUpdateAllowed=true`일 때만 parameter draft/input preview/result cache를 무효화하고 detail의 새 canonical snapshot을 hydration한다. `false`인 no-write/downgrade 응답에서도 assistant는 표시하되 현재 local edit와 preview를 보존한다. | `components/pages/simulation/Simulation2Page.test.tsx` |
| `getEditableCanonicalSimulationParameters` | simulation detail `parameters` | 수동 PUT 또는 검증된 LLM 중 어느 경로로 저장됐는지 추정하지 않는다. exact 6-field `lab_parameter_dictionary_v1` root와 exact 3-field item, 고유 `(parameterName, occurrence)`, `string|null` literal만 editable/run contract로 사용한다. | `components/pages/simulation/simulation2/simulationParameterMappers.test.ts` |

## 2026-07-25 Lab Runtime Dynamic Parameter Contract

`/simulation2`의 수동 파라미터 흐름은 API 서버가 제공하는 current dictionary와 official template만 사용한다. 정적 raw-key catalog, client-side legacy conversion, 수동 저장용 `PATCH`, outer `parameters: null` fallback은 현재 contract에 없다.

| Frontend helper/component | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `getSimulationParameterDictionary` | `GET /api/v1/simulation-parameter-dictionary` | `mappings`는 trace metadata이며, UI/storage/wire identity는 `requestPayload.parameters[]`의 `(parameterName, occurrence)`이다. `inputName` 또는 정적 catalog로 fallback하지 않는다. | `lib/api/simulations.test.ts`, `components/pages/simulation/simulation2/simulationParameterMappers.test.ts` |
| `listSimulationInputTemplates`, `getSimulationInputTemplate` | `GET /api/v1/simulation-input-templates`, `GET /api/v1/simulation-input-templates/{inputTemplate}` | 목록 밖 template를 추정하지 않는다. 선택한 detail의 `requestPayload`에서 `alloyType`, `inputTemplate`, `inputTemplateVersion`, `parameterDictionaryVersion`, complete `parameters[]`만 수동 DTO에 복사하며 `simulationName`/`mpiNodes`는 복사하지 않는다. detail의 `tdbFile`은 수동 DTO에 복사하지 않고 TDB control의 `케이스 기본값 사용` 표시에만 사용한다. | `lib/api/simulations.test.ts`, `components/pages/simulation/simulation2/simulationParameterMappers.test.ts`, `components/pages/simulation/simulation2/ParameterPanel.test.tsx` |
| `createSimulation` in `lib/api/simulations.ts` | `POST /api/v1/simulations` | template 선택은 read/local draft 갱신만 수행한다. 수동 최초 저장 시 active chat session이 있으면 `{ title, chatSessionId }`로 같은 session에 simulation을 연결한다. Terminal simulation의 파라미터는 읽기 전용이며 Save/Run이 이 helper를 암묵적으로 호출하지 않는다. | `lib/api/simulations.test.ts`, `components/pages/simulation/Simulation2Page.test.tsx` |
| `replaceManualSimulationParameters` in `lib/api/simulations.ts` | `PUT /api/v1/simulations/{simulationId}/parameters` | `{ alloyType, inputTemplate, inputTemplateVersion?, parameterDictionaryVersion, parameters: [{ parameterName, occurrence, value: string \| null }] }` 전체 snapshot만 전송한다. raw `inputName`, `values` wrapper, old typed field와 outer `parameters: null`은 전송하지 않는다. `draft`/`ready` row에만 PUT하며 terminal snapshot은 편집하거나 replacement draft로 우회하지 않는다. Full-snapshot writer 경쟁으로 409가 나면 latest detail과 cache-only Job 목록을 재조정하고, active Job이 없는 writable row에서만 같은 idempotent snapshot을 한 번 재시도한다. 최종 409는 backend reason을 파라미터 패널과 modal alert에 표시한다. 응답 `isExecutable`, `missingFields`, `warnings`와 canonical snapshot이 authoritative하다. | `lib/api/simulations.test.ts`, `components/pages/simulation/simulation2/simulationParameterMappers.test.ts`, `components/pages/simulation/Simulation2Page.test.tsx` |
| `updateSimulation` in `lib/api/simulations.ts` | `PATCH /api/v1/simulations/{simulationId}` | legacy chat/LLM title 또는 typed draft merge 전용이다. 수동 parameter save와 pre-run synchronization은 이 helper를 호출하지 않는다. | `lib/api/simulations.test.ts` |
| `ParameterPanel`, `parameterCategories.ts`, `usePfmParameterDraftStore` | Dynamic manual parameter UI/state family | `입력 템플릿` dropdown 안에서 `Lab server templates`, `Blank template`, `Past experiment records` optgroup을 제공한다. Public `parameterName`은 사용자 승인 12개 scientific category로 묶는다. 합금 원소는 주기율표로 선택하고 첫 원소는 잔량 기준 원소, 이후 원소는 같은 순서의 weight-fraction 조성 입력으로 표시한다. 조성 입력은 decimal/E/D/명시적 `%`를 허용하고 manual PUT 직전에 canonical Lab D 표기로 바꾼다. 그 외 repeated name은 comma input으로 편집하되 comma string이나 `values` wrapper를 API에 보내지 않는다. TDB 선택은 `Simulation2Page`가 소유하는 비영속 job-control state다. `ParameterPanel`과 `PreRunReviewDialog`가 같은 값을 controlled control로 표시하지만 parameter draft/localStorage와 manual PUT body에는 저장하지 않는다. 입력마다 최종 editable snapshot을 `localStorage`에 저장하고 category/list UI metadata, TDB filename, raw key는 저장하지 않으며 검증할 수 없는 old raw-key draft는 폐기한다. | `components/pages/simulation/simulation2/ParameterPanel.test.tsx`, `components/pages/simulation/simulation2/parameterCategories.test.ts`, `components/pages/simulation/Simulation2Page.test.tsx`, `components/simulation/sessions/usePfmParameterDraftStore.test.ts` |
| `calculatePossiblePhases` in `lib/api/phaseCalculator.ts` | `GET /api/phase-calculator/config`, `POST /api/phase-calculator/possible-phases` | pfm-FE 내부 전용 계산 API다. 요청의 `database_content`는 바로 앞의 backend preview JSON에서 받은 TDB 원문이며 필수다. Python/PyCalphad는 그 원문에서 원소와 상을 파싱하므로 프로젝트 내부 filename catalog, TDB allowlist 또는 번들 파일 fallback이 없다. NdFeB의 runtime `BB`는 UI/PyCalphad 경계에서 `B`로 표시·계산되고 parameter callback에서는 다시 `BB`가 된다. 첫 합금 원소를 balance로 두고 나머지 weight fraction을 계산 요청에서만 wt%로 변환해 25–2000 °C를 25 °C 간격으로 스캔한다. 반환된 상 이름은 `Phase`/`Number of phases` 값에 반영하고 UI의 기존 상 입력 대신 읽기 전용 이름으로 표시한다. | `components/pages/simulation/simulation2/ParameterPanel.test.tsx`, `phase-calculator/test_phase_equilibrium.py` |
| `getSimulation`, `getSimulationInputPreview` | simulation detail/input-preview endpoint family | Detail의 `parameters.contract = "lab_parameter_dictionary_v1"` snapshot을 생성 출처와 무관하게 구조와 exact string/null literal 그대로 보존한다. Preview는 실제 solver input이 아니라 `lab-simulation-request.json` Lab 제출 request snapshot이다. Frontend는 backend detail이 `isExecutable=true`라고 확인한 simulation에서만 preview를 조회해, 아직 저장되지 않은 수동 draft의 예상 가능한 409와 PUT/full-snapshot writer 경쟁을 만들지 않는다. 반환된 preview는 다운로드할 수 있다. | `lib/api/simulations.test.ts`, `components/pages/simulation/Simulation2Page.test.tsx`, `components/pages/simulation/simulation2/GeneratedInputFileCard.test.tsx` |
| `PreRunReviewDialog`, `submitSimulationJob`, `listSimulationJobs` | job create/list endpoint family | 실행 검토에서 기본 title(필수, 비면 simulation title fallback)과 선택 `description`, TDB, MPI 노드를 받는다. Job POST에는 `title`, 선택 `description`, 선택 `tdbFile`, 선택 `mpiNodes`, `autoVisualization: false`를 보낸다. 이 metadata는 historical Job 목록/미리보기의 식별 정보이며 canonical parameter snapshot과 분리한다. canonical snapshot은 성공한 manual PUT, validated LLM response, 또는 검증된 historical import가 저장할 수 있다. Run 직전 PATCH/PUT 재동기화나 parameter embedding을 하지 않고, `ready`/`completed`/`failed` 상태와 무관하게 snapshot이 실행 가능하며 active Job이 없으면 현재 `simulationId`로 제출한다. `isExecutable=false`이면 preview/job backend 거부를 authoritative 오류로 표시한다. Run 클릭, dialog 확정, POST 직전에 `{ sync: false }` 목록으로 active Job 부재를 확인하고, 발견하면 POST를 생략하고 현재 Job monitor를 재개한다. timeout/network/502(HTTP 408/504 포함)면 대상 simulation의 POST 직전 job ID 기준선에 없던 attempt만 재조정하며 POST를 자동 재전송하지 않는다. Sidebar는 펼친 session의 linked simulation id로 job 목록을 `{ sync: false }` 조회하되 simulation 행은 표시하지 않고 job을 session 바로 아래에 렌더링하며, simulation id별 in-flight 요청을 독립 유지한다. | `components/pages/simulation/simulation2/PreRunReviewDialog.test.tsx`, `lib/api/jobs.test.ts`, `Simulation2Page.test.tsx`, `components/simulation/workbench/SimulationTreeSidebar.test.tsx` |
| `useJobMonitorSession`, `createJobMonitorWebSocketUrl` | `WS /api/v1/jobs/{jobId}/monitor/ws?accessToken&sync=false`, `GET /api/v1/jobs/{jobId}/events?sync=true`, `GET /api/v1/jobs/{jobId}?sync=false` | 연결 전 즉시 HTTP snapshot을 읽고 WebSocket이 열리면 첫 message로 `status`/`scalars` subscribe를 보낸다. application ping에는 pong을 응답하고 public `jobId`/`simulationId`가 current monitor identity와 같은 message만 반영한다. WebSocket message는 cache-only detail refresh 신호로 throttle 처리한다. 1008은 access token refresh 후 제한 재연결하며 연결 실패·1013·재연결 대기에는 3초 single-flight HTTP polling으로 fallback한다. terminal status는 같은 `jobId` 안에서만 sticky이며 새 `jobId`는 이전 Job의 terminal/progress/result/error state를 승계하지 않는다. | `lib/api/jobs.test.ts`, `components/pages/simulation/simulation2/workflowMappers.test.ts`, `components/pages/simulation/simulation2/useJobMonitorSession.test.tsx` |
| `listResultFieldTimesteps`, `listResultFieldTimestepLabels` | result timesteps + paginated field files | `total_timesteps`는 count hint로만 사용한다. `files`의 모든 page에서 실제 `items[].timestep` label을 수집하고 content path에 그대로 전달한다. | `lib/api/results.test.ts`, `components/simulation/viewer/VtkRequestCache.test.ts` |
| `getResultFieldTimestepContentManifest`, `getResultFieldTimestepContent` | result field timestep manifest + numbered binary chunks | Manifest는 public field/timestep/physical time, snapshot, chunk/전체 크기와 PVTR/VTR byte 범위만 반환한다. Adapter가 `1..total_chunks`를 same-origin chunk endpoint에서 순서대로 읽고 MIME·version·번호·총수·`Content-Range`·body 길이를 검증한 뒤 파일 범위로 UTF-8 XML을 복원한다. Chunk `409`는 누적 bytes를 폐기하고 manifest부터 1회 다시 시작한다. Retryable read는 250/500/1000 ms backoff로 최대 3회 재시도한다. | `lib/api/results.test.ts`, `lib/api/visualizationContentChunks.test.ts`, `lib/api/visualizationContentRetry.test.ts`, `app/api/v1/[...path]/route.test.ts` |
| `lib/api/visualizations.ts` | backend visualization session endpoint family | `created`/`active`만 제어 가능하다. `closing`/`closed`/`failed`는 control/screenshot/close를 비활성화하고 nullable `websocketUrl`, failed `errorMessage`를 처리한다. Update explicit null은 transport 전에 거부한다. Create timeout/network/502는 result detail 재조회 후에도 확인되지 않으면 “결과 불확실”로 잠그고 명시적 확인 전에는 재전송하지 않는다. | `lib/api/visualizations.test.ts`, `lib/api/errors.test.ts`, `components/pages/admin/adminPanels.test.tsx` |
| `lib/apiClient.ts` FastAPI normalization | 공통 422 error envelope | 원본 진단 경로는 `sourceField`에 보존한다. Parameter editor는 `inputTemplate`, `inputTemplateVersion`, `parameterDictionaryVersion`, and `(parameterName, occurrence)` validation만 현재 manual control에 연결하며 `parameters.contract`나 `inputName` control을 만들지 않는다. | `lib/apiClient.test.ts`, `components/pages/simulation/simulation2/ParameterPanel.test.tsx` |

> 프론트는 최신 `specification.md`의 dynamic dictionary/template response, manual PUT request, validated LLM canonical response와 historical input payload를 소비한다. Legacy typed shape conversion은 backend의 atomic lazy migration 책임이며 frontend adapter는 raw key를 만들거나 legacy payload를 null로 clear하지 않는다. Job POST는 필수 `{ title, autoVisualization }`와 확인된 optional `description`/`tdbFile` control만 직렬화한다.

[Lab Simulation Parameter Dictionary](./simulation-parameter-catalog.md)는 runtime parameter name list가 아니라 frontend identity, template-copy, literal-preservation 경계를 설명한다. `EditableSimulationParameters`는 UI view model이며 request body에 같은 이름의 wrapper를 만들지 않는다.

Result summary에서 `appDirectory`를 기대하거나 표시하지 않는다. Lab composite와 visualization export 계약은 backend specification에 존재하지만 현재 direct VTK 중심 frontend adapter에는 포함하지 않는다. 제품 요구가 생기면 해당 계약을 별도 작업으로 연결한다.

## 2026-07-11 Feedback Features

Feedback features are exposed only to authenticated users whose role is `admin` or `kmu_cmsl`. The role check is centralized in `lib/api/feedbackForms.ts` via `canUseFeedbackFeature(role)`, and UI controls are hidden for all other roles.

- AI response feedback: `components/pages/simulation/simulation2/ChatPanel.tsx` renders Like/Dislike controls under assistant messages only when the current chat session id exists, the assistant message has a backend `messageId`, and `canUseFeedbackFeature(userRole)` is true. The controls call `saveChatMessageFeedback(sessionId, messageId, { feedbackType })`; the component does not construct endpoint strings.
- Terminal job sheet prompt: `components/pages/simulation/Simulation2Page.tsx` watches `workflow.jobId` and terminal `workflow.jobStatus` values (`completed`, `failed`, `cancelled`). For eligible roles it opens the "피드백을 남기겠습니까?" prompt once per job id and routes accepted prompts to `/simulation2/feedback-sheet?jobId={jobId}`.
- Direct sheet entry: `components/pages/simulation/Simulation2Page.tsx` also renders a toolbar `Sheet` button for `admin` and `kmu_cmsl` users so KMU_CMSL users can open the sheet without waiting for the terminal-job prompt. When the current workflow has a job id, it routes to `/simulation2/feedback-sheet?jobId={jobId}`; otherwise it opens `/simulation2/feedback-sheet`.
- Job Explorer sheet entry: `components/simulation/results/JobResultListCard.tsx` renders a row-level feedback sheet action only when `Simulation2Page` passes an eligible role flag and the job status is terminal (`completed`, `failed`, `cancelled`). The row action routes through the parent callback to `/simulation2/feedback-sheet?jobId={jobId}`, so users can answer feedback for already finished experiments from the job list.
- Admin feedback sheets tab: `components/pages/admin/AdminPage3.tsx` exposes `/cmsl20043?tab=feedback-sheets` for admins and embeds `FeedbackSheetPage` in `manager` mode to create sheets from a single create button and edit selected sheet/form metadata through the same API helper boundary. Admins do not create or enter job ids while defining sheets.
- Feedback sheet page: `app/simulation2/feedback-sheet/page.tsx` uses `ProtectedPfmRoute`, passes the URL/session `jobId` to `FeedbackSheetPage`, and selects `experimenter` mode. It lists admin-created forms without auto-selecting one, keeps the carried job id as internal list/save context, and sends that id when the experimenter creates a row. The page does not display or expose Job ID controls. It renders only the fixed five feedback columns (`합금`, `조성`, `테스트 목적`, `버그 리포트`, `실패 예상 원인`) without Row/Author/Action metadata columns, row/column counters, spreadsheet coordinates, fixed-column diagnostics, or form-management controls. Selecting another sheet auto-saves unsaved editable row values and a pending new row through `lib/api/feedbackForms.ts` before loading the next sheet.
- Sheet API helper: `lib/api/feedbackForms.ts` owns the `/api/v1/feedback-forms` form, column, and row endpoint family. Path segments are encoded through `encodePathSegment`; list calls use `withQuery`; row values are sent as `Record<string, string>`.
- Fixed column bootstrap: only `FeedbackSheetPage` `manager` mode calls `createFeedbackFormColumn` through `lib/api/feedbackForms.ts` when a selected form is missing one of the five standard columns. `experimenter` mode never mutates form or column metadata.
- Row ownership: `FeedbackSheetPage` renders edit/delete controls only for rows whose `authorUserId` matches the current authenticated user id. Backend authorization still remains authoritative.

Related tests:

| Frontend helper/component | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `saveChatMessageFeedback` in `lib/api/chatSessions.ts` | `/api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback` | `PUT` body is `{ feedbackType: "LIKE" | "DISLIKE" }`; session and message ids are path-encoded. | `lib/api/chatSessions.test.ts`, `components/pages/simulation/Simulation2Page.test.tsx` |
| `lib/api/feedbackForms.ts` | `/api/v1/feedback-forms`, `/columns`, `/rows` | form/column/row DTOs stay in API helper types; row list uses `page`, `size`, optional `jobId`, optional `authorUserId`; row values are string records. `listAllFeedbackForms`/`listAllFeedbackFormRows`는 응답 `total`까지 `size=100`(서버 상한)으로 순회해 전체를 수집한다. 시트 화면과 실험 대시보드 annotation은 부분 페이지를 쓰면 21번째 시트/51번째 응답이 조용히 누락되므로 이 순회 helper를 사용한다. | `lib/api/feedbackForms.test.ts` |

## 2026-06-29 Admin Console Consolidation

관리자 콘솔의 단일 진입점은 `/cmsl20043`이며 `AdminPage3`가 tab shell과 admin guard를 소유한다. 기존 `/cmsl2004`와 `/cmsl20042`는 backend 호출을 직접 시작하지 않고 각각 CMS 게시물 탭과 CMS 콘텐츠 탭으로 리다이렉트한다.

- Admin guard: `AdminPage3`가 `getCurrentAccount()`로 `GET /api/v1/auth/me`를 호출하고 `role === "admin"` 및 `status === "active"`를 확인한다.
- Admin operations: System, Requests, Users, Simulations 탭은 기존 `lib/api/admin.ts` helper family를 그대로 사용한다.
- CMS Posts tab: embedded `AdminPage`가 공지/갤러리/논문 게시물을 생성하고, 같은 탭에서 `collectAllCmsRecords`, `deleteCmsRecord`, 기존 edit form의 `updateCmsRecord`를 통해 목록/편집/삭제를 수행한다.
- CMS Content tab: embedded `AdminPage2`와 `components/pages/cms/*` form이 `lib/api/cms.ts` helper로 public/admin CMS endpoint family를 호출한다.
- Auth page: `/pfm_chat/login`의 `LoginPage`만 로그인, 이메일 인증, 비밀번호 재설정 UI를 소유한다. `/forgot-password`와 `/reset-password`는 이 login page로 리다이렉트하며 별도 auth page component를 유지하지 않는다.

## 2026-06-29 CMS Backend API Migration

CMS public/admin 화면은 API 서버의 MySQL 기반 CMS contract만 사용한다. API 서버 CMS contract는 `lib/api/cms.ts`가 담당하며, 화면 컴포넌트는 `pageKey`, `resourceName`, `contentId`, form data만 넘긴다.

- Public page content: `getCmsPageContent(pageKey)`가 `GET /api/v1/cms/pages/{pageKey}`를 호출한다.
- Public resource 목록/단건: `listCmsRecords`, `collectAllCmsRecords`, `getCmsRecordData`가 `GET /api/v1/cms/{resourceName}` family를 호출하고 `{ resource, id, data, createdAt }` wrapper를 기존 CMS UI record shape으로 평탄화한다.
- Page list는 backend 배포 차이를 고려해 `[{ pageKey, content, updatedAt }]` 배열과 `{ items: [...] }` wrapper를 모두 정규화하고, `updatedAt`과 resource의 `createdAt`/`updatedAt`은 nullable 계약으로 다룬다. CMS `contentId`와 `assetId` path는 route에서 넘어오는 숫자 문자열을 허용하되 adapter에서 양의 정수 형식을 검증한 뒤 요청한다.
- `collectAllCmsRecords`는 첫 page 응답의 `size`가 `0` 또는 유효하지 않은 값이면 요청 size `100`을 fallback으로 사용하고, 서버가 더 작은 유효 page size를 반환하면 후속 page 요청도 그 page size로 맞춘다.
- Admin page 수정: `updateCmsPageContent(pageKey, content)`가 `{ content }` body로 `PATCH /api/v1/admin/cms/pages/{pageKey}`를 호출한다.
- Admin asset manager: `/cmsl20043?tab=cms-assets`의 `AdminCmsAssetsPanel`은 `CmsAssetBrowser`를 렌더링하고 `lib/api/cms.ts`의 asset helper만 사용한다. 폴더 UI는 `sourceRelativePath`에서 계산하고, 이미지 전용 선택 팝업은 `contentTypePrefix=image/` query로 목록을 좁힌다. 파일명 변경은 `updateCmsAsset(assetId, { fileName })`, 폴더 이동은 `updateCmsAsset(assetId, { sourceRelativePath })`로 처리한다.
- Admin file input: `components/pages/admin/AdminPage.tsx`, board edit page, CMS content edit form은 로컬 file input을 직접 저장하지 않고 `CmsAssetPickerDialog`를 연다. 팝업에서 로컬 파일은 저장 폴더 선택 팝업으로 대상 `sourceRelativePath`를 확정한 뒤 `uploadCmsAsset`으로 `/api/v1/admin/cms/assets/uploads`에 업로드하고, 선택된 asset ID를 `attachment_asset_ids`, `thumbnail_asset_id`, `image_asset_id`로 저장하거나 HTML 본문에 `/api/v1/cms/assets/{assetId}/content`를 삽입한다.
- Admin resource 생성/수정/삭제: `createCmsRecord`, `updateCmsRecord`, `deleteCmsRecord`가 `{ data }` body와 encoded path segment를 책임진다. 생성/수정 helper는 backend가 허용하지 않는 legacy media field(`image_url`, `thumbnail_url`, `attachments`)를 request body에서 제거한다.
- CMS admin 진입과 관리자 버튼 표시는 `useCmsAdminUser`의 `GET /api/v1/auth/me` 결과 `role === "admin"`으로 판단한다.
- 별도 Supabase SDK는 사용하지 않는다. 기존 데이터가 `thumbnail_asset_id`, `image_asset_id`, `attachment_asset_ids` 같은 asset id 필드로 내려오면 public binary는 `GET /api/v1/cms/assets/{assetId}/content`로 읽고, 새 admin 파일 입력도 CMS asset ID field를 우선 저장한다.
- CMS public adapter는 response `data`와 page `content` 내부 값을 제거하지 않는다. Admin resource mutation helper는 legacy media field를 저장 payload에서 제거한다. 렌더링 경계의 `resolveCmsAssetContentUrl`/`getCmsMediaUrl`은 asset id를 `/api/v1/cms/assets/{assetId}/content` URL로 변환하고, legacy URL 문자열이 남아 있으면 `resolveCmsAssetUrl`/`resolveCmsHtmlAssetUrls`가 backend-relative asset path를 `NEXT_PUBLIC_PFM_API_URL` 또는 `NEXT_PUBLIC_PFM_API_BASE_URL` origin으로 보정한다.
- Gallery list와 home latest news gallery thumbnail은 `thumbnail_asset_id`를 우선 사용하고, 값이 없을 때만 `thumbnail_url` legacy field를 fallback으로 사용한다.
- People members public UI는 `image_asset_id`를 우선 사용하고, 값이 없을 때만 `image_url` legacy field를 fallback으로 사용한다. Professor page content는 `profile_image_asset_id`를 우선 사용하고, 값이 없을 때 `profile_image_url`을 fallback으로 사용한다.
- Gallery create/edit UI는 대표 이미지를 CMS asset picker로 받고 저장 payload는 `thumbnail_asset_id`를 우선 사용한다. Editor 본문 이미지/첨부 삽입은 CMS asset content path를 사용한다.
- Publication, project, member, popup create/edit UI는 새 이미지 파일을 CMS asset picker로 선택하고 `image_asset_id` 또는 `thumbnail_asset_id`를 저장한다. Notice 첨부는 `attachment_asset_ids` 배열을 저장한다. 기존 legacy URL field는 이미 저장된 데이터 표시 fallback으로만 유지한다.
- Home page editor는 capability/topic/highlight 이미지에 asset ID 보조 필드를 노출하지 않고 URL 입력만 유지한다.
- API 서버 origin 환경 변수는 `NEXT_PUBLIC_PFM_API_URL`과 migration guide의 `NEXT_PUBLIC_PFM_API_BASE_URL`을 지원한다. 값 끝에 실수로 `/api/v1`이 포함되어도 proxy가 origin base로 정규화한다. 둘 다 없으면 JSON proxy는 `500 CONFIGURATION_ERROR`를 반환하고, absolute asset URL resolver는 빈 값을 반환할 수 있다.
- Browser의 PFM JSON 요청은 auth/simulation/CMS 구분 없이 same-origin `app/api/v1/[...path]/route.ts`를 거친다. Proxy가 backend에 도달하지 못하면 `502 UPSTREAM_REQUEST_ERROR`와 `details.retryable=true`를 반환하며 upstream URL/원본 예외는 노출하지 않는다.
- Home의 기존 5개 public CMS read는 하나라도 실패하면 명시적 error/retry 상태로 종료한다. API 실패를 uncaught rejection이나 `pageContent=null` 영구 loading으로 남기지 않는다.
- Backend가 없는 local route smoke는 명세 형태의 public CMS page/list fixture를 사용한다. `NEXT_PUBLIC_PFM_API_URL` 또는 `NEXT_PUBLIC_PFM_API_BASE_URL` 중 실제 값이 있으면 fixture를 사용하지 않는다. LLM worker URL은 backend 존재 판정에 사용하지 않는다.
- Feedback Form endpoint family와 assistant message feedback endpoint는 `lib/api/feedbackForms.ts`와 `lib/api/chatSessions.ts`를 통해 실제 소비하므로 canonical endpoint 집합에 포함한다. 2026-07-11 coverage audit의 당시 reference-only 판정은 역사적 감사 스냅샷으로만 유지한다.

관련 helper:

| Frontend helper | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `lib/api/cms.ts` | `/api/v1/cms/pages`, `/api/v1/cms/{resourceName}`, `/api/v1/admin/cms/pages`, `/api/v1/admin/cms/assets`, `/api/v1/admin/cms/assets/uploads`, `/api/v1/admin/cms/{resourceName}` | resource list query는 확인된 `page`, `size`, `active`만 사용한다. Admin page body는 `{ content }`, admin asset list는 `page`, `size`, `search`, `path`, `contentTypePrefix`, upload는 multipart `file/sourceRelativePath/contentType`, update는 `{ fileName?, sourceRelativePath? }`, import는 `{ sourceRelativePath, contentType? }` 또는 `{ items }`, admin resource body는 legacy media field를 제외한 `{ data }`만 전송한다. | `lib/api/cms.test.ts` |
| `lib/cmsUtils.ts` | `/api/v1/cms/assets/{assetId}/content` | 렌더링 경계에서 CMS asset id를 public binary content URL로 변환한다. Legacy URL 문자열은 fallback으로만 사용한다. | `lib/cmsUtils.test.ts` |
| `components/pages/cms/CmsAssetPickerDialog.tsx` | `/api/v1/admin/cms/assets`, `/api/v1/admin/cms/assets/uploads`, `/api/v1/cms/assets/{assetId}/content` | 파일 관련 사용자 intent는 팝업 안에서 CMS upload/select를 거친다. 로컬 파일 업로드는 저장 폴더 선택 팝업에서 확정한 `sourceRelativePath`로만 수행하고, 상위 편집 화면에는 선택된 `CmsAssetDto`만 전달한다. | TypeScript check |
| `hooks/useCmsAdminUser.ts` | `/api/v1/auth/me` | 저장된 access token이 있을 때만 현재 사용자를 조회하고 `role === "admin"`만 CMS admin으로 노출한다. | TypeScript check |

## 2026-07-06 Node Monitoring

Node monitoring은 API 서버의 node monitoring proxy만 사용한다. `/cmsl20043` 관리자 콘솔의 System 탭은 node count와 CPU usage만 표시한다. `/simulation2`는 `/auth/me` 응답의 `role`이 `admin` 또는 `kmu_cmsl`일 때만 `Nodes` 탭을 렌더링한다. 일반 `user`는 해당 탭을 볼 수 없다. `kmu_cmsl`은 관리자 콘솔/CMS에 접근할 수 없지만 node monitoring과 role-gated Feedback Form 화면을 사용할 수 있다.

| Frontend helper | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `lib/api/nodeMonitoring.ts` | `/api/v1/admin/nodes/count`, `/api/v1/admin/nodes/cpu-usage` | request body와 query를 보내지 않는다. 응답 DTO는 `totalNodes`, `checkedAt`, `reservedCpusPerNode`, `nodes[]` camelCase contract 그대로 사용한다. | `lib/api/nodeMonitoring.test.ts` |
| `hooks/useNodeMonitoringQueries.ts` | node monitoring helper | 활성화된 화면에서만 15초 stale/refetch interval로 count와 CPU usage를 조회한다. | TypeScript check |
| `components/node-monitoring/*` | node monitoring helper | endpoint 문자열을 만들지 않고 query hook 결과를 표시한다. | `components/pages/admin/adminPanels.test.tsx` |

## 2026-06-22 Login Email Verification

이메일 인증이 완료되지 않은 승인 계정은 `/api/v1/auth/login` 성공 후 바로 `/simulation2`로 이동하지 않는다. `LoginPage`는 login 응답의 `user.emailVerified=false`를 확인하면 이메일 인증 모달을 열고, 인증 코드 발송/확인은 `lib/auth.ts` helper만 호출한다.

- `requestEmailVerification`은 `POST /api/v1/auth/email-verifications`를 호출한다.
- `confirmEmailVerification`은 `POST /api/v1/auth/email-verifications/confirm`을 호출한다.
- 두 helper는 `apiRequest`/`authFetch` 경계를 사용하므로 login 직후 저장된 access token이 `Authorization` header로 전달된다.
- 사용자가 인증 모달을 닫거나 `다시 로그인`을 누르면 임시 저장된 token pair를 삭제한다.
- `ProtectedPfmRoute`와 login-page redirect guard는 `GET /api/v1/auth/me` 결과의 `emailVerified`가 `true`인 경우에만 PFM 워크벤치를 인증 완료 상태로 본다.
- `requestPasswordResetCode`와 `resetPassword`는 명세상 public endpoint이므로 `publicApiRequest`를 사용해 저장된 access token을 header로 보내지 않는다.
- 비밀번호 재설정 코드 전용 검증 endpoint는 없으므로, `LoginPage`는 코드 발송 요청이 수락되면 재설정 form을 노출하고 `POST /api/v1/auth/password-resets`에서 코드 유효성과 새 비밀번호 저장을 함께 검증한다.
- 이메일 인증 오류는 backend error code를 먼저 분류한다. `EMAIL_VERIFICATION_NOT_REQUIRED`, `EMAIL_ALREADY_VERIFIED`, `EMAIL_ALREADY_USED`, `EMAIL_VERIFICATION_CODE_INVALID`를 사용자 메시지로 변환하고, 식별되지 않은 409/400/422에만 status fallback을 적용한다.

관련 helper:

| Frontend helper | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `lib/auth.ts` | `/api/v1/auth/login`, `/api/v1/auth/me`, `/api/v1/auth/email-verifications`, `/api/v1/auth/password-reset-codes`, `/api/v1/auth/password-resets` | login 응답의 token pair를 저장하되 `emailVerified=false`면 UI modal 인증 흐름으로 전환한다. Email verification body는 `{ email }`, confirm body는 `{ email, code }`만 전송한다. Password reset body는 `{ userId, email }`와 `{ userId, email, code, newPassword }`만 전송한다. | `lib/auth.test.ts`, `lib/apiClient.test.ts`, `components/pages/auth/LoginPage.test.tsx`, `components/pages/simulation/simulation2/pfmAuthGate.test.tsx` |

## 2026-06-22 VTK Custom Field

사용자 지정 VTK field는 frontend view-model 기능이다. 새 backend endpoint를 추가하지 않고, `/simulation2` direct VTK viewer가 이미 사용하는 result field metadata/content helper를 그대로 사용한다.

- 수식 검증과 AST 생성은 `components/simulation/viewer/vtkCustomField.ts`에서 수행한다.
- 선택 가능한 field에 없는 identifier가 수식에 포함되면 `lib/api/*` helper를 호출하지 않고 selector에서 오류를 표시한다.
- 수식에 포함된 첫 번째 source field는 기존 `useVtkTimestepCache` 기준 field로 metadata와 current/cache window를 로드한다.
- 두 번째 이후 source field는 `useVtkSupplementalFieldCache`가 같은 cache window 안에서 `getResultFieldTimestepContent`를 호출한다.
- 호출되는 backend endpoint family는 기존 direct VTK content 계약과 동일하다.

관련 helper:

| Frontend helper | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `components/simulation/viewer/useVtkSupplementalFieldCache.ts` | timestep content manifest + numbered chunk endpoint family | 사용자 지정 field 수식에 필요한 추가 source field만 같은 timestep window에서 로드한다. Endpoint, binary/header 검증과 파일 복원은 `lib/api/results.ts` 뒤에 두며 UI hook은 기존 viewer content DTO만 소비한다. | `components/simulation/viewer/vtkCustomField.test.ts`, `lib/api/visualizationContentChunks.test.ts` |

## 2026-06-19 Visualization Split View

Split visualization is a frontend layout feature only. It does not add backend endpoints, does not create backend visualization sessions, and does not use `lib/api/visualizations.ts` for the `/simulation2` direct viewer. Each visible split pane owns an independent `VtkResultViewer` and therefore uses the existing `lib/api/results.ts` direct VTK helper path for metadata and timestep content:

- `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps`
- `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content`
- `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content/{chunkNumber}?content_version=...`

The right context panel controls the selected pane. Changing split mode, pane selection, or split handle size is local UI state and does not change API contracts.

## 2026-06-19 Color Map Tool Tab

Moving Color Map into the `Analysis / Tools` tab set is a frontend presentation change only. It keeps the existing VTK.js lookup table and local color legend behavior and does not add or change backend API calls.

이 문서는 pfm-FE 프론트엔드가 PFM backend API를 어떤 helper 경계로 호출하는지 기록한다.
상세 backend 계약서는 `docs/api/specification.md`와 backend 명세를 기준으로 하며, 이 문서는 프론트 사용 맵과 회귀 테스트 기준만 둔다.

## 검증 명령

필수 회귀 검증:

```bash
npm run test:run
npx tsc --noEmit --pretty false
```

Phase 7 경계 검증:

```bash
npm run test:boundaries
```

`test:boundaries`는 `components/pages/simulation/Simulation2Page.tsx`가 job/result/visualization/simulation endpoint를 직접 조립하거나 `apiRequest`/`authFetch`를 직접 호출하는 회귀를 막는다.

## 공통 Helper

| Helper | Responsibility | Test |
| --- | --- | --- |
| `lib/api/http.ts` | path segment encoding, query serialization, binary download, backend WebSocket URL, keepalive request | `lib/api/http.test.ts` |
| `lib/apiClient.ts` | JSON request, auth header, token refresh, `X-New-Access-Token`, API base URL validation | `lib/apiClient.test.ts` |
| `lib/api/errors.ts` | backend error envelope, `ApiError`, unknown error를 user/admin 표시용 normalized model로 변환하고 details redaction 수행 | `lib/api/errors.test.ts`, `components/common/ApiErrorDetailsPanel.test.tsx` |

원칙:

- UI 파일은 endpoint 문자열, query string, binary download 처리, WebSocket URL을 직접 만들지 않는다.
- path segment는 helper 내부에서 `encodePathSegment`로 encode한다.
- binary download는 `downloadBinary`를 사용해 filename/content type/error envelope을 보존한다.
- WebSocket은 backend proxy URL helper를 사용한다.
- error details는 UI에서 직접 파싱하지 않고 `normalizeApiError`와 `ApiErrorNotice`/`ApiErrorDetailsPanel`로 표시한다.
- Trame 세션 제어(`refresh`/`latest`/`field`/`timestep`/`colormap`/`view`/`camera-preset`/`representation`/`view-state`/`time`/`time/control`/`animation`/`composite`)와 export(`exports` 생성/상태/manifest/cancel/download/files)는 `lib/api/visualizations.ts` 어댑터가 소유하고 관리자 콘솔의 `AdminVisualizationSessionPanel` 에서 소비한다. 단일 값 제어(`field`/`timestep`/`colormap`/`view`)는 명시적 null 이 422 라 값이 없으면 빈 body 를 보낸다. `time/control` 의 `action: 'set'` 은 `timestep` 이 필수이며 어댑터가 사전 거부한다. `composite` 는 POST body 가 있는 바이너리 응답이라 `downloadBinary(path, fallback, { method, body })` 를 사용한다. export artifact 의 `relative_path` 는 `/` 를 보존하며 segment 별로 인코딩한다. export 생성은 timeout 뒤 blind retry 를 하지 않는다.
- 시각화 제어 계약 값(`VISUALIZATION_VIEW_ANGLES`/`REPRESENTATIONS`/`SCALAR_RANGE_MODES`/`CAMERA_PRESETS`/`EXPORT_TYPES`)은 API 계층(`lib/api/visualizations.ts`)이 소유하고 `components/simulation/viewer/visualizationConstants.ts` 가 재노출한다. UI 가 계약 값을 따로 선언하지 않는다.
- `GET /api/v1/system/health`, `GET /api/v1/system/ready` adapter는 backend 계약 호환을 위해 남아 있지만 관리자 UI에서는 호출하지 않는다.
- `lib/api/errors.ts`의 `ApiErrorCode`/`ERROR_TITLES`/`getCategory`는 백엔드 명세의 공통·도메인 error code를 모두 포함한다. 이메일 인증/SMTP, Lab 카탈로그 및 historical input 일시 불가(503 `LAB_*_UNAVAILABLE`, `HISTORICAL_INPUT_UNAVAILABLE`), `UPSTREAM_LAB_CONTRACT_ERROR`, `LAB_IDENTIFIER_MISSING`, `CHAT_SESSION_REQUIRED`, `LEGACY_PARAMETER_MIGRATION_*`, `PAYLOAD_TOO_LARGE`(413), `SUPABASE_STORAGE_URL_FORBIDDEN`이 여기에 속한다. 503 계열은 `upstream` category로 분류해 "일시적 장애·재시도 가능"으로 안내한다. 단 `isAmbiguousCreateError`는 503을 포함하지 않는다 — Lab 제출 전 확정 실패라 원격 리소스가 생성되지 않았음이 보장되므로 "제출 결과 불확실" 경로를 타지 않는다. `details.missingAssetIds`와 `upstreamDetail`은 진단 항목으로 노출된다.
- FastAPI 기본 422 `{ detail: [...] }` 응답은 `lib/apiClient.ts`에서 `VALIDATION_ERROR` envelope로 변환해 `invalidFields`와 `validationErrors`를 보존한다.

## Resource Helper Map

| Frontend helper | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `lib/api/chatSessions.ts` | `/api/v1/chat-sessions` | title/page/size query, create/update title DTO, delete request, message DTO를 helper에서 만든다. LLM 응답 생성을 포함하는 `POST /chat-sessions/{id}/messages` 호출은 10분 transport timeout을 적용한다. | `lib/api/chatSessions.test.ts`, `components/simulation/sessions/SessionListCard.test.tsx` |
| `lib/api/simulations.ts` | `/api/v1/simulation-parameter-dictionary`, `/api/v1/simulation-input-templates`, `/api/v1/simulations` | dynamic dictionary/template reads, simulation create/detail, legacy PATCH, manual parameter PUT, and input-preview DTOs are owned here. It preserves public `(parameterName, occurrence)` identities and exact `string|null` literals, keeps `lab-simulation-request.json` preview filename at the adapter boundary, and does not normalize a manual snapshot into raw keys. Job/result wrappers delegate to their dedicated helpers. | `lib/api/simulations.test.ts`, `components/pages/simulation/simulation2/simulationParameterMappers.test.ts` |
| `lib/api/jobs.ts` | `/api/v1/simulations/{simulationId}/jobs`, `/api/v1/jobs/{jobId}`, `/api/v1/jobs/{jobId}/monitor/ws` | 자동 job list/detail 호출은 `{ sync: false }`를 명시한다. active Job event polling은 `{ sync: true }`를 명시하고 submit body에는 `autoVisualization`을 명시한다. monitor WebSocket URL은 encoded `jobId`, JWT query, explicit `sync`로 adapter에서 만들며 UI가 endpoint나 token query를 조립하지 않는다. canonical snapshot이 실행 가능하고 active Job이 없으면 terminal 이력이 있어도 같은 `simulationId`로 다음 Job을 제출한다. active Job이 있으면 UI가 명시적 종료 확인 뒤 `cancelJob(jobId)`을 호출하며, `cancelled` 응답에서만 같은 `simulationId`의 다음 Job POST를 계속한다. 이 경로는 session/simulation create helper를 호출하지 않는다. Create timeout/network/502(HTTP 408/504 포함)는 POST 직전 기준선에 없던 attempt만 재조정하고 POST를 blind retry하지 않는다. terminal 상태는 같은 `jobId`의 stale non-terminal 응답으로 회귀시키지 않는다. | `lib/api/jobs.test.ts`, `components/pages/simulation/Simulation2Page.test.tsx`, `components/pages/simulation/simulation2/useJobMonitorSession.test.tsx` |
| `lib/api/results.ts` | `/api/v1/simulations/{simulationId}/results`, `/api/v1/results/{resultId}` | result list/detail에는 명세 외 `sync` query를 붙이지 않는다. User Result Explorer는 field catalog와 field file lookup/download UI를 제공하지 않고 result detail에 포함된 field 후보만 시각화 field 선택에 사용한다. VTK metadata adapter는 `total_timesteps`로 label을 생성하지 않고 paginated `/fields/{fieldName}/files`의 `items[].timestep`을 수집한다. Content helper에는 실제 label을 넘기며 응답을 public VTK 필드로 allowlist해 private identity를 제거한다. `physical_time`은 현재 timestep의 실제 물리 시간으로 우선 사용한다. | `lib/api/results.test.ts`, `components/simulation/viewer/VtkRequestCache.test.ts`, `components/simulation/viewer/useVtkTimestepCache.test.ts`, `components/simulation/viewer/vtkRectilinearPointCloud.test.ts` |
| `lib/api/visualizations.ts` | `/api/v1/results/{resultId}/visualizations`, `/api/v1/visualizations/{visualizationId}` | backend visualization session helper는 관리자/legacy 호환 경계로 유지한다. `created`/`active`만 제어 가능하며 explicit null update를 거부한다. `closing`/`closed`/`failed`에서는 action을 비활성화하고 nullable `websocketUrl`과 `errorMessage`를 처리한다. `/simulation2` 기본 사용자 viewer는 이 helper를 호출하지 않으며 브라우저는 응답 URL을 직접 열지 않는다. | `lib/api/visualizations.test.ts`, `components/pages/admin/adminPanels.test.tsx` |
| `lib/api/admin.ts` | admin endpoint family and common visualization/result helpers | 관리자 화면은 공용 result/visualization helper를 재사용하고 admin-specific DTO만 유지한다. | `lib/api/admin.test.ts` |

Job cancel response는 공용 `lib/api/jobs.ts` transport와 DTO를 사용한다. `cancelled`와 non-terminal `stop_pending`을 구분하며, `stop_pending`이면 해당 Job의 WebSocket/HTTP fallback monitor를 유지하고 local job status를 `cancelled`로 바꾸거나 해당 Job 종료를 전제로 한 후속 parameter mutation을 실행하지 않는다. terminal 확인 전에는 저장이나 같은 simulation의 다음 Job 제출도 허용하지 않는다.

## 사용자 화면 경계

`components/pages/simulation/Simulation2Page.tsx`는 화면 상태와 사용자 intent orchestration만 담당한다.

- current job monitor: `listJobEvents(jobId, { sync: true })`, `getJob(jobId, { sync: false })`
- result list/detail: `listSimulationResults`, `getResult`
- direct VTK metadata/content: `listResultFieldTimesteps`, `listResultFieldTimestepLabels`, `getResultFieldTimestepContent`
- backend visualization session helper: `/simulation2` 기본 사용자 viewer에서 호출하지 않으며 browser direct viewer URL open/embed도 하지 않는다.

## 회귀 보호 범위

Phase 7에서 고정하는 주요 회귀:

- result row 선택은 visualization 생성 API를 호출하지 않는다.
- Result Explorer는 Task 표의 job 행에 result 존재 여부를 함께 표시하고, result detail은 선택 시 조회한다. User Result Explorer는 field catalog와 field file/download API를 호출하지 않는다.
- visualization 표시는 사용자 명시 액션에서만 수행하며, `/simulation2`는 backend visualization session을 생성하지 않는다.
- visualization field는 Result Explorer의 selected field를 우선하고, 실제 result field 후보에 포함될 때만 사용한다. 없으면 `phase` 또는 첫 field fallback을 적용한다.
- Backend content 응답은 더 이상 root/piece XML을 한 JSON에 넣거나 `includePieces`로 root-only/full-piece를 나누지 않는다. Manifest의 `files`가 root PVTR과 모든 VTR piece byte 범위를 선언하고 adapter가 모든 numbered chunk를 조립한 뒤 기존 `piece_files` viewer DTO를 만든다. 필요한 piece 수는 복원된 root PVTR의 `<Piece ... Source="...">` 선언 개수와 조립된 VTR 수로 다시 검증하며 부족하면 cache entry를 무효화하고 `렌더링 가능한 VTR piece가 없습니다.`를 표시한다.
- VTK timestep metadata polling은 viewer가 열려 있을 때만 수행한다. `total_timesteps`는 count hint일 뿐이며, paginated field files catalog에서 실제 label을 수집한다. 첫 files page가 도착하면 partial label을 즉시 공개해 current content를 시작하고, 뒤쪽 page 수집은 병렬로 계속한다. 뒤쪽 page가 실패해도 수신한 label/actor를 유지하며 다음 refresh는 마지막 미완성 page부터 재개한다. `total_timesteps`가 같으면 완성된 label cache를 재사용하고, 증가하면 tail page만 이어 받는다. Content cache는 current label 배열 위치의 `±간격×배수` 대칭 sliding window를 우선 로드하고, current content가 검증되어 도착하면 VTK 모델 생성·첫 render를 기다리지 않고 주변 실제 label prefetch를 시작한다. 이후 낮은 우선순위 단일 요청으로 current에 가까운 label부터 shared cache를 200 MiB까지 자동 warm한다. 같은 label의 buffer request가 이미 진행 중이면 abort하지 않고 current request로 재사용한다. timestep을 이동해도 이전 in-flight 요청은 buffer로 강등하며, window를 벗어난 불필요한 local consumer와 동시 요청 한도 초과분만 취소한다. 도착한 content는 그 사이 다른 timestep이 선택됐어도 shared browser memory LRU에 저장한다. LRU는 root/piece `size_bytes` 합계가 250 MiB를 초과하기 전에는 삭제하지 않고, 초과한 경우에만 oldest entry부터 200 MiB 이하가 될 때까지 정리한다. 상태줄 hit/miss는 사용자 탐색 demand만 계산하고 background prefetch hit/miss는 별도 계측해 prefetch cold miss가 탐색 hit율을 왜곡하지 않게 한다. 이전/다음 한 칸 이동은 cache interval을 1로, N칸 jump는 N으로 자동 정렬하고 배수는 앱 안전 상한 100으로 제한한다. 선택 timestep content가 실패하면 stale scene을 제거하고 선택 label을 유지하며 이전 timestep으로 자동 회귀하지 않는다.
- visualization field 변경은 선택 상태를 즉시 반영하고 이전 field의 VTK actor와 범례를 먼저 stale 처리해 화면에서 제거한다. 같은 result의 기존 current label을 provisional timestep으로 사용해 새 field의 full-piece content를 전체 metadata page 수집과 병렬로 즉시 요청한다. metadata가 완료되면 실제 label 존재 여부에 따라 유지하거나 첫 label로 보정하며, 새 모델이 생성된 뒤 actor와 범례를 함께 다시 표시한다. metadata background refresh 자체는 이미 준비된 actor 위에 loading overlay를 유지하지 않는다.
- 사용자가 새 timestep을 확정하면 선택 label의 content가 이미 shared cache에 있더라도 해당 모델이 VTK scene에 실제 적용될 때까지 viewer 내부에 blocking loading overlay를 표시한다. overlay는 현재 timestep의 demand content/supplemental field 로드와 render 전환만 추적하며 background prefetch나 silent metadata polling에는 표시하지 않는다.
- 10초 주기 VTK metadata polling은 silent background refresh로 처리하며 viewer loading overlay를 켜지 않는다. 최초 로드와 사용자의 수동 metadata refresh는 pending UI를 표시할 수 있다.
- slider drag는 debounced commit으로 처리해 중간 timestep마다 content API를 호출하지 않는다.
- timestep 직접 입력은 non-negative integer draft를 실제 metadata label 목록에서 가장 가까운 label로 보정한 뒤 commit한다. Content endpoint에는 보정된 실제 label만 전달하고 count에서 만든 index를 전달하지 않는다.
- VTK color map template 선택, 사용자 팔레트 stop 조작, scalar legend 본체 이동 및 테두리/모서리 크기 조절은 이미 받은 scalar range와 VTK.js lookup table 및 viewer-local layout state만 갱신하며 API 서버나 Lab Server를 추가 호출하지 않는다.
- Scalar range mode, point probe, line profile, histogram, ROI statistics, cached phase fraction, cached mass check, CSV export는 `useVtkTimestepCache`의 ready cached content와 현재 render model에서 계산한다. 전체 timestep 또는 전체 field를 강제 로딩하지 않는다.
- PNG export는 backend screenshot endpoint를 호출하지 않고 VTK render window의 현재 화면을 `resetCamera: false`로 캡처한다. 사용자가 조작한 카메라 각도, zoom, color map, scalar range가 그대로 반영된다.
- Contour/interface overlay는 현재 point cloud view model에 structured-grid topology가 없어 프론트에서 안정적으로 계산하지 않는다. backend가 topology 또는 contour-ready payload를 제공하기 전에는 관련 endpoint를 임의로 만들거나 호출하지 않는다.
- Lab Server 또는 Lab Gateway URL은 브라우저에서 직접 호출하지 않는다. 모든 VTK XML content는 API 서버의 result endpoint를 통해 받으며, `NEXT_PUBLIC_LAB_SERVER_URL` 같은 public Lab Server 환경 변수도 사용하지 않는다.
- 422 validation details는 draft/editing context와 invalid field 표시로 연결된다.
- cancel 실패는 local job 상태를 거짓 `cancelled`로 바꾸지 않고 inline diagnostics로 남긴다.
- WS `1013` 최대 재시도 실패는 viewer 사용 가능 안내로 표시된다.
- job list/detail read는 cache-only `sync=false`를 유지한다. Monitor WebSocket은 이미 시작한 explicit HTTP sync와 중복 upstream sync를 피하려 `sync=false`로 연결하며, 연결 전·fallback polling의 event read는 Lab 상태 동기화를 위해 `sync=true`를 유지한다.
- result/visualization 계열에는 job 전용 `sync` query를 붙이지 않는다.
- UI에서 raw `/api/v1` resource endpoint를 조립하지 않는다.
- `components/pages/simulation/PFMSimulationPage.tsx` legacy workbench도 PFM backend 호출은 `lib/api/*` helper를 사용한다. 화면에 endpoint 문자열을 안내 목적으로 표시할 수는 있지만 raw `fetch`/`apiRequest`로 호출하지 않는다.
