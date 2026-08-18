# 컴포넌트 및 모듈 문서 - pfm-FE

## 2026-08-10 Protected CMSL Cluster SSH Visualization Mock

- `CmslClusterRoute`는 `/cmsl-cluster`의 PFM 인증 경계다. 비로그인·이메일 미확인·만료 token 사용자는 same-origin `/pfm_chat/login?next=%2Fcmsl-cluster`로 이동하고, 로그인 성공 후 안전한 local `next` 계약으로 generator에 복귀한다.
- `CmslClusterSshSessionDialog`는 로그인으로 시작한 현재 PFM auth session의 첫 Cluster 진입에서 SSH user id, password, email, OTP를 받는 접근 가능한 modal이다. OTP 발송과 SSH 연결은 UI-local 묵업이며 password/OTP를 storage, log, API payload에 넣지 않고 close/connect 시 즉시 비운다. modal focus는 유효한 호출 trigger로 복귀하고 trigger가 교체되면 header의 stable SSH action으로 돌아간다.
- `CmslClusterVisualizationMock`은 generator 좌측 sidebar의 Visualization panel이다. 연결 전 안내, 정적 SSH session file list, 명시적 `VTK.js로 열기`, source provenance를 소유하지만 remote filesystem을 읽지 않는다.
- `vtkResultDataSource`는 `VtkRequestCache`가 소비하는 좁은 data boundary다. 기본 `apiVtkResultDataSource`는 기존 `lib/api/results.ts` helper만 호출하고, `cmslClusterVtkMockDataSource`는 네트워크 없는 정적 PVTR/VTR content만 반환한다. 선택한 묵업 파일은 기존 `VtkResultViewer`와 VTK.js가 실제 렌더링하며 fake result endpoint를 호출하지 않는다.
- 상단 desktop/mobile PFM Tools는 PFM AI Chat과 CMSL Cluster만 제공한다. 로그인 화면은 보호 route가 필요할 때 직접 소유하며 nav dropdown 항목으로 중복 노출하지 않는다.
- `authTokenStorage.beginSession`은 실제 login 성공 시 auth-scoped UI flag를 비우고 token refresh는 그대로 보존한다. logout/token drop은 token과 flag를 함께 지우며, Cluster는 credential이 아닌 `ssh-prompt` boolean만 이 범위에 기록한다.

## 2026-08-05 CMSL Cluster Input Generator UI

- `CmslClusterGenerator`는 `/cmsl-cluster`의 presentation workbench다. 탭 선택, draft input, element/phase/grid/MPI 파생 표시는 UI-local state로 소유하지만 TDB, pycalphad, remote HPC, template, input parser, file download API를 호출하지 않는다. Desktop에서는 parameter tab을 editor 좌측 sidebar에 두고, compact layout에서는 editor 상단으로 전환한다. 모든 active tab panel은 동일한 positioned workspace를 사용하며 tab scroll area는 최소 600px 높이를 유지한다. 각 parameter는 한 행에 하나씩 세로로 정렬하고 input, select, textarea는 동일한 36px 기본 높이와 row 전체 control 폭을 사용한다. Desktop editor의 좌·우 separator는 중앙 workspace를 각 sidebar 위로 확장하고, 하단 separator는 전체 Cluster shell 높이를 조절한다. Compact layout에서는 resize handle을 숨긴다.
- `CmslClusterLoginPage`와 `CmslClusterAdminPage`는 원본 Flask 화면의 route-level visual structure를 제공한다. Cluster 인증·사용자 관리 계약이 없으므로 PFM `lib/auth.ts`, CMS admin helper, 기존 PFM simulation auth state를 재사용하거나 우회하지 않는다.
- Cluster tabs는 emoji 대신 `lucide-react` icon을 사용한다. 고정된 surface와 responsive layout은 `CmslCluster.module.css`의 route-scoped `--pfm-*` token 소비로 한정한다.
- `CmslClusterLabRoute`는 플랫폼 로그인·이메일 인증 후 `canAccessLabServerWorkspace`로 `admin`/`kmu_cmsl` 역할을 확인한다. 미허용 사용자는 Lab UI를 렌더링하지 않고 generator route로 돌려보낸다. `CmslClusterGenerator`도 같은 read-only access hook을 사용해 Remote tab, remote status, Lab 진입 링크를 비상권한 사용자에게 만들지 않는다.
- `CmslClusterLabWorkspace`는 SSH 계정/이메일 코드, `run script.sh`, outputs 폴더/PVTR 선택, timeline/single-file viewer source를 표현하는 presentation mock-up이다. 비밀번호·코드·연결·실행 상태는 메모리의 UI-local state이며 외부 호출이나 영속 저장이 없다. 파라미터/TDB는 기존 generator 링크로 위임하고, viewer/analysis는 `VtkResultViewer` 소유권을 유지한다. `useVtkCachePreferences`만 실제로 재사용해 cache window 설정을 공유한다.

## 2026-08-04 Admin System Tab Restoration

- `AdminPage3`는 System, Requests, Users, Simulations, CMS Posts, CMS Content, CMS Assets, Feedback Sheets 탭을 렌더링한다. System 탭은 `AdminOverviewPanel`을 통해 node monitoring 상태만 표시한다.
- `adminUrlState`는 `overview`를 유효한 tab으로 허용하고 기본 tab으로 사용한다. 잘못된 tab 값도 `overview`로 정규화한다.
- Node monitoring query는 관리자 인증이 완료되고 `overview` 탭이 활성화된 경우에만 실행한다. 패널은 조회 상태와 refresh intent만 받고 API 호출은 page/query 경계가 소유한다.

## 2026-08-03 Admin Console Navigation and User Email Layout

- `AdminPage3`는 Requests, Users, Simulations, CMS Posts, CMS Content, CMS Assets, Feedback Sheets만 렌더링한다. System/node monitoring은 관리자 콘솔의 책임이 아니다.
- `adminUrlState`는 제거된 `overview`와 잘못된 tab 값을 `account-requests`로 정규화한다.
- `AdminUsersPanel`의 Email 셀은 이메일 문자열을 왼쪽에서 말줄임하고 verification badge를 셀 오른쪽에 고정한다. 이메일 길이가 달라도 badge의 열 내 수평 위치는 같아야 한다.

## 2026-07-31 Run/Save Gate Boundaries
- `ParameterPanel`은 표시 전용 경계를 유지한다. `hasUnsavedChanges`는 `저장되지 않은 변경` 배지에만 쓰고, 저장 버튼 활성 여부는 상위가 계약으로 계산해 내려주는 `canSave`가 결정한다. 저장이 막힌 상태에서는 이유 문구를 함께 렌더링하고 버튼에 `aria-describedby`로 연결한다. panel은 simulation status나 job 상태를 직접 해석하지 않는다.
- 같은 simulation의 파라미터 PUT 허용 판정은 `workflowHelpers.ts`의 `canReplaceManualParameters`가 소유한다. `Simulation2Page`는 terminal simulation snapshot을 읽기 전용으로 유지하며, terminal/active Job 또는 제출 불확실 상태에서는 `ParameterPanel`의 입력과 Save를 함께 잠근다. Job 제출 판정은 `canStartSimulation`이 canonical/executable snapshot, 편집 여부와 제출 불확실 lock을 검증하고 active Job은 종료 확인 흐름으로 분기한다.
- 실행 버튼 활성 판정 권한은 `Simulation2Page`의 `canStartSimulation` 하나다. `ChatContextPanel`과 `ParametersWorkbenchView`는 `canStartSimulation`을 그대로 소비하고 `isEditing` 같은 조건을 다시 적용하지 않는다. `ChatPanel`의 처음 실행 안내는 별도 표현 게이트인 `canShowChatStartSimulationNotice`를 소비한다. 이 게이트는 실행 가능한 초기 `draft`/`ready` simulation에 아직 Job/result identity가 없고 active Job도 없을 때만 열리며, toolbar/context/parameter의 교체 실행 권한은 바꾸지 않는다. `ParametersWorkbenchView`의 `isEditing`은 차단 이유 문구 선택에만 남긴다.
- Job 제출 orchestration은 `Simulation2Page`가 소유하고 API 호출은 `lib/api/jobs.ts` adapter를 사용한다. 저장된 canonical snapshot이 실행 가능하면 이전 terminal Job 이력이나 simulation의 `completed`/`failed` 상태와 무관하게 현재 `simulationId`로 다음 Job을 제출한다. active Job이 있으면 목록 검사에서 제출을 차단하고 그 Job의 monitor를 재개한다. Terminal snapshot을 편집해 Save하는 동작은 manual PUT의 `draft`/`ready` 제약 때문에 별도 simulation/session에 저장하지만, 편집하지 않은 순차 실행에는 replacement를 만들지 않는다.
- `시각화 열기` 게이트용 첫 타임스텝 prefetch도 `Simulation2Page`가 소유한다. `VtkResultViewer`는 열린 뒤에만 mount되므로 뷰어 콜백을 게이트 전제 조건으로 쓰지 않는다.

## 2026-07-28 Pre-run Job Metadata Boundaries

- `PreRunReviewDialog`는 실행 직전 Job 제목과 선택 설명을 받는 Presentation 경계다. 제목은 현재 simulation title로 초기화하고 공백 제거 후 비어 있으면 제출을 차단한다. 설명은 빈 값이면 `null` intent로 상위에 전달한다.
- `Simulation2Page`는 cache-only job 목록에서 active job이 없고, 검토한 canonical parameter/input snapshot이 최신이며 `isExecutable=true`인지 다시 확인한 뒤 dialog가 전달한 metadata로 `submitSimulationJob`을 호출한다. Job title/description을 parameter snapshot이나 simulation domain model에 섞지 않는다.
- `lib/api/jobs.ts`는 필수 `title`, 선택 `description`, `autoVisualization`을 backend Job create DTO에 직렬화한다. 이 metadata는 `HistoricalExperimentImportDialog`의 과거 실험 목록과 미리보기에서 식별 정보로 다시 사용된다.

## 2026-07-28 Historical Experiment Import Boundaries

- `ParameterPanel`은 입력 템플릿 dropdown을 `Lab 서버 기본 템플릿`, `빈 템플릿`, `과거 실험 기록`의 세 `optgroup`으로 렌더링한다. Lab 그룹은 동적 template 목록이고 나머지 두 그룹은 action item 하나씩이다. TDB 선택은 dropdown 밖에 별도 control로 두며, 공식 case가 선택된 뒤 `ParameterPanel`의 template/합금 설정 영역과 `PreRunReviewDialog`의 실행 자원 영역에 같은 값을 표시한다.
- `HistoricalExperimentImportDialog`는 과거 기록 item 선택 직후 자동으로 열리고 왼쪽 Job 목록과 오른쪽 actual Lab input file preview를 렌더링한다. 원문 preview는 선택을 돕는 보조 조회이며 실패해도 import를 차단하지 않는다. `불러오기` intent에서 payload를 조회하되 frontend compatibility validation 없이 backend simulation 생성 흐름으로 전달한다.
- `lib/api/jobs.ts`가 `/job-inputs`, `/jobs/{jobId}/input`, `/jobs/{jobId}/input-payload` DTO/endpoint를 소유한다.
- `Simulation2Page`는 명시적 historical import에서만 `sourceJobId`를 전달한다. 같은 simulation의 순차 Job 실행은 simulation 생성 endpoint를 호출하지 않으며, terminal snapshot을 편집해 별도 draft에 저장할 때도 `sourceJobId` 없이 현재 canonical snapshot을 PUT하므로 historical import와 분리된다.
- `createManualSimulationParameterDraft`는 빈 템플릿 item의 dictionary empty-form view model을 만든다. 가짜 `inputTemplate`을 domain/API DTO에 넣지 않으며 official Lab template 선택 전에는 저장과 실행을 차단한다.

## 2026-07-25 Lab Runtime Dynamic Parameter Boundaries
- `lib/api/simulations.ts` owns dynamic dictionary/template reads, simulation create/detail, legacy title-or-typed `PATCH`, manual parameter snapshot `PUT`, and the `lab-simulation-request.json` preview filename. Manual parameters use `getSimulationParameterDictionary`, `listSimulationInputTemplates`, `getSimulationInputTemplate`, and `replaceManualSimulationParameters`; the adapter preserves the response snapshot instead of flattening it to raw keys.
- `lib/api/chatSessions.ts` owns the message response DTO, the five known `draftUpdateFailureReason` values, and the `draftUpdateAllowed === true` mutation predicate. UI code does not infer a write from HTTP `201` or from assistant presence.
- `simulationParameterMappers.ts` converts between API DTOs and the editable manual view model while preserving ordered `(parameterName, occurrence)` identity and exact `string|null` literals. `getEditableCanonicalSimulationParameters` accepts the same exact canonical shape whether manual PUT or validated LLM output persisted it, and rejects extra root/item fields or duplicate identities.
- `parameterCategories.ts` owns the user-approved twelve-category presentation map from public `parameterName` to Elements & Composition, Phases, Grains, Nucleation, Process Conditions, Domain & Grid, Phase-Field Parameters, Anisotropy, Thermodynamics, Diffusion, Molar Volumes, or Output Configuration. It also groups repeated public names for one comma-separated input; unknown future public names remain visible in a conditional fallback group.
- `ParameterPanel` is presentation-only. It offers official template selection, renders one input per categorized public name, and emits comma-split repeated-name values without trimming or coercion. `Simulation2Page` replaces that name's entries with sequential 1-based occurrences. Neither layer assembles endpoint URLs, renders `inputName`, creates a list-valued API field, infers types/defaults, or runs legacy conversion; category/list presentation metadata is never copied into API or draft state.
- `usePfmParameterDraftStore` version 3 owns browser-only recovery of the current dynamic manual snapshot. A persisted static raw-key or typed draft that does not satisfy the current identity shape is discarded rather than converted in UI code.
- Backend validation remains authoritative. The UI may associate current template/version or parameter-index diagnostics with existing controls, but it never creates a `parameters.contract` or `inputName` control.
- `Simulation2Page` owns submit intent orchestration. On timeout/network/502 ambiguity, including HTTP 408/504 timeout responses, it first persists an id-only simulation safety marker, then reads the cache-only job list. A confirmed `pending`/`running` attempt clears the marker and starts monitoring; `submitted`, no attempt, or read failure keeps the non-retryable lock across same-tab reloads. It never automatically sends a second job create POST.
- `Simulation2Page` also owns chat-result state reconciliation. A true draft update invalidates local parameter/preview/result state before hydrating fresh simulation detail; `canonical_contract_downgrade`, `unchanged_parameter_echo`, and every other `draftUpdateAllowed=false` response preserve the unsaved local parameter draft and existing preview because the backend performed no simulation write.
- `useJobMonitorSession` owns the active-Job transport boundary: immediate `sync=true` event plus cache-only `sync=false` detail snapshot, authenticated monitor WebSocket connect/subscribe/pong, public `jobId`/`simulationId` validation, 1008 token refresh reconnect, HTTP single-flight fallback, result/simulation refresh coordination, and terminal cleanup. 새 Job monitoring은 이전 Job의 terminal/error/result snapshot을 승계하지 않으며 Job 목록은 terminal 이력을 포함한 모든 Job의 presentation boundary다.
- `VtkRequestCache` combines timestep count metadata with `lib/api/results.ts` paginated field-file label collection. `useVtkTimestepCache` stores only actual output labels and computes the cache window by their positions; content requests never use a count-generated `0..N-1` sequence.
- `lib/api/results.ts` validates the direct VTK content manifest and delegates binary assembly to `lib/api/visualizationContentChunks.ts`. The shared loader reads numbered chunks sequentially, validates snapshot/header/range continuity, restores PVTR/VTR XML by manifest byte ranges, and only then publishes the allowlisted viewer DTO. Private upstream identity is not exposed and result presenters do not render `summary.appDirectory`.
- `lib/api/visualizations.ts` owns backend visualization lifecycle rules for the admin/legacy boundary. Only `created`/`active` is controllable; `closing`/`closed`/`failed` disables control, screenshot and close actions. Detail state handles nullable `websocketUrl` without rendering/copying URL or token values and displays failed `errorMessage`; explicit null updates are rejected before transport. `AdminPage3` persists an id-only result safety marker before ambiguous-create reconciliation and opens an accessible confirmation dialog before any user-requested resend.
- `lib/apiClient.ts` retains FastAPI 422 원본 경로를 `sourceField`에 보존한다. Parameter UI connects only current manual controls and keeps `parameters.contract`/`inputName` diagnostic paths out of form-field identity.
- Lab composite and visualization export adapters are intentionally absent. The supplied Runtime guide delegates their exact contract to an external `specification.md` that was not supplied; no endpoint or DTO is inferred.

## 2026-07-25 PFM Simulation Manual Parameter Entry
- `ParametersWorkbenchView`는 파라미터 empty state에서 `파라미터 직접 입력`과 Chat 이동 intent를 함께 제공하는 Presentation 경계다. 수동 버튼은 API를 호출하지 않고 상위 callback만 전달한다.
- `Simulation2Page`는 dictionary/template loading, local draft restoration, simulation create, manual PUT, backend validation 반영, 실행 검토와 job 제출 순서를 오케스트레이션한다. template 선택은 session을 만들거나 전환하지 않고 local editable snapshot만 교체하며, 최초 저장에서 active chat session이 있으면 그 `chatSessionId`를 simulation create에 전달한다. 수동 파라미터 저장이나 실행 직전 동기화에 legacy `updateSimulation`을 사용하지 않는다.
- `createManualSimulationParameterDraft`는 dictionary empty form 또는 template detail에서 받은 complete identity array를 사용한다. 과거 typed core field, static raw key, guessed default는 만들지 않는다.
- `ParameterPanel`은 current manual snapshot의 편집 UI다. template 선택 뒤 첫 public parameter input으로 focus를 이동하며, `value: null`을 포함한 incomplete snapshot을 frontend required gate로 막지 않는다.
- `ParameterPanel`은 입력 템플릿, categorized public-name fields, TDB 선택 control만 표시하며 API endpoint를 직접 호출하지 않는다. TDB catalog, 로딩/오류 상태, 선택값과 case 기본 파일명은 모두 props로 받는다. TDB job-control state는 `Simulation2Page`가 소유하고 `ParameterPanel`과 `PreRunReviewDialog`가 controlled control로 편집하므로, 어느 화면에서 고르든 같은 값이 Job 제출 callback으로 전달된다.
- API DTO와 endpoint 구성은 `lib/api/simulations.ts`, job DTO는 `lib/api/jobs.ts`가 소유한다. UI 흐름은 adapter를 우회하는 Lab 호출을 추가하지 않는다.

## 2026-07-11 PFM Simulation Adaptive UI
- `/simulation2`는 `Calm Scientific Workbench` 프레젠테이션 계약을 사용한다. `app/globals.css`에 전역 선언된 namespaced `--pfm-*` semantic token은 이를 참조하는 PFM workbench와 공유 Node presentation에서만 surface, border, primary, status, radius, shadow를 통일하며 API/도메인 상태에는 영향을 주지 않는다. Pretendard font-family 적용은 workbench shell에 scoped된다.
- route header는 compact CMSL chrome을 사용하고 footer와 scroll-to-top button을 렌더링하지 않는다. 전역 `PFM Tools` 드롭다운은 PFM access token이 없을 때만 `Login` 항목을 표시한다. command bar는 주요 `Run` intent를 유지하고, phone portrait와 짧은 landscape에서는 refresh와 bug report를 44px overflow menu로 합친다.
- `PfmWorkbenchLayout`의 `xl` 미만 좌·우 panel은 수동 fixed layer가 아니라 공통 Radix `Sheet`를 controlled 상태로 사용한다. 각 drawer는 44px 명시적 닫기 버튼, backdrop 닫기, Escape 닫기, focus trap, 닫힌 뒤 toolbar trigger로 focus 복원을 제공한다. drawer 안 `Select`, `Dialog`, `AlertDialog`는 같은 portal layer에서 나중에 mount되어 drawer 위에 표시된다.
- Compact workbench는 portrait/tablet에서 `100svh - 5.5rem`을 기준으로 한다. phone portrait에서는 네 workspace tab을 52px 하단 navigation으로 고정하고, 높이 536px 이하의 짧은 landscape에서는 52px 좌측 icon rail과 48px command bar를 사용한다. tablet은 상단 segmented navigation을 유지한다.
- `WorkbenchTabs`의 실제 trigger는 coarse pointer에서 최소 44px이다. 390px portrait의 하단 navigation은 icon과 label을 함께 표시하고, 844x390 landscape rail은 icon과 accessible name을 제공한다. Workbench toolbar, context split control, chat action, VTK tool form control도 같은 최소 hit target을 따른다.
- `ChatPanel`은 최대 1000px readable message width와 52~132px composer를 사용한다. active Job의 event log와 `currentStep` 상태는 유지하지만 퍼센트 progress bar와 처음 실행 CTA는 렌더링하지 않는다. terminal Job/result 단계에서도 처음 실행 안내를 되살리지 않으며 재실행은 공통 toolbar/context/parameter 경로를 사용한다. `ParameterPanel`은 viewport가 아니라 실제 panel 폭을 기준으로 container query reflow를 수행한다. 좌측 session tree와 우측 context sheet는 같은 surface/section 리듬을 공유한다.
- `ChatWorkbenchView`의 채팅 배경은 좌우 workbench panel과 동일한 `--pfm-surface` token을 사용한다. Result와 visualization view의 `--pfm-surface-subtle` 배경은 각 작업 화면의 구분을 위해 유지한다.
- `ResultWorkspace`는 single/split 모두 `VtkResultViewer`에 남은 container 높이를 전달한다. Compact VTK toolbar와 status는 줄바꿈으로 canvas 높이를 잠식하지 않고 독립된 가로 scroll rail을 사용하며, `md` Card 기본 padding은 viewer mode에서 다시 적용하지 않는다.
- `ResultWorkspace`는 실제 viewer surface를 `ResizeObserver`로 측정하고 pane당 최소 `240x160px`를 확보할 수 있는 split mode만 상위에 보고한다. `Simulation2Page`는 현재 mode가 더 이상 지원되지 않으면 기존 pane/field clamp handler를 통해 split-4 → split-2 → single 순으로 낮춘다. `VisualizationContextPanel`은 지원되지 않는 layout button을 비활성화하고 이유를 표시한다.
- Split resize separator의 보이는 폭은 10px로 유지하되 pseudo-element hit area를 좌우 또는 상하 17px씩 확장해 총 44px pointer target을 제공한다. 선택 pane은 canvas 안쪽 2px primary ring과 우측 상단 label로 식별해 좌측 상단 camera axis와 겹치지 않는다. Drag와 keyboard resize는 현재 surface 크기에서 양쪽 pane의 `240x160px` 하한을 보장한다.
- `ResultExplorerWorkbenchView`는 세로 scroll만 소유한다. Result 목록과 detail은 phone에서 요약 card와 기술 상세 disclosure로 reflow하고 tablet 이상에서는 semantic table을 유지한다. `NodeMonitoringPanel`은 phone에서 2열 KPI 요약과 node별 detail card를 렌더링하고 실제 9열 table은 숨기며, tablet 이상에서 비교용 semantic table을 표시한다. CPU 사용량에 계약되지 않은 정상/경고 임계값 색을 추론하지 않는다.
- `ParameterPanel`, chat composer, `CustomFieldSelector`, VTK toolbar/tool form control은 고유 `id`/`name`과 실제 label 또는 accessible name을 제공한다. 반복 parameter와 split viewer instance의 id는 React `useId` prefix로 충돌하지 않게 만든다.
- `SimulationTreeSidebar`는 session/simulation 목록과 현재 simulation의 공유 job state를 조립하되, 표시 계층은 `session > job`만 노출한다. linked simulation id는 job 조회·cache key로만 사용하고 별도 simulation 행이나 선택 control은 렌더링하지 않는다. 펼친 다른 session의 job 목록은 simulation id별 독립 cache-only 요청으로 소유해 빠른 다중 expand에서도 앞선 요청을 drop하지 않는다. `Simulation2Page`는 현재 session의 simulation id/status 변화 시 session·simulation refresh key만 갱신하며 endpoint를 직접 호출하지 않는다.
- `Simulation2Page`는 backend resource 위계 `Session -> linked Simulation -> Jobs`를 보존한다. 현재 simulation의 Run intent에서 active Job을 발견하면 replacement alert와 cancel orchestration을 소유하고, `cancelled` 확인 뒤 같은 `simulationId`로 `submitSimulationJob`을 호출한다. 하위 toolbar/context/parameter Run 버튼은 별도 `isStartSimulationPending`만 소비하므로 active monitor의 loading state 때문에 교체 intent가 막히지 않는다. 채팅의 처음 실행 안내는 active/terminal Job과 result 상태에서는 숨긴다.
- 위 변경은 Presentation/UI-local state 경계에만 해당하며 simulation/job/result API 계약, backend workflow, VTK timestep 의미를 변경하지 않는다.

## 2026-07-06 CMS Asset Manager Flow
- `AdminPage3`는 `cms-assets`와 `feedback-sheets` 탭을 추가로 소유한다. `cms-assets`는 `AdminCmsAssetsPanel`을 렌더링하고, `feedback-sheets`는 `FeedbackSheetPage`를 embedded mode로 렌더링한다. 탭 URL 값은 `components/pages/admin/adminUrlState.ts`의 허용 목록에 포함된다.
- `components/pages/cms/CmsAssetBrowser.tsx`는 CMS asset을 접기/펼치기 가능한 폴더 방식으로 탐색하고 선택 파일을 미리보기하는 UI boundary다. 폴더 구조는 backend가 반환한 `sourceRelativePath`에서 계산하며 펼침 상태는 브라우저 UI-local state로만 관리한다.
- `CmsAssetBrowser`는 `lib/api/cms.ts`의 `collectAllCmsAssets`, `uploadCmsAsset`, `importCmsAsset`, `updateCmsAsset`, `deleteCmsAsset`만 호출한다. 화면에서 `/api/v1/admin/cms/assets*` endpoint 문자열을 직접 조립하지 않는다.
- `components/pages/cms/CmsAssetPickerDialog.tsx`는 게시글/멤버/프로젝트/논문/팝업 편집 중 파일이 필요한 순간 열리는 공통 자산 선택 팝업이다. 로컬 파일 drag/drop, 붙여넣기 또는 업로드 버튼은 팝업 내부에서만 처리하며, `CmsAssetBrowser`의 저장 폴더 선택 팝업에서 대상 폴더를 확정한 뒤 CMS 업로드를 수행한다.
- `AdminPage`의 Quill 본문 이미지/첨부 삽입은 로컬 `data:` URL을 만들지 않고 CMS asset content path를 삽입한다. Quill paste/drop 파일 이벤트는 기본 삽입 전에 차단하고 CMS asset picker에 초기 업로드 파일로 전달한다. 저장 전 HTML에서도 `data:`, `blob:`, `file:` 이미지 tag를 제거한다. 공지 첨부는 `attachment_asset_ids`, 갤러리 대표 이미지는 `thumbnail_asset_id`, publication 이미지는 `image_asset_id`를 저장한다.
- `EditNoticePage`, `EditGalleryPage`, `EditPopupPage`의 Tiptap 파일 버튼과 paste/drop 파일 이벤트는 상위 편집 화면에 CMS asset 선택 intent를 전달한다. 선택된 asset은 HTML 본문에 `/api/v1/cms/assets/{assetId}/content` 링크 또는 이미지로 삽입된다. Tiptap update와 저장 직전 HTML도 같은 규칙으로 unsafe browser-local image를 제거한다.
- `EditMemberPage`, `EditProjectPage`, `EditPublicationPage`, `EditPopupPage`의 대표 이미지 필드는 CMS asset picker로 선택하며 저장 payload는 legacy URL field 대신 `*_asset_id`를 우선 사용한다.
- `lib/api/cms.ts`의 `createCmsRecord`와 `updateCmsRecord`는 admin resource mutation payload에서 legacy media field인 `image_url`, `thumbnail_url`, `attachments`를 제거한 뒤 `{ data }` wrapper로 전송한다. legacy URL field는 public rendering fallback으로만 읽는다.
- 이름 변경과 폴더 이동은 `CmsAssetBrowser`가 편집 입력값을 만들고 `updateCmsAsset()` helper에 `{ fileName }` 또는 `{ sourceRelativePath }` DTO로 전달한다. UI component는 백엔드 HTTP 호출을 직접 만들지 않는다.

## 2026-07-01 CMS File Input Admin Flow
- 이 섹션은 2026-07-06 CMS asset manager 도입 전 legacy file input 흐름을 기록한다. 새 관리자 편집 흐름은 `data:` URL 저장 대신 CMS asset upload/picker와 `*_asset_id` 참조를 우선 사용한다.
- `lib/cmsUtils.ts`는 기존 CMS media asset id를 `/api/v1/cms/assets/{assetId}/content` URL로 변환하고, legacy URL 문자열은 public rendering fallback으로 보정한다.
- 로컬 파일을 `data:` URL payload로 변환하던 legacy helper와 file input button 경로는 신규 admin 저장 흐름에서 사용하지 않는다.
- Home page editor는 capability/topic/highlight 이미지에 별도 asset ID 보조 필드를 노출하지 않고 main UI와 같은 URL 입력만 유지한다.
- 기존 public renderer는 이미 저장된 `thumbnail_asset_id`, `image_asset_id`, `attachment_asset_ids`를 계속 표시할 수 있어야 한다. 신규 admin 파일 입력은 asset ID/content path를 저장하고, legacy URL field는 과거 데이터 읽기 fallback으로만 유지한다.
- Notice detail은 `attachments` 배열에 null 또는 URL 없는 항목이 섞여도 렌더링 전에 제거하고, 유효한 legacy attachment URL만 `resolveCmsAssetUrl`로 보정해 표시한다.
- Research page 대표 미디어는 `representative_media`와 보정된 URL이 모두 있을 때만 이미지/비디오를 렌더링하고, 값이 없으면 placeholder를 표시한다.
- `CmsImage`는 이미 계산된 URL 문자열을 표시하는 presentation wrapper이며, resource별 field 선택이나 backend contract 판단을 직접 소유하지 않는다.
- `ImageCarousel`은 CMS section media 배열에 null/undefined 항목이 섞여도 렌더링 전에 제거하며, URL 보정은 `lib/cmsUtils.ts` helper에 위임한다.

## 2026-06-29 Admin Console Consolidation
- 2026-07-06 이후 `AdminPage` Quill image/link toolbar는 CMS asset picker를 열고, 선택된 asset content path를 본문에 삽입한다. 브라우저-local `data:` URL embed는 신규 저장 경로로 사용하지 않는다.
- `AdminPage` does not register `quill-image-resize-module-react` because that package bundles a Quill 1-era runtime and can throw opaque browser `Event` errors under `react-quill-new`/Quill 2.
- `AdminPage3`는 관리자 콘솔의 단일 page shell이다. URL tab state, 관리자 권한 guard, System/Requests/Users/Simulations 탭 orchestration을 소유한다.
- CMS 게시물 등록/관리는 `AdminPage`를 `cms-posts` 탭에 embedded로 렌더링한다. 이 컴포넌트는 `createCmsRecord`, `collectAllCmsRecords`, `deleteCmsRecord` helper 호출과 form/list/edit 전환 state만 담당하며, 통합 shell 안에서는 로그아웃을 직접 수행하지 않는다. Notice/Gallery/Publication 편집은 기존 edit form을 탭 내부에서 재사용하고 저장/취소 후 목록으로 돌아간다.
- CMS 콘텐츠 관리는 `AdminPage2`를 `cms-content` 탭에 embedded로 렌더링한다. 이 컴포넌트는 `collectAllCmsRecords`, `listCmsPages`, `deleteCmsRecord` helper와 CMS edit form 전환만 담당하며, 목록 조회 실패 시 loading state를 종료하고 화면 상태만 정리한다.
- `/cmsl2004`와 `/cmsl20042`는 각각 `/cmsl20043?tab=cms-posts`, `/cmsl20043?tab=cms-content`로 리다이렉트한다. 이전 독립 admin login flow는 유지하지 않는다.
- 인증 화면 component는 `LoginPage` 하나만 둔다. 기존 legacy admin login, forgot password page, reset password page component는 제거하고, 비밀번호 재설정은 `LoginPage` 내부 dialog가 담당한다.

## 2026-06-30 Adaptive Mobile UI Parity
- `MobileNavigation`은 desktop `Navigation`과 동일하게 `PFM Simulation` 그룹 아래 `PFM AI Chat`과 `Login` 하위 항목을 제공한다.
- 모바일 메뉴 버튼은 우측 상단에 있으므로 portal drawer도 우측에서 열리고 우측에 고정된다. 배경 overlay는 닫기만 담당하며 navigation intent나 route state를 소유하지 않는다.
- `PfmWorkbenchLayout`은 `xl` 미만 compact layout에서 좌측 세션 트리와 우측 context panel을 본문 위에 세로로 쌓지 않고 각각 좌/우 overlay drawer로 표시한다.
- Compact layout의 좌/우 drawer는 기존 sidebar/contextPanel React node를 재사용하므로 desktop에서 제공하는 session tree, result/visualization tools, run context 기능을 제거하지 않는다.
- 데스크톱의 좌/우 panel width handle과 하단 workbench height handle은 desktop 전용 조절 UI다. Height handle은 최소 높이만 보장하며 고정 최대값이나 viewport 상한 없이 페이지 흐름 안에서 워크벤치를 계속 확장할 수 있다. Compact layout에서는 중앙 workspace 높이를 viewport 기준으로 잡고 drawer open state만 UI-local로 관리한다.

## 2026-06-22 Login Email Verification
- `LoginPage`는 로그인 성공 응답의 `user.emailVerified`만 확인해 이메일 인증 모달을 표시하고, 이메일/code 입력과 pending/error/success UI 상태만 소유한다.
- 이메일 인증 코드 발송과 확인은 `lib/auth.ts`의 `requestEmailVerification`/`confirmEmailVerification` helper를 통해서만 수행한다. `LoginPage`는 endpoint 문자열이나 auth header를 직접 만들지 않는다.
- `LoginPage`는 인증 완료 전 모달이 닫히거나 사용자가 다시 로그인으로 돌아가면 login 직후 임시 저장된 token pair를 삭제한다.
- `LoginPage`는 회원가입 요청 박스 하단의 `내 비밀번호 찾기` dialog에서 로그인 아이디, 인증된 이메일, 인증 코드, 새 비밀번호 입력 UI만 담당한다. 코드 요청과 비밀번호 저장은 `lib/auth.ts`의 `requestPasswordResetCode`/`resetPassword` helper가 담당한다.
- 비밀번호 재설정 helper는 `publicApiRequest`를 사용해 저장된 access token을 보내지 않으며, 별도 code verify endpoint가 없기 때문에 최종 reset 요청에서 코드 검증과 저장을 함께 수행한다.
- `pfmAuthGate.tsx`는 `/simulation2` 보호 route와 login-page redirect guard에서 `emailVerified=true`를 인증 완료 조건으로 사용한다.

## 2026-06-22 VTK Custom Field
- `CustomFieldSelector`는 기존 field 목록에 `사용자 지정 field` 선택지를 추가하고, 사용자가 입력한 수식을 `vtkCustomField.ts`로 검증한 뒤 유효한 경우에만 encoded field selection을 상위 `onFieldChange` intent로 전달한다.
- `vtkCustomField.ts`는 field 수식 parser와 합성 scalar view model 생성만 담당한다. 선택 가능한 field 목록에 없는 이름이 수식에 포함되면 실패 결과를 반환하며, API 호출이나 React state를 소유하지 않는다.
- `VtkResultViewer`는 custom field selection을 받으면 수식에 포함된 첫 번째 실제 field를 기존 `useVtkTimestepCache`의 기준 field로 사용하고, 나머지 source field는 `useVtkSupplementalFieldCache`로 같은 timestep window에서 보조 로드한다.
- `buildCustomFieldPointCloud`는 source field 모델들이 같은 point/grid 구조일 때만 custom scalar array를 추가하고, 렌더링 scalar를 custom scalar로 바꾼다. 원본 source field scalar array는 probe/profile/histogram/time 분석에 계속 노출한다.
- 사용자 지정 field가 두 개 이상의 source field를 참조하면 `VtkResultViewer`의 분석 그래프는 source field series와 custom formula series를 함께 표시한다. 각 series 색상은 viewer-local color input으로 조정하며 backend state나 API 계약에 저장하지 않는다.
- 사용자 지정 field는 backend visualization session을 생성하지 않으며, `/simulation2` direct VTK viewer의 result content helper 경계를 유지한다.

## 2026-06-19 Visualization Split View
- `Simulation2Page` owns the active visualization split mode, selected pane index, and per-pane selected field state. It still orchestrates user intent only and does not parse VTK content or build backend endpoint strings.
- `VisualizationContextPanel` exposes the 1/2/4 layout controls, displays the pane currently controlled by the shared toolbar/tool panel, and hosts the timestep jump controls plus `Timestep cache saving` interval/multiplier controls outside the analysis tools portal.
- `ResultWorkspace` lays out one, two, or four independent `VtkResultViewer` panes. In split mode, only the selected pane portals its viewer chrome to the fixed top toolbar host and its tools to the right-side tools portal, and split handles resize the column/row ratios locally.
- `VtkResultViewer` remains responsible for one VTK scene, timestep cache, camera, mobile VTK gesture installation, analysis tools, scalar bar, and export state. `VtkScalarBarInteractionOverlay` owns only the direct-manipulation surface: body drag reports move intent, side/top/bottom border drag reports one-axis resize intent, corner drag reports two-axis resize intent, and focused borders accept arrow keys. It reports normalized layout intent back to the viewer without rendering icon controls. In split mode, each pane is keyboard-focusable, unselected instances hide their control chrome while preserving their own camera/timestep/tool/scalar-bar-layout state, and the selected pane is marked with a 2px inner primary ring plus a top-center label. The scalar bar can move away from that label while remaining clamped to its own pane.
- `visualizationSplitLayout.ts` is a pure UI helper for split mode options, pane labels, selected pane clamping, and split percent clamping.

## 2026-06-19 Color Map Tool Tab
- `VtkResultViewer` renders Color Map as the first `Analysis / Tools` tab instead of a separate right-panel tool section.
- Color map state and VTK lookup table application remain owned by `VtkResultViewer`; only the presentation grouping changed.

## 2026-06-20 PFM Draft Store
- `components/simulation/sessions/usePfmDraftStore.ts` is the only Zustand store introduced for the user PFM workbench.
- `usePfmDraftStore` owns session-scoped unsent chat input, the most recent text-based simulation file bundle, and conservative simulation/visualization create-ambiguity markers.
- `usePfmParameterDraftStore` separately owns the template/dictionary version and ordered public parameter identities with their exact `string|null` values, including the pre-first-save manual draft.
- `Simulation2Page` keeps backend workflow state as the page source of truth. The store hydrates drafts and prevents duplicate create intents across same-tab reloads; marker presence never substitutes for backend job/session mapping.
- `ResultExplorerPanel` may write the currently viewed text excerpt bundle to the store, but it must not store downloaded binary blobs or direct VTK timestep content.
- Parameter drafts are persisted to `localStorage` on every edit and follow the existing success/delete/TTL lifecycle. Chat drafts, recent file state, and id-only safety markers remain in `sessionStorage`; uncertainty markers clear only after the relevant reconciliation or explicitly confirmed create succeeds. Cross-device correctness remains a backend responsibility.

## 2026-06-28 Components Folder Boundaries
- `components/ui/*` remains the shadcn primitive layer and does not own domain workflow behavior.
- App-wide presentation boundaries are split into `components/layout/*`, `components/providers/*`, `components/public-site/*`, and `components/cms/*`.
- `LanguageProvider` owns the current UI language, translation lookup, html `lang`, and presentation locale selection only. Admin, simulation workbench, navigation, and node monitoring components may consume it for labels and formatting, but API DTOs, domain models, workflow status values, and backend contracts remain language-neutral.
- Route-facing page containers are grouped under `components/pages/admin`, `components/pages/auth`, `components/pages/board`, `components/pages/cms`, `components/pages/public`, and `components/pages/simulation`.
- Simulation UI is grouped by ownership: `components/simulation/workbench/*` for shell/layout, `components/simulation/viewer/*` for VTK rendering/cache/helpers, `components/simulation/results/*` for result exploration and job result UI, and `components/simulation/sessions/*` for chat/session/simulation list state.
- Cross-folder imports should prefer the `@/...` alias; relative imports are reserved for same small subfolder helpers and tests.

## 2026-06-28 Component CSS Modules
- Components that own extracted static CSS use `Foo/Foo.tsx`, `Foo/Foo.module.css`, and `Foo/index.ts`.
- Move fixed inline styles such as dimensions, positioning, shadows, static transforms, scrollbar styling, and fixed grid placement into the CSS Module.
- Use `useApplyCssVariables` for mixed static/dynamic cases when JSX `style=` is not part of a public passthrough or framework contract.
- Keep runtime-only JSX style only when it depends on Motion values, Recharts theme injection, VTK/chart point coordinates, viewer-local colors, or pass-through `style` props.
- Do not move Tailwind utility class names into CSS Modules as part of this convention-only refactor.
- Allowed inline-style exceptions: `ColorBends`/`LogoLoop`/`sidebar` public style passthrough, `TiltedCard` MotionValue transforms, `chart` Recharts dynamic `<style>` and payload colors, `VtkResultViewer` analysis tooltip/marker CSS variables, and `VtkScalarBarInteractionOverlay` normalized pointer-driven geometry.

## 2026-07-11 Feedback Components
- `ChatPanel` may render assistant message feedback controls, but it does not decide role policy itself. The page passes `canRateAssistantMessages`, and the control calls `saveChatMessageFeedback` with the current session id and assistant backend message id.
- Assistant feedback controls keep only local selected/pending/error UI state. They do not mutate chat message DTOs or infer feedback from message content.
- `Simulation2Page` owns the terminal job feedback prompt because it already owns `workflow.jobId` and `workflow.jobStatus`. It opens the prompt once per terminal job id for `admin` and `kmu_cmsl`, then routes to `/simulation2/feedback-sheet?jobId=...`.
- `Simulation2Page` also renders a direct `Sheet` toolbar button for `admin` and `kmu_cmsl` users. The button only performs route navigation and passes the current workflow job id when available.
- `JobResultListCard` may render a row-level feedback sheet action for terminal jobs when the parent passes `canOpenFeedbackSheet` and `onOpenFeedbackSheet`. It checks only job status and delegates routing to the parent, keeping role policy and navigation orchestration out of the reusable list component.
- `AdminPage3` owns only the admin tab placement and selects `FeedbackSheetPage` `manager` mode. The sheet UI and API calls remain inside `FeedbackSheetPage` and `lib/api/feedbackForms.ts`.
- `FeedbackSheetPage` owns feedback sheet presentation state and exposes two explicit UI modes. `manager` owns the button-only sheet creation control, selected form metadata drafts, and fixed-column bootstrap; `experimenter` owns explicit form selection plus an internal job context received from the route/session. The job id is not editable or displayed in the sheet UI. Neither mode builds endpoint strings, and controls are not exposed to roles outside `admin` and `kmu_cmsl`.
- `FeedbackSheetPage` presents the fixed feedback columns as form-style question cards with exactly five standard fields: `합금`, `조성`, `테스트 목적`, `버그 리포트`, `실패 예상 원인`. All five card inputs start from the same compact multiline textarea height, preserve Enter/Shift+Enter newline input, and auto-expand to show multiline content without an inner textarea scrollbar. Row/column counters, spreadsheet coordinates, fixed-column diagnostics, and Row/Author/Action metadata columns are not rendered in the sheet UI. Only `manager` mode creates missing standard columns through `lib/api/feedbackForms.ts`; `experimenter` mode does not mutate form or column metadata.
- Users edit permitted row values through the form-style fields and create a new row from the new-response draft while all row values remain string-valued drafts.
- Switching to another feedback sheet auto-saves dirty editable responses and a pending new-response draft through the existing row API helper before selecting the next sheet. Sheet switching does not open the unsaved-edit dialog; validation or save failure leaves the current sheet selected and surfaces the error inline.
- Feedback row edit/delete UI is scoped to the current user's own rows. Backend authorization is still the final enforcement point.

프로젝트 단위를 어떻게 분리하고 재사용하는지 기록한다.

## 분리 기준
- 공통 단위: `components/ui/*` shadcn primitives, `hooks/*`, `lib/utils.ts`.
- 기능 전용 단위: `components/simulation/*`는 `/simulation2` PFM 시뮬레이션 앱 전용 UI를 담당한다.
- 워크벤치 단위: `components/simulation/workbench/*`는 `/simulation2`의 좌측 세션 트리, 기본 중앙 3탭과 권한형 Nodes 탭, 우측 컨텍스트 패널 배치만 담당한다.
- Service/Application 단위: 현재 프론트엔드는 별도 service class보다 `lib/api/*` API wrapper와 페이지 단위 orchestration을 사용한다.
- Repository/Adapter 단위: `lib/apiClient.ts`, `lib/api/*`, `lib/auth.ts`가 backend/external API 호출 경계를 담당한다.
- UI 또는 Presentation 단위: `components/pages/simulation/Simulation2Page.tsx`는 workflow 상태, 기존 API helper 호출, 사용자 intent handler 조립만 담당하며, 재사용 가능한 시뮬레이션 UI는 `components/simulation/*`와 `components/simulation/workbench/*`로 분리한다.

## 계약 규칙
- Props 또는 입력 모델 규칙: UI 컴포넌트 props는 화면 상태나 사용자 intent만 전달하고, API DTO/entity를 직접 섞지 않는다.
- 출력/result 모델 규칙: 클릭, 선택, 취소 같은 사용자 intent는 callback으로 상위 페이지에 전달한다.
- 재사용 기준: `/simulation2`에서만 쓰는 UI는 `components/simulation`, 앱 전역 primitives는 `components/ui`에 둔다.
- 소유 경계: `BugReportButton`은 Google Form 새 탭 이동만 담당하는 UI 경계 컴포넌트이며 내부 API, 인증, DB 상태를 변경하지 않는다.
- `ApiErrorDetailsPanel`과 `ApiErrorNotice`는 `lib/api/errors.ts`에서 만든 normalized error view model만 표시한다. error code/details 파싱, secret redaction, category 판정은 UI 컴포넌트 안에서 새로 구현하지 않는다.
- `ApiErrorDetailsPanel`은 `audience='user'`에서 수정 가능 필드, validation message, retry/action guide 중심으로 표시하고 raw details는 기본 숨김이다. `audience='admin'`에서는 diagnostics와 redacted raw details를 표시한다.
- `JobResultListCard`는 Result Explorer 탭의 Task 목록을 하나의 semantic table로 만들고 `sm` 미만에서는 label이 있는 card/list로 reflow한다. 각 행은 실행 작업을 기준으로 만들고, 같은 `jobId`를 가진 result가 있으면 별도 Result 상태 컬럼에 연결한다. Task 라벨과 사이드바 job node는 사용자가 제출 시 입력한 `job.title`을 우선 표시하고 빈 제목만 `jobId`로 폴백한다(백엔드 계약과 동일). Job 상태와 Result 상태는 서로 다른 badge로 표시하며 한쪽 상태를 다른 쪽 상태로 대체하지 않는다.
- `ResultExplorerPanel`은 선택된 result의 상세, 기본 파일 다운로드, 로그/BASIC excerpt, result detail에 포함된 시각화 field 후보 선택을 담당한다. field catalog 조회와 field file 조회/다운로드 UI는 제공하지 않는다. endpoint/path/query/download 처리는 `lib/api/results.ts` helper에 위임하고, visualization 생성은 직접 수행하지 않고 callback으로 상위 페이지에 전달한다.
- `ResultWorkspace`는 result explorer와 VTK viewer 배치만 담당한다. viewer URL, iframe, backend visualization session id를 받지 않는다.
- `ResultWorkspace`는 `mode='explorer' | 'viewer' | 'all'`로 Result Explorer와 direct VTK viewer를 중앙 워크벤치 탭에 분리 렌더링할 수 있다. API helper 호출이나 visualization session 생성 책임을 갖지 않는다. `/simulation2` 워크벤치에서는 `VtkResultViewer`의 컬러맵 선택·custom stop 편집/range/analysis/export 도구를 우측 context panel host로 portal 렌더링하고, scalar bar는 각 viewer pane 내부에 유지한다.
- `PfmWorkbenchLayout`은 toolbar, left sidebar, center workspace, right context panel의 구조, panel collapse 상태, 데스크톱 좌/우 패널 폭 조절 handle, 전체 워크벤치 높이 조절 handle만 담당한다. 워크벤치 본문은 VTK.js viewer 표시 공간을 확보하기 위해 조절 가능한 고정 높이 안에 배치하고, 좌측/중앙/우측 패널은 같은 높이 안에서 서로 독립된 내부 스크롤 경계를 가진다. `xl` 미만 compact layout에서는 좌측 세션 트리와 우측 context panel을 각각 공통 Radix `Sheet` 기반 좌/우 overlay drawer로 열어 desktop 기능을 유지한다. drawer는 명시적 close, backdrop/Escape 닫기, focus trap과 trigger focus 복원을 제공한다. 좌/우 폭 조절 handle과 하단 전체 높이 handle은 VTK canvas보다 높은 stacking layer에 두며 compact layout에서는 숨긴다.
- `SimulationTreeSidebar`는 `useChatSessions`, `useSimulationList`, `useSimulationJobResults`를 사용해 chat session -> linked simulation -> selected simulation jobs 트리를 구성한다. 전체 simulation별 job을 반복 조회하지 않고 현재 선택된 simulation의 job만 채운다. 사용자가 다른 simulation job 패널을 펼치면 해당 simulation 선택 흐름을 트리거해 실제 job 목록을 로드한다. 세션은 좌측 패널 상단에서 backend page/size 응답으로 이동하고, rename/delete는 `useChatSessions`의 `updateChatSession`/`deleteChatSession` helper 경계를 통해 수행한다. 현재 simulation의 job 목록은 로드된 cache-only 응답 안에서 client page를 나눈다.
- `WorkbenchTabs`는 기본 `chat`, `visualization`, `resultExplorer` 세 중앙 탭과 `admin`/`kmu_cmsl` 역할에만 노출되는 `nodeMonitoring` 네 번째 탭의 전환 및 고정 높이 탭 content frame만 담당한다. 실제 tab trigger는 44px touch target을 유지한다. 390px portrait에서는 하단 navigation에 icon과 label을 함께 표시하고, 짧은 landscape에서는 icon rail과 accessible name을 제공하며, tablet 이상에서는 상단 segmented label을 표시한다. 탭 바깥의 중앙 스크롤을 만들지 않고 각 탭 view가 필요한 내부 스크롤 경계를 소유한다.
- `ChatWorkbenchView`, `VisualizationWorkbenchView`, `ResultExplorerWorkbenchView`는 각 기본 중앙 탭의 frame과 empty state만 담당하고 기존 chat/result/viewer 컴포넌트를 재사용한다. 채팅 탭은 별도 simulation/job/input summary 카드를 두지 않고 `ChatPanel`의 compact header가 현재 chat session title, rename, delete intent를 노출한다. 하단 입력 영역은 고정하고 message timeline 영역만 남은 높이에서 스크롤한다. Result Explorer 탭은 자체 result content 스크롤을 가진다.
- `NodeMonitoringQueryPanel`은 권한형 `nodeMonitoring` 탭이 활성화된 동안만 `useNodeMonitoringQueries`를 연결하고, `NodeMonitoringPanel`에 조회 상태와 refresh intent를 전달한다. 역할 판정과 active tab 보정은 `Simulation2Page`가 담당하며 panel은 API endpoint 문자열을 직접 만들지 않는다.
- `ContextPanel`과 탭별 context panel은 현재 탭에 맞는 요약과 액션을 노출한다. 시각화 context panel은 backend result field만 고르는 field/open/close 액션, viewer toolbar 도구 portal host, timestep 이동 간격과 cache 저장 간격/배수 input portal host, 별도 `ElectricPotentialPanel`을 제공한다. API endpoint 문자열, backend DTO parsing, VTK 분석 계산을 직접 구현하지 않는다.
- `ElectricPotentialPanel`은 선택된 viewer pane의 현재 실제 timestep을 `runElectricPotentialAnalysis`에 전달하는 `convert to electrochemical potential energy` 버튼과 완료된 pane의 `ElectricPotential_V` loaded 상태를 소유한다. 파생 field가 활성화되면 같은 버튼을 `convert to previous field`로 바꾸고, 클릭 시 새 API 요청 없이 `restore` event를 `Simulation2Page` orchestration에 전달해 보존된 일반 field로 복귀한다. 파생 content가 공유 `VtkRequestCache`에 남아 있으면 다음 변환 클릭도 POST를 반복하지 않고 `activate-cached` event로 같은 cache entry를 다시 선택한다. 별도 popup이나 viewer를 만들지 않으며, 처리 상태와 완료 event를 상위에 전달한다. `iP1` exact source field가 없으면 새 변환을 시작하지 않지만 활성 파생 field의 복귀는 허용한다.
- `electricPotentialSource.ts`는 명시적 POST run과 read-only viewer content 경계를 분리한다. run은 POST 응답 뒤 GET lifecycle을 polling하고, `loadElectricPotentialContent`는 분석을 생성하지 않고 lifecycle과 canonical camelCase content manifest만 읽는다. Manifest의 일시적 `409 CONFLICT`는 artifact 준비 상태로 polling하고, 이후 공통 chunk loader의 chunk `409`는 snapshot 변경으로 구분한다. 완료된 pane은 같은 `VtkResultViewer`의 field source를 `ElectricPotential_V`로 교체하고 `iP1`의 실제 timestep catalog를 metadata source로 사용한다. `VtkRequestCache`는 조립된 PVTR/VTR를 기존 viewer pipeline에 공급하며 해당 파생 field에서는 current timestep 외 buffer/background prefetch를 수행하지 않는다. `VtkResultViewer`는 `ElectricPotential_V` 진입 시 signed potential 분포를 일반 field와 시각적으로 구분할 수 있도록 `Cool warm` diverging color map을 적용하고, 일반 field로 돌아가면 이전 사용자 color map을 복원한다.
- `ResultWorkspace`는 pane별 일반 field와 Dohyen derived field override를 분리한다. `Simulation2Page`가 중앙 viewer와 오른쪽 `ElectricPotentialPanel`을 하나의 `VtkRequestCacheProvider` 아래에 두므로 같은 `(resultId, field, timestep)`의 원본·파생 content가 서로 다른 key로 동시에 보존되고 양쪽에서 조회된다. Dohyen 처리와 content 로딩 중에는 선택 pane의 기존 `VtkTimestepLoadingOverlay`를 재사용하고, derived content가 준비되면 동일 canvas에서 현재 timestep 이미지를 대체한다. 일반 backend Field selector에는 derived field를 삽입하지 않고 오른쪽 변환 버튼 아래의 loaded 상태로 현재 override를 표시한다. 사용자가 `convert to previous field`를 누르거나 field/timestep을 바꾸면 해당 pane의 derived override와 loaded 상태만 해제하며 cache entry는 byte-LRU 정책에 맡긴다.
- `VtkResultViewer`는 API 서버가 반환한 timestep content를 VTK.js 장면으로 렌더링하고, 현재/cached VTK view model 기반 후처리 분석 UI를 표시하는 client component다. field selector, render mode(points/surface/wireframe) selector, viewer background color picker, visible label이 있는 상단 viewer toolbar, 현재 카메라 기준 X/Y/Z 방향을 보여주는 좌측 상단 축 overlay, 이동·폭/높이 조절 가능한 세로 `ScalarBarActor`, debounced timeline, 실제 field-file timestep label 선택/직접 입력 이동, label 배열 위치 기반 이전/다음 이동, 현재 timestep 물리 시간 표시, 한 손가락 회전/두 손가락 확대·축소/세 손가락 이동, color map 선택/사용자 팔레트 조작, 후처리 분석, PNG/CSV browser-local export, 도구별 도움말 dialog를 담당한다. scalar bar는 현재 lookup table과 range를 공유하고 field 이름을 세로로 표시한다. max가 최상단, min이 최하단인 10개 구간/11개 tick을 사용하며 label은 소수 둘째 자리까지만 반올림한다. 기본 폭은 viewer의 10%다. 별도 이동/크기 아이콘 없이 범례 본체 pointer drag는 이동, 좌우 테두리는 폭, 상하 테두리는 높이, 네 모서리는 폭과 높이를 함께 조절한다. 범례 본체와 네 테두리는 keyboard arrow 조절도 지원하고 viewer 경계를 벗어나지 않는다. 직접 입력 draft는 실제 metadata 목록에서 가장 가까운 label로 보정하고 content endpoint에는 그 label만 전달한다. 선택 content가 실패하면 실패한 timestep 선택을 유지하고 scalar bar를 숨긴 뒤 stale scene을 제거해 오류를 표시한다. VTK canvas는 중앙 viewer container의 남은 높이를 채우며, 별도 viewer 자체 높이 handle은 두지 않는다. PNG export는 camera를 reset하지 않고 이동·크기 조절된 scalar bar가 포함된 현재 VTK render window state를 캡처한다.
- `TimestepCacheSavingControls`는 cache 간격과 배수 draft/keyboard commit/검증만 담당한다. 배수는 100 이하로 제한하며 actual content cache의 200 MiB 자동 warm 목표와 250 MiB LRU 정리 trigger는 cache 계층에 위임한다.
- `useVtkCachePreferences`는 기본 간격 1/배수 5를 정규화하고 `localStorage`에 브라우저 단위로 저장·복구한다. 과거 이전/이후 설정은 간격 1과 두 방향 중 큰 배수로 이관한다. 서버 사용자 설정, backend DTO, VTK content 자체는 저장하지 않는다.
- `useVtkTimestepCache`는 viewer가 열린 동안 actual timestep label catalog polling과 사용자 지정 대칭 sliding-window content cache를 담당한다. `VtkRequestCache`가 count metadata와 paginated field-file label을 결합하며, growing catalog는 마지막 미완성 page부터 이어 받는다. Current와 buffer content는 동일 label의 manifest→numbered chunks 조립 전체를 하나의 cache/in-flight 응답으로 재사용하고, hook과 viewer에는 조립이 끝난 full-piece DTO만 공개한다. Local window 준비 뒤 nearest label부터 한 요청씩 shared cache를 200 MiB까지 warm한다. Shared LRU는 250 MiB 초과 전에는 삭제하지 않고 초과 시 200 MiB 이하까지 정리하며, demand와 prefetch hit/miss를 분리한다. Field 변경은 기존 actor를 stale 처리한 뒤 기존 current label의 새 field content manifest와 metadata를 병렬 요청한다.
- `useVtkTimestepLoadFailureNotification`은 선택된 timestep content 실패를 한 번씩 알리는 notification-only hook이다. 실패한 선택값을 다른 timestep으로 바꾸지 않으며 같은 timestep을 다시 시도한 뒤 재실패하면 새 실패로 알린다.
- `VtkRequestCacheProvider`의 실제 unmount cleanup은 다음 task까지 지연된다. 같은 tick에 다시 mount되는 React StrictMode effect probe에서는 cleanup을 취소해 metadata pagination과 content in-flight cache를 중복 생성하지 않고, 실제 unmount에서는 예정된 cleanup이 cache와 request를 정리한다.
- `vtkMobileGestureController.ts`는 VTK canvas의 touch pointer를 capture 단계에서 추적하고 VTK.js interactor의 공개 gesture event로 변환한다. 한 손가락은 기존 trackball event 경로를 유지하고, 두 손가락은 `Pinch`, 세 손가락은 `Pan`만 발생시키며 scene cleanup 시 capture listener와 진행 중 gesture 상태를 정리한다. 읽기 전용인 VTK `recognizeGesture` 메서드는 교체하지 않는다.
- `useVtkTimestepCache`가 노출하는 cached ready content는 분석 계산을 위한 읽기 전용 입력이며, 분석 패널은 이 데이터를 사용해도 추가 endpoint 호출을 만들지 않는다.
- `vtkRectilinearPointCloud.ts`는 PVTR/VTR XML 문자열을 DOMParser로 해석해 VTK.js `PolyData` points, 가능한 경우 surface quad cells, 분석용 좌표/grid/scalar view model, backend `physical_time` 우선 물리 시간 메타데이터로 변환한다. backend `physical_time`이 없으면 VTK FieldData/TimeValue 기반 물리 시간을 fallback으로 사용한다. backend DTO와 UI 상태를 섞지 않는다.
- `vtkAnalysis.ts`는 scalar range 병합, point probe, histogram, ROI statistics, line profile, cached phase fraction, cached mass check, CSV 직렬화를 순수 함수로 제공한다. VTK.js 런타임이나 backend API helper를 import하지 않는다.
- `vtkColorMaps.ts`는 VTK color transfer function에 주입할 color stop template, 사용자 팔레트 stop 검증, 사용자 의미 label 보존, scalar range 기반 10구간 tick 계산과 viewer-local legend layout clamp/VTK 좌표 변환을 담당한다. API DTO나 backend visualization session 상태와 결합하지 않는다.
- `vtkCameraAxes.ts`는 VTK camera position/focal point/view-up을 화면 기준 X/Y/Z 축 overlay vector로 변환하는 순수 helper다. VTK.js 런타임이나 backend API helper를 import하지 않는다.
- Legacy Trame/Lab Server direct viewer components are removed. `/simulation2` visualization uses `VtkResultViewer` with API server result content only.
- `PFMSimulationPage`는 legacy workbench로 남아 있지만 PFM backend 호출은 `lib/api/chatSessions.ts`, `jobs.ts`, `results.ts` helper 뒤에 둔다. 자체 `fetch`/`apiRequest` 구현을 두지 않는다.

## 회귀 테스트 경계
- API helper contract는 `lib/api/*.test.ts`에서 path/query/body/binary 단위로 검증한다.
- `JobResultListCard.test.tsx`는 result row 선택과 visualization 생성 액션이 분리되어 있음을 검증한다.
- `ResultExplorerPanel.test.tsx`는 result detail/files/excerpt 표시, field catalog/file API 미호출, 기본 result file download 실패 격리를 검증한다.
- `VtkResultViewer` and its cache/color-map utilities cover direct VTK viewer behavior; no Lab Server viewer iframe/control test is kept.
- `ApiErrorDetailsPanel.test.tsx`와 `lib/api/errors.test.ts`는 Phase 6 error details 보존, user/admin 표시 차이, redaction을 검증한다.
- `scripts/check-pfm-api-boundaries.mjs`는 `Simulation2Page`가 resource endpoint 문자열이나 `apiRequest`/`authFetch`를 직접 사용하지 않는지 점검한다.

## 프로필 메모

### Next.js
- 'use client'는 필요한 파일에만 선언한다.
- 서버 전용 비밀값과 브라우저 공개 환경 변수를 구분한다.
- 데이터 변경은 server action 또는 route handler로 경계를 명확히 한다.
- 캐시, revalidate, dynamic 설정은 데이터 신선도 요구사항과 함께 문서화한다.
