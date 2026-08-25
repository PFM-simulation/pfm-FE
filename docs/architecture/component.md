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

`components/layout/**`는 사이트 공통 Header/Footer/navigation을 소유한다. 현재 route와 auth-visible action을 표시할 수 있지만 시뮬레이션 use case를 실행하지 않는다.

### 공개 사이트/CMS

- `components/pages/public/**`: route 단위 공개 화면, 교수 profile 표현과 경력을 제외하는 명예교수 전용 wrapper
- `components/public-site/**`: carousel, research template, member modal처럼 여러 공개 화면에서 재사용하는 표현
- `components/pages/board/**`: CMS notice/gallery 목록·상세·편집과 edit guard
- `components/pages/cms/**`: CMS page/record/asset 편집 전용 UI. 교수 singleton은 공통 faculty profile editor를 사용하고, 명예교수 `profiles[]`는 같은 필드 계약에서 경력만 제외한 전용 editor를 사용한다.
- `components/cms/CmsImage.tsx`: CMS asset URL 표현 경계

Public CMS read는 `lib/api/cms.ts`의 `publicApiRequest`를 사용한다. Admin write는 같은 모듈의 보호 helper를 사용한다. CMS DTO의 `data`는 backend가 resource별 JSON을 보존하므로 API 계층에서는 generic record이며, 각 화면이 자신의 view model로 좁힌다.

People profile 표현 컴포넌트는 조회나 저장을 소유하지 않고 좁혀진 프로필 view model만 렌더한다. `ProfessorPage`는 `professor` page의 단일 객체를 전달하고 `EmeritusPage`는 `emeritus.content.profiles[]`를 배열 순서대로 `EmeritusProfessorProfile`에 전달한다. 명예교수 wrapper와 editor는 `experience`를 렌더링하거나 편집하지 않으며 나머지 교수 profile field를 유지한다. 관리자 faculty editor는 알려진 필드만 갱신하고 원본 object의 알 수 없는 JSON field를 보존한다. Member와 Alumni category는 영문 wire value를 유지하며 번역된 label은 화면 경계에서만 계산한다.

### 인증과 관리자

- `components/pages/auth/LoginPage.tsx`: 로그인, 계정 신청, 이메일 인증, 비밀번호 재설정의 UI state
- `components/pages/simulation/simulation2/pfmAuthGate.tsx`: verified PFM route guard
- `hooks/useCmsAdminUser.ts`: CMS edit route의 8초 admin 확인
- `components/pages/admin/AdminPage3.tsx`: admin query/mutation 조립과 tab URL state
- `components/pages/admin/AdminPage2.tsx`: CMS page/member/alumni/popup 목록과 편집 화면 전환. `/cmsl20043?tab=cms-content`의 명예교수 하위 탭은 `emeritus.profiles[]`를 공개 순서대로 보여주고 신규 등록, 개별 수정·삭제, 순서 변경으로 진입시킨다.
- `components/pages/cms/EditEmeritusProfessorPage.tsx`: 명예교수 한 명의 등록·수정 form. 경력을 제외하는 `EmeritusFacultyProfileEditor`와 asset picker를 조립하고, 기존 page/profile의 알 수 없는 JSON field를 보존한 채 전체 ordered `profiles[]`를 저장한다.
- `components/pages/admin/admin*Panel.tsx`: resource별 표현과 interaction
- `components/pages/admin/adminPolling.ts`: active Job과 Trame visualization readiness의 polling 상태/주기 정책
- `components/pages/admin/adminUrlState.ts`: query string ↔ admin view state의 pure mapping

Admin panel은 TanStack Query result와 callback을 props로 받는다. endpoint와 mutation body는 `lib/api/admin.ts`, `lib/api/cms.ts`, `lib/api/feedbackForms.ts`, `lib/api/visualizations.ts`가 소유한다.

### Simulation workbench

```text
Simulation2Page
  PfmWorkbenchLayout
    SimulationTreeSidebar
    WorkbenchTabs
      ChatWorkbenchView
      ParametersWorkbenchView
      ResultExplorerWorkbenchView
      VisualizationWorkbenchView
    ContextPanel
      ChatContextPanel
      ResultContextPanel
        JobLogContextPanel
      VisualizationContextPanel
```

| 모듈 | 소유 책임 |
| --- | --- |
| `Simulation2Page.tsx` | 선택된 session/simulation/job/result/visualization을 하나의 workflow로 조정 |
| `workflowTypes.ts` | 화면 workflow view model과 stage enum |
| `workflowMappers.ts` | backend simulation/job status와 WS message를 workflow로 변환 |
| `workflowHelpers.ts` | 저장 가능 조건, error/warning 표시 모델, polling 상수 |
| `useChatSessions.ts` | session 목록, pagination과 mutation reconciliation의 단일 조회 owner |
| `useSimulationList.ts` | sidebar용 simulation summary catalog와 pagination의 단일 조회 owner |
| `useSimulationJobResults.ts` | 선택 simulation의 Job/Result 목록 단일 owner. Active simulation 선택에서는 초기 Result 조회를 생략하고, Job 복원·목록 UI가 같은 Job snapshot을 사용하며, terminal availability는 같은 Result snapshot에서 현재 Job ID에 속한 completed Result로만 판정 |
| `useJobMonitorSession.ts` | Job events 동기화 후 detail을 읽는 연속 HTTP polling, cleanup, stale response 방지 |
| `useJobLog.ts` | 결과 개요 sidebar가 활성화된 동안 선택 Result Job의 Lab 로그 tail을 5초 간격으로 순차 조회하고, 요청 취소와 stale response 방지 |
| `ChatPanel.tsx` | chat message 입력/전송/feedback과 assistant 응답 대기 UI만 표시 |
| `ChatContextPanel.tsx` | 우측 sidebar에서 simulation status/events/error, rendered `AA_PFM_input.TXT` 읽기 전용 미리보기와 진행 중 작업 중지·결과 action 표시. Parameter 검토·수정과 새 simulation 실행 action은 소유하지 않음 |
| `JobLogContextPanel.tsx` | 결과 탭 우측 sidebar의 마지막에서 선택 Result Job ID, 최근 Lab 로그 100줄, 전체 줄 수와 로그 없음/읽기 실패/요청 오류 상태 표시 |
| `ParameterPanel.tsx` | API ordered parameter를 동적 12-category Map으로 렌더링하되 내부 phase count `NPHAT`는 숨기는 manual parameter editor, active Job 중에도 새 draft용 입력 편집, 서버 canonical phase 표시, 명시적 PyCalphad 재계산, `AA_PFM_input.txt` 선택과 변환 결과 표시 UI |
| `parameterCategories.ts` | field inventory 없이 12개 category metadata와 canonical input family 분류를 제공하고 API 응답마다 category Map을 재구성; 별도 friendly-name Map으로 nullable label UX 보완 |
| `simulationParameterMappers.ts` | canonical parameter DTO와 편집 view model 변환, 선택 template runtime literal의 실제 input value 반영, comma로 입력된 유효 `PH*` 개수에 따른 내부 `NPHAT` 동기화와 제한 없는 UI 확장 |
| `GeneratedInputFileCard.tsx` | rendered `AA_PFM_input.TXT` text disclosure와 browser download UI |
| `PreRunReviewDialog.tsx` | 제출 전 title/description/MPI/TDB 검토 view model |
| `ResultWorkspace.tsx` | result와 viewer split layout |
| `usePfmDraftStore.ts` | chat/recent file/uncertain create의 session draft |
| `usePfmParameterDraftStore.ts` | manual parameter의 local draft |

`PfmWorkbenchLayout`은 global Header 아래의 가용 viewport를 border/radius/shadow 없는 edge-to-edge 화면으로 채운다. Desktop side panel은 pixel 기반 폭 계약을 유지하고 중앙 `mainStage`가 남은 viewport 폭을 사용한다. Chat 화면은 별도의 고정 `max-width`를 두지 않으며, viewport 기반 `clamp()` 내부 gutter 안에서 메시지와 입력 frame이 중앙 영역 전체 폭으로 확장된다.

`WorkflowState`는 server entity가 아니라 UI view model이다. API response를 그대로 store에 장기 복제하지 않고, 현재 화면을 그리는 데 필요한 id/status/progress/error와 사용자가 편집 중인 값만 유지한다. Result 목록처럼 여러 영역이 소비하는 server data는 resource owner의 동일 snapshot을 전달하며, page가 같은 목록을 별도로 다시 조회하지 않는다. Result detail은 page가 `resultId`별 in-flight request와 현재 선택 snapshot을 소유하고 Result Explorer와 visualization 진입 경로에 전달하며, 선택 generation이 바뀐 stale 응답은 폐기한다.

### 결과와 VTK viewer

| 모듈 | 경계 |
| --- | --- |
| `components/simulation/results/**` | result/field/file 탐색과 선택. 전달받은 동일 result detail snapshot 또는 in-flight request를 재사용 |
| `vtkResultDataSource.ts` | viewer가 소비하는 result API facade |
| `useVtkTimestepCache.ts` | timestep 선택 복원, window, fetch/prefetch, failure retention |
| `VtkRequestCache.tsx` | root/piece request byte-LRU provider |
| `VtkResultViewer.tsx` | vtk.js scene lifecycle과 도구 orchestration |
| `vtkAnalysis.ts` | renderer 독립 계산/분석 |
| `VtkViewerToolbar.tsx`, control components | 사용자 입력과 접근 가능한 control UI |

Viewer는 backend visualization session과 별개로 result field content를 직접 렌더할 수 있다. `VisualizationContextPanel`의 server-side Trame control/export와 `VtkResultViewer`의 in-browser vtk.js control을 같은 entity로 혼용하지 않는다.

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
| Simulation detail | `lib/api/simulations.ts` | `parameters`가 object가 아니면 `{}`로 정규화 |
| Simulation/Job status | `workflowMappers.ts` | `WorkflowStage` |
| `AA_PFM_input.txt` conversion | `lib/api/simulations.ts`, `simulationParameterMappers.ts` | 변환 값에 선택 template 또는 live dictionary의 exact `actualInputName`을 결합한 editable draft; template/alloy/TDB/MPI는 별도 선택 |
| `AA_PFM_input.TXT` preview | `lib/api/simulations.ts`, `simulationParameterMappers.ts` | canonical `inputName`과 exact runtime 철자를 포함한 parameter 및 실행 옵션을 renderer request로 변환하고 응답 text를 그대로 표시·다운로드 |
| Job detail/event HTTP snapshot | `workflowMappers.ts` | status/current step/error hint |
| CMS content DTO | public/board page boundary | resource-specific display record |
| `professor`/`emeritus` CMS page | People page boundary | 단일 profile 또는 경력을 제외한 ordered profile list view model |
| `members.position`, `alumni.degree` | People category mapper | 현재 언어의 group/filter/badge label |
| TDB capabilities | `lib/api/phaseCalculator.ts` | calculator database definition |
| VTK content DTO | `results.ts`, `resultDerivedOutputs.ts` | root/piece content와 viewer shape |
| API error | `lib/api/errors.ts`, workflow helper | 사용자 메시지, retry/category, 안전한 details |

변환 후에도 원 계약을 잃으면 안 된다. 특히 canonical `inputName`과 exact `actualInputName`, root/piece file 역할, nullable timestamps, enum 값은 임의로 바꾸지 않는다.

## 상태 소유 규칙

| 상태 | Owner |
| --- | --- |
| PFM resource/server data | PFM API + TanStack Query 또는 단일 feature fetch hook의 공유 snapshot |
| 현재 workbench selection/workflow | `Simulation2Page`와 feature hook |
| rendered input preview와 loading/error | `Simulation2Page` transient workflow/view state |
| pane별 VTK timestep 선택 | `Simulation2Page`; viewer 재마운트 시 초기 선택으로 재주입 |
| chat 입력/recent file/불확실 create | `usePfmDraftStore` (`sessionStorage`) |
| manual parameter draft | `usePfmParameterDraftStore` (`localStorage`) |
| VTK payload/cache entry | viewer hook/provider memory |
| VTK cache preference | `useVtkCachePreferences` (`localStorage`) |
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

단순히 JSX 모양이 비슷하지만 권한, state transition, DTO가 다른 경우에는 feature 전용으로 유지한다. Viewer control과 server visualization control처럼 이름이 비슷해도 lifecycle이 다르면 합치지 않는다.

## 현재 예외와 신규 코드 원칙

| 예외 | 현재 위치 | 신규 작업 원칙 |
| --- | --- | --- |
| component의 외부 SDK 직접 호출 | `ContactPage.tsx` → EmailJS | 기존 동작만 유지, 새 외부 호출은 adapter로 분리 |
| direct legacy backend | `lib/api/legacySimulation.ts` | 신규 사용 금지, PFM proxy 사용 |
| loose CMS JSON | `lib/api/cms.ts` | resource page 경계에서 명시적 view model로 좁힘 |
| loose simulation parameter snapshot | `sharedTypes.ts` | canonical/manual mapper에서 검증하고 UI에서 추측하지 않음 |

## 변경 시 동시 검토 대상

- Page/route 추가: [directory.md](directory.md), API route면 API 문서
- 상태/enum 추가: [state.md](state.md), transition이 있으면 [flow.md](flow.md)
- API DTO 변경: `lib/api/*`, [API 명세](../api/specification.md)
- persisted state 변경: migration/version, [DB/저장소 문서](../database/schema.md)
- 외부 연동 변경: [architecture.md](architecture.md), timeout/retry/error mapping 문서
