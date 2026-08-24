# pfm-FE 컴포넌트와 모듈 경계

## 목적

화면, feature orchestration, 상태, API DTO와 외부 transport가 섞이지 않도록 현재 코드의 소유 경계를 정의한다. 여기서 component는 React UI 단위, module은 hook/store/API adapter/pure helper를 모두 포함한다.

## 분리 원칙

| 단위 | 책임 | 입력/출력 | 포함하면 안 되는 것 |
| --- | --- | --- | --- |
| App Router page | URL params/search params 해석, guard와 page component 조립 | route params → props | 비즈니스 validation, raw fetch |
| Page component | 기능 화면 orchestration | route/user context, feature result | 공통 transport 구현 |
| Feature component | 사용자 interaction과 표현 | typed props/callback | token 처리, upstream URL 조립 |
| Presentational component | DOM, style, 접근성 | serializable/view props | server state 조회와 mutation |
| Feature hook | 비동기 lifecycle, 상태 전이, cleanup | ids/options → state/actions | 큰 JSX tree |
| Zustand store | 복구할 client draft와 action | serializable state | PFM server state 원본 복제 |
| API module | DTO, endpoint, query/body mapping | typed request → typed result | React state와 toast |
| Pure helper/mapper | deterministic validation/변환 | value → value | network, storage, DOM side effect |
| Route handler | request/response transport | HTTP → HTTP | UI workflow 판단 |
| Server adapter | process/SDK/external client lifecycle | typed input → typed result/error | client import |

## 공통 컴포넌트와 기능 전용 컴포넌트

### 공통 UI

`components/ui/**`는 Button, Dialog, Table, Tabs처럼 도메인을 모르는 primitive다. 공통 primitive는 다음 조건을 만족해야 한다.

- PFM DTO나 resource id를 직접 알지 않는다.
- API를 호출하거나 auth token을 읽지 않는다.
- 접근성 role, label, focus behavior를 props/primitive 계약으로 제공한다.
- feature 문구와 상태 전이는 호출자가 전달한다.

공통 shadcn 의미 토큰은 채널 값이므로 `hsl(var(--token))`으로 소비한다. 반면 `--pfm-*`처럼 완성된 색상 값을 담는 PFM 토큰은 `var(--pfm-*)`로 직접 소비하며 다시 `hsl()`로 감싸지 않는다. PFM 기능 스타일은 `pfm-*`/`--pfm-*` 네임스페이스와 `/simulation2` 기능 경계를 유지한다. 단순 색상·간격·배치·상태 표현은 Tailwind utility를 우선하고, pseudo-element, container query, 낮은 높이 viewport 대응처럼 구조가 복합적인 규칙은 해당 기능의 CSS Module이 소유한다.

`components/layout/**`는 사이트 공통 Header/Footer/navigation을 소유한다. 현재 route와 auth-visible action을 표시할 수 있지만 시뮬레이션 use case를 실행하지 않는다. Desktop과 mobile의 `PFM Tools`는 내부 `/simulation2` 진입점과 외부 `https://icape.kr/` CMSL Cluster 이동을 동일하게 제공한다.

### 공개 사이트/CMS

- `components/pages/public/**`: route 단위 공개 화면
- `components/public-site/**`: carousel, research template, member modal처럼 여러 공개 화면에서 재사용하는 표현
- `components/pages/board/**`: CMS notice/gallery 목록·상세·편집과 edit guard
- `components/pages/cms/**`: CMS page/record/asset 편집 전용 UI. `useCmsAssetDelete`가 삭제 target, 동기 lock, mutation과 cache 정리를 소유
- `components/cms/CmsImage.tsx`: CMS asset URL 표현 경계
- `lib/contactEmailClient.ts`: 공개 문의 form의 EmailJS 설정, SDK 호출과 provider 실패 매핑 경계

Public CMS read와 Admin write의 endpoint/DTO adapter는 `lib/api/cms.ts`가 소유한다. 전체 record/asset pagination의 page shape·ID 검증, first-page confirmation, 제한된 consistency 재순회와 incomplete 오류 매핑은 `lib/api/cmsStableTraversal.ts`가 소유한다. CMS DTO의 `data`는 backend가 resource별 JSON을 보존하므로 API 계층에서는 generic record이며, 각 화면이 자신의 view model로 좁힌다.

### 인증과 관리자

- `components/pages/auth/LoginPage.tsx`: 로그인, 계정 신청, 이메일 인증, 비밀번호 재설정의 표현과 form interaction
- `components/pages/auth/useEmailVerificationFlow.ts`: 이메일 인증 identity/generation, 발송·확인 operation과 닫기 cleanup
- `lib/authRedirect.ts`: 로그인 화면과 보호 route guard가 공유하는 안전한 내부 `next` 계산과 이동
- `components/pages/simulation/simulation2/pfmAuthGate.tsx`: verified PFM route guard
- `hooks/useCmsAdminUser.ts`: CMS edit route의 8초 admin 확인
- `components/pages/admin/AdminPage3.tsx`: admin query 조립과 tab URL state. 선택 Simulation의 Result metadata/field/file/download와 direct VTK 화면을 연결
- `components/pages/admin/useAdminInputPreview.ts`: 선택 Simulation에 귀속된 input preview mutation과 stale callback 차단
- `components/pages/admin/useCmsRecordDelete.ts`: CMS resource별 삭제 lock, pending/error와 query invalidation
- `components/pages/admin/admin*Panel.tsx`: resource별 표현과 interaction
- `components/pages/admin/adminSimulationResultsPanel.tsx`: Result 목록·상세·field/file 탐색과
  파일 다운로드, 선택 Result의 browser vtk.js 진입점
- `components/pages/admin/adminPolling.ts`: active Job HTTP polling 상태/주기 정책
- `components/pages/admin/adminUrlState.ts`: query string ↔ admin view state의 pure mapping

Admin panel은 TanStack Query result와 callback을 props로 받는다. endpoint와 mutation body는 `lib/api/admin.ts`, `lib/api/results.ts`, `lib/api/cms.ts`, `lib/api/feedbackForms.ts`가 소유한다. Server animation/composite/export는 확인된 HTTP 계약이 없어 노출하지 않는다.

### Simulation workbench

```text
Simulation2Page
  PfmWorkbenchLayout
    left: SimulationTreeSidebar
    mainStage: WorkbenchTabs
      ChatWorkbenchView
      ParametersWorkbenchView
      VisualizationWorkbenchView
        ResultWorkspace(viewer)
      ResultExplorerWorkbenchView
        JobResultListCard
        ResultWorkspace(explorer)
      NodeMonitoringQueryPanel
    right: ContextPanel
      ChatContextPanel
      VisualizationContextPanel
      ResultContextPanel
        JobLogContextPanel
```

| 모듈 | 소유 책임 |
| --- | --- |
| `Simulation2Page.tsx` | 선택된 session/simulation/job/result와 direct viewer를 하나의 workflow로 조정하고, 좌측 Simulation/Job 선택 또는 Result 탭 진입 시 대상 completed Result를 조회해 viewer view state에 반영 |
| `workflowTypes.ts` | 화면 workflow view model과 stage enum |
| `workflowMappers.ts` | backend simulation/job status를 workflow로 변환 |
| `workflowHelpers.ts` | 저장 가능 조건, error/warning 표시 모델, HTTP monitor polling/backoff 상수 |
| `chatMessageState.ts` | API message DTO를 UI message view model로 변환하고 authoritative snapshot과 optimistic message를 server/client identity로 병합 |
| `useChatMessageOperations.ts` | session별 `{clientMessageId, phase, knownServerMessageIds}` operation과 authoritative pending session 집합을 소유하고 draft/message reconciliation을 수행 |
| `useChatSessions.ts` | session 목록, pagination과 mutation reconciliation의 단일 조회 owner |
| `useSimulationList.ts` | sidebar용 simulation summary catalog와 pagination의 단일 조회 owner |
| `useSimulationJobResults.ts` | 선택 simulation의 Job/Result 목록 단일 owner. Active simulation 선택에서는 초기 Result 조회를 생략하고, Job 복원·목록 UI가 같은 Job snapshot을 사용하며, terminal availability는 같은 Result snapshot에서 현재 Job ID에 속한 completed Result로만 판정 |
| `useJobMonitorSession.ts` | 3초마다 Job events `sync=true` 후 detail `sync=false`를 읽는 연속 HTTP polling, terminal bounded convergence, cleanup과 stale response 방지 |
| `SimulationTreeSidebar.tsx` | session 아래 Simulation/Job 선택과 completed Result 열기 intent를 page에 전달한다. API endpoint와 VTK request lifecycle은 직접 소유하지 않는다 |
| `ChatPanel.tsx` | chat message 입력/전송/feedback, assistant 응답 대기와 assistant message의 `pending|completed|failed` 상태를 표시. Composer는 현재 LLM message 요청 중에만 잠기며 active Job monitor의 loading 상태와 독립적으로 동작 |
| `ContextInformationDisclosure.tsx` | 우측 sidebar의 technical resource identity를 기본 비노출 상태로 유지하고 접근 가능한 `i` toggle로만 표시·숨김 |
| `ChatContextPanel.tsx` | 우측 sidebar에서 simulation status/events/error, rendered `AA_PFM_input.TXT` 읽기 전용 미리보기와 진행 중 작업 중지·결과 action 표시. Simulation/Job ID는 기본적으로 숨기고 information toggle에서만 표시하며, Parameter 검토·수정과 새 simulation 실행 action은 소유하지 않음 |
| `WorkbenchActionErrorPopup.tsx` | 파라미터 저장·실행을 포함한 workbench action 오류를 ContextPanel 밖의 viewport 우측 하단에 표시하고, 상세 원인과 접근 가능한 닫기 action을 제공. Runtime parameter literal은 표시하지 않음 |
| `ResultContextPanel.tsx` | Result 탐색 sidebar에서 resource metadata, information toggle과 상태/필드 badge를 중복 표시하지 않고 결과 action만 표시 |
| `JobLogContextPanel.tsx` | 결과 탭 우측 sidebar의 마지막에서 선택 Result Job의 현재 Lab 로그 section snapshot, 현재 줄 수, 첫 section 대기·stale snapshot·요청 오류 상태 표시 |
| `useJobLog.ts` | 대상 Job의 로그를 즉시 읽고 응답의 `polling`/`pollAfterMilliseconds`에 따라 중첩 없이 순차 조회하며 대상 변경·화면 전환 시 request와 timer를 취소 |
| `feedbackPromptDeferralStorage.ts` | `나중에`를 선택한 terminal Job ID를 현재 로그인 세션 식별자와 함께 browser storage에 기록하고 팝업 표시 전 조회하는 feature storage adapter |
| `VisualizationContextPanel.tsx` | Result ID를 기본적으로 숨기고 information toggle에서만 표시하며, 선택 Result/field/timestep과 direct VTK metadata/content loading, empty/error와 명시적 재시도 표시 |
| `ParametersWorkbenchView.tsx` | Parameters의 scrollable editor 본문과 고정 하단 action bar를 조립한다. 하단 bar는 파라미터 저장 버튼을 실행 버튼 바로 왼쪽에 배치하고 각 action의 disabled 사유를 연결해, 긴 parameter 목록의 scroll 위치와 무관하게 저장과 실행을 제공한다 |
| `ParameterPanel.tsx` | API ordered parameter를 동적 12-category Map으로 구성하고, 비어 있지 않은 category를 Map 순서의 가로 스크롤 하위 tablist로 표시해 선택한 category panel만 렌더링하되 내부 phase count `NPHAT`는 숨기는 manual parameter editor. 하위 tablist는 메인 Parameters content의 형제 내비게이션으로 배치하고 상단 radius를 소유하며, 바로 아래 Parameters content는 상단 radius 없이 이어진다. 본문은 card/max-width shell 없이 main stage 전체 폭을 사용한다. Pointer가 tablist 위에 있을 때 수직 우세 wheel 입력을 가로 이동으로 변환하고 수평 우세 입력은 browser native 가로 scroll에 맡기며, 이동 방향의 가로 경계에서는 event를 소비하지 않아 바깥 page scroll을 유지한다. Category 선택은 parameter/API 값과 분리된 local UI state다. 현재 Job status가 정확히 `running`인 동안만 parameter 편집·파일 가져오기·PyCalphad 재계산·저장을 잠그며, Job이 없거나 `submitted|pending|completed|failed|cancelled`이면 편집을 허용한다. 본문 하단에는 저장 action이나 생성 input 미리보기를 렌더링하지 않는다 |
| `HistoricalExperimentImportDialog.tsx` + `useHistoricalJobInputSelection.ts` | Dialog는 표현과 사용자 intent만 소유하고 hook은 동일 open generation 아래 Job 목록·선택·미리보기·import와 stale completion 차단을 소유 |
| `parameterCategories.ts` | field inventory 없이 12개 category metadata와 canonical input family 분류를 제공하고 API 응답마다 category Map을 재구성; 별도 friendly-name Map으로 nullable label UX 보완 |
| `simulationParameterMappers.ts` | canonical parameter DTO와 편집 view model 변환, 선택 template runtime literal의 실제 input value 반영, comma로 입력된 유효 `PH*` 개수에 따른 내부 `NPHAT` 동기화와 제한 없는 UI 확장 |
| `PreRunReviewDialog.tsx` | 제출 전 title/description/MPI/TDB 검토 view model |
| `ResultWorkspace.tsx` | result와 viewer split layout |
| `usePfmDraftStore.ts` | chat/recent file/uncertain create의 session draft |
| `usePfmParameterDraftStore.ts` | manual parameter의 현재 탭 `sessionStorage` draft |

`PfmWorkbenchLayout`은 global Header 아래의 가용 viewport를 border/radius/shadow 없는 edge-to-edge 화면으로 채우고, desktop에서 `SimulationTreeSidebar / mainStage(WorkbenchTabs) / ContextPanel`의 세 폭을 소유한다. 좌우 panel은 pixel 기반 최소폭(240px/260px)을 유지하되 고정 최대폭을 두지 않는다. 유효 최대폭은 매 resize 시점의 workbench container 폭에서 반대편 열린 panel의 최소폭과 8px sash들을 뺀 값이며, 한쪽만 열리면 sash를 제외한 container 전체 폭까지 확장할 수 있다.

Desktop pointer resize는 VS Code SplitView의 **중앙 표시 snap 경계와 sibling 폭 분배**를 벤치마킹한다. 확대하려는 panel은 먼저 중앙의 420px 초과 여유 폭을 사용하고, 이어서 반대편 panel을 최소폭까지 줄인다. 중앙은 표시 중에는 420px 아래로 줄지 않으며, 그 뒤 사용자의 raw drag 의도상 잔여 중앙 폭이 절반인 210px 경계에 도달하면 `420px -> 0px`으로 snap된다. VS Code의 방향별 comparator까지 반영해 좌측 sash(`main`이 snap-after)는 210px 이하, 우측 sash(`main`이 snap-before)는 210px 미만에서 숨긴다. snap 직후 해제된 중앙 폭은 raw pointer 이동량만 확대 panel에 반영하고 나머지는 반대 panel에 보존하며, 추가 outward drag에 따라 확대 panel이 container 기반 최대폭까지 도달한다. 역방향 복원 경계는 반대 panel에 남은 축소 여유를 210px에서 차감해 계산하고, 좌측은 경계 초과, 우측은 경계 이상에서 복원한다.

Snap은 overlay를 만들지 않고 중앙 grid track을 0으로 바꾸며 내부 wrapper만 `hidden(display:none)` 처리하므로 `WorkbenchTabs`, tree/context의 local state, polling, Result/VTK cache의 component instance는 유지된다. Keyboard `End`와 최소폭에서의 추가 확대는 snap, `Home`과 snap 상태의 축소는 복원으로 연결한다. Container 폭 변경 자체는 snap event를 만들지 않는다. 중앙 표시 상태에서는 좌우 폭을 줄여 420px을 보존하고, snap 상태에서는 snap을 만든 panel을 기준으로 container 변경과 panel open/close를 재분배한다. snap owner panel을 닫으면 중앙을 복원한다. Compact(`<=1279px`)에서는 이 desktop snap 표시를 적용하지 않고 기존 좌우 drawer overlay 계약을 사용한다.

Chat과 Parameters 화면은 별도의 고정 `max-width`나 외곽 card shell을 두지 않고 중앙 영역 전체 폭으로 확장한다. Chat 메시지와 입력 frame, Parameters 편집 본문은 각각 viewport 기반 `clamp()` 내부 gutter를 사용한다.

`WorkflowState`는 server entity가 아니라 UI view model이다. API response를 그대로 store에 장기 복제하지 않고, 현재 화면을 그리는 데 필요한 id/status/progress/error와 사용자가 편집 중인 값만 유지한다. `visualizableResultId`는 열 수 있는 최신 Result, `visualizationResultId`는 현재 렌더링할 Result source로 의미를 분리하며 둘 다 backend Result UUID다. 별도 visualization/session ID는 생성하거나 복제하지 않는다. Result 목록처럼 여러 영역이 소비하는 server data는 resource owner의 동일 snapshot을 전달하며, page가 같은 목록을 별도로 다시 조회하지 않는다. Result detail은 page가 `resultId`별 in-flight request와 현재 선택 snapshot을 소유하고 Result Explorer와 visualization 진입 경로에 전달하며, 선택 generation이 바뀐 stale 응답은 폐기한다.

### 결과와 VTK viewer

| 모듈 | 경계 |
| --- | --- |
| `components/simulation/results/**` | result/field/file 탐색과 선택. 전달받은 동일 result detail snapshot 또는 in-flight request를 재사용 |
| `vtkResultDataSource.ts` | viewer가 소비하는 result API facade |
| `lib/api/visualizationContentChunks.ts` | 일반/파생 result content manifest 검증, 동시 최대 2개의 bounded chunk 조회, chunk 번호별 byte range 순서 검증과 PVTR/VTR 복원 |
| `useVtkTimestepCache.ts` | timestep 선택 복원, window, fetch/prefetch, failure retention |
| `VtkRequestCache.tsx` | root/piece request byte-LRU provider |
| `VtkResultViewer.tsx` | vtk.js scene lifecycle과 도구 orchestration |
| `vtkAnalysis.ts` | renderer 독립 계산/분석 |
| `VtkViewerToolbar.tsx`, control components | 사용자 입력과 접근 가능한 control UI |

`/simulation2`와 Admin의 Viewer는 backend visualization session 없이 Result detail의 field 후보를 선택하고 result timesteps/files/content를 직접 읽어 렌더한다. Active Job에서는 timestep metadata를 10초 polling하고 terminal 전환에서 final fresh read 뒤 중단한다. Field/timestep/colormap/camera/representation, 현재 화면 PNG와 CSV export는 `VtkResultViewer`의 browser vtk.js view state다. 대체 HTTP 계약이 없는 server animation/composite/export는 제공하지 않는다.

`VtkResultViewer`의 기본 렌더링 방식은 `surface`다. 표면 cell이 없는 point-only 데이터는 기존 안전 경계에 따라 `points`로 자동 폴백한다.

## Props와 View model 규칙

- component의 공개 props에는 의미 있는 interface/type을 둔다.
- ID, status, user context는 primitive 묶음 대신 해당 기능의 좁은 typed model을 선호한다.
- API DTO는 `lib/api/*`에서 정의하고, 화면 전용 selection/layout/error 상태는 feature 폴더에서 정의한다.
- `Date` 객체가 필요한 chat UI와 ISO string인 API DTO를 구분한다.
- optional과 nullable은 구분한다. `undefined`는 전송 생략, `null`은 계약상 명시적 비어 있음일 수 있다.
- mutation callback은 해당 panel이 필요한 intent 이름(`onCancelJob`, `onSelectResult`)으로 전달한다.

## API DTO와 UI View model 변환

| Source DTO | 변환 위치 | UI model/효과 |
| --- | --- | --- |
| FastAPI 422 detail | `lib/apiClient.ts` | `ApiError`의 validation fields |
| Chat message history DTO | `lib/api/chatSessions.ts`, `chatMessageState.ts` | canonical processing `status`와 UI delivery/processing 상태. GET/POST 모두 필수 `status` 누락, 명시적 invalid 값과 미지원 enum을 계약 오류로 거부 |
| Simulation detail | `lib/api/simulations.ts` | `parameters`가 object가 아니면 `{}`로 정규화 |
| Simulation/Job status | `workflowMappers.ts` | `WorkflowStage` |
| `AA_PFM_input.txt` conversion | `lib/api/simulations.ts`, `simulationParameterMappers.ts` | 변환 값에 선택 template 또는 live dictionary의 exact `actualInputName`을 결합한 editable draft; template/alloy/TDB/MPI는 별도 선택 |
| `AA_PFM_input.TXT` preview | `lib/api/simulations.ts`, `simulationParameterMappers.ts` | canonical `inputName`과 exact runtime 철자를 포함한 parameter 및 실행 옵션을 renderer request로 변환하고 응답 text를 그대로 표시·다운로드 |
| Job detail/event HTTP snapshot | `workflowMappers.ts` | status/current step/error hint |
| CMS content DTO | public/board page boundary | resource-specific display record |
| TDB capabilities | `lib/api/phaseCalculator.ts` | calculator database definition |
| VTK content DTO | `results.ts`, `resultDerivedOutputs.ts` | root/piece content와 viewer shape |
| API error | `lib/api/errors.ts`, workflow helper | 사용자 메시지, retry/category, 안전한 details |

변환 후에도 원 계약을 잃으면 안 된다. 특히 canonical `inputName`과 exact `actualInputName`, root/piece file 역할, nullable timestamps, enum 값은 임의로 바꾸지 않는다.

## 상태 소유 규칙

| 상태 | Owner |
| --- | --- |
| PFM resource/server data | PFM API + TanStack Query 또는 단일 feature fetch hook의 공유 snapshot |
| 현재 workbench selection/workflow | `Simulation2Page`와 feature hook |
| chat DTO/view model 변환과 in-flight operation | `chatMessageState` + `useChatMessageOperations` |
| rendered input preview와 loading/error | `Simulation2Page` transient workflow/view state |
| pane별 VTK timestep 선택 | `Simulation2Page`; viewer 재마운트 시 초기 선택으로 재주입 |
| chat 입력/recent file/불확실 create | `usePfmDraftStore` (`sessionStorage`) |
| 새 빈 chat session URL handoff | `newEmptyChatSessionMarker` (`sessionStorage`, one-shot) |
| manual parameter draft | `usePfmParameterDraftStore` (`sessionStorage`) |
| VTK hot payload/cache entry | viewer hook/provider memory |
| VTK persistent payload/cache entry | `VtkIndexedDbCache` (IndexedDB) |
| auth token | `authTokenStorage` (`sessionStorage`) |
| language | `LanguageProvider` (`localStorage`) |
| admin tab/filter/selection | URL query + component state |

상세한 enum과 lifecycle은 [상태 문서](state.md)를 따른다.

## 오류, Empty state, Loading 계약

- Query 기반 panel은 `loading`, `error`, `empty`, `data`를 구분한다.
- 보호 route는 권한 확인 전 protected child를 렌더하지 않는다.
- API 오류의 원문 token/header/credential을 UI details로 노출하지 않는다.
- create 요청의 network 결과가 불확실하면 무조건 재전송하지 않고 uncertain marker와 목록 재조회로 reconciliation한다.
- VTK timestep load 실패 시 마지막 정상 frame을 유지하고 실패 상태/재시도 UI를 별도로 표시한다.
- mock 연동은 disabled control 또는 “연동되지 않음” 상태를 표시하며 가짜 성공 데이터를 만들지 않는다.

## 재사용 판단

다음 중 둘 이상을 만족하면 공통 module 후보로 본다.

- 두 기능 이상에서 같은 의미와 계약으로 사용한다.
- 도메인 id나 endpoint를 몰라도 동작한다.
- props가 특정 page의 전체 state를 요구하지 않는다.
- 독립적으로 검토할 수 있고 lifecycle 소유가 명확하다.

단순히 JSX 모양이 비슷하지만 권한, state transition, DTO가 다른 경우에는 feature 전용으로 유지한다. Simulation과 Admin이 같은 Result/VTK 계약을 소비할 때는 data adapter와 viewer를 재사용하고 route별 선택·권한 orchestration만 분리한다.

## 현재 예외와 신규 코드 원칙

| 예외 | 현재 위치 | 신규 작업 원칙 |
| --- | --- | --- |
| 외부 EmailJS SDK | `ContactPage.tsx` → `lib/contactEmailClient.ts` | UI는 form 검증과 사용자 피드백만 소유하고 SDK 설정·호출·실패 매핑은 전용 client가 소유 |
| direct legacy backend | `lib/api/legacySimulation.ts` | 신규 사용 금지, PFM proxy 사용 |
| loose CMS JSON | `lib/api/cms.ts` | resource page 경계에서 명시적 view model로 좁힘 |
| loose simulation parameter snapshot | `sharedTypes.ts` | canonical/manual mapper에서 검증하고 UI에서 추측하지 않음 |

## 변경 시 동시 검토 대상

- Page/route 추가: [directory.md](directory.md), API route면 API 문서
- 상태/enum 추가: [state.md](state.md), transition이 있으면 [flow.md](flow.md)
- API DTO 변경: `lib/api/*`, [API 명세](../api/specification.md)
- persisted state 변경: migration/version, [DB/저장소 문서](../database/schema.md)
- 외부 연동 변경: [architecture.md](architecture.md), timeout/retry/error mapping 문서
