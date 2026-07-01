# 컴포넌트 및 모듈 문서 - pfm-FE

## 2026-06-29 CMS Asset Rendering
- `lib/cmsUtils.ts`는 CMS media asset id를 `/api/v1/cms/assets/{assetId}/content` URL로 변환하는 렌더링 helper를 제공한다.
- Gallery list와 home latest news gallery thumbnail은 `thumbnail_asset_id`를 우선 사용하고, 값이 없을 때만 legacy `thumbnail_url`을 fallback으로 사용한다.
- People members page와 member detail modal은 `image_asset_id`를 우선 사용하고, 값이 없을 때만 legacy `image_url`을 fallback으로 사용한다. Professor page content는 `profile_image_asset_id`를 우선 사용하고, 값이 없을 때 `profile_image_url`을 fallback으로 사용한다.
- Notice detail은 `attachments` 배열에 null 또는 URL 없는 항목이 섞여도 렌더링 전에 제거하고, 유효한 legacy attachment URL만 `resolveCmsAssetUrl`로 보정해 표시한다.
- Gallery create/edit form은 대표 이미지를 로컬 파일 업로드로 받고, 업로드 결과 `assetId`를 `thumbnail_asset_id` payload로 저장한다.
- CMS admin/board edit 화면의 본문 이미지, 대표 이미지, 프로필 이미지, 팝업 이미지, 공지 첨부파일은 URL 문자열을 직접 입력받지 않고 `<input type="file">`로 선택한 파일을 `uploadCmsAsset(file)` adapter를 통해 업로드한다. 업로드 결과 URL 변환은 `lib/cmsAssetUpload.ts`와 `lib/cmsUtils.ts` 경계에서 처리한다.
- Research page 대표 미디어는 `representative_media`와 보정된 URL이 모두 있을 때만 이미지/비디오를 렌더링하고, 값이 없으면 placeholder를 표시한다.
- `CmsImage`는 이미 계산된 URL 문자열을 표시하는 presentation wrapper이며, resource별 field 선택이나 backend contract 판단을 직접 소유하지 않는다.
- `ImageCarousel`은 CMS section media 배열에 null/undefined 항목이 섞여도 렌더링 전에 제거하며, URL 보정은 `lib/cmsUtils.ts` helper에 위임한다.

## 2026-06-29 Admin Console Consolidation
- `AdminPage3`는 관리자 콘솔의 단일 page shell이다. URL tab state, 관리자 권한 guard, System/Requests/Users/Simulations 탭 orchestration을 소유한다.
- CMS 게시물 등록은 `AdminPage`를 `cms-posts` 탭에 embedded로 렌더링한다. 이 컴포넌트는 `createCmsRecord` helper 호출과 form state만 담당하며, 통합 shell 안에서는 로그아웃이나 App Router 이동을 직접 수행하지 않는다.
- CMS 콘텐츠 관리는 `AdminPage2`를 `cms-content` 탭에 embedded로 렌더링한다. 이 컴포넌트는 `collectAllCmsRecords`, `listCmsPages`, `deleteCmsRecord` helper와 CMS edit form 전환만 담당하며, 목록 조회 실패 시 loading state를 종료하고 화면 상태만 정리한다.
- `/cmsl2004`와 `/cmsl20042`는 각각 `/cmsl20043?tab=cms-posts`, `/cmsl20043?tab=cms-content`로 리다이렉트한다. 이전 독립 admin login flow는 유지하지 않는다.
- 인증 화면 component는 `LoginPage` 하나만 둔다. 기존 legacy admin login, forgot password page, reset password page component는 제거하고, 비밀번호 재설정은 `LoginPage` 내부 dialog가 담당한다.

## 2026-06-30 Adaptive Mobile UI Parity
- `MobileNavigation`은 desktop `Navigation`과 동일하게 `PFM Simulation` 그룹 아래 `PFM AI Chat`과 `Login` 하위 항목을 제공한다.
- 모바일 메뉴 버튼은 우측 상단에 있으므로 portal drawer도 우측에서 열리고 우측에 고정된다. 배경 overlay는 닫기만 담당하며 navigation intent나 route state를 소유하지 않는다.
- `PfmWorkbenchLayout`은 `xl` 미만 compact layout에서 좌측 세션 트리와 우측 context panel을 본문 위에 세로로 쌓지 않고 각각 좌/우 overlay drawer로 표시한다.
- Compact layout의 좌/우 drawer는 기존 sidebar/contextPanel React node를 재사용하므로 desktop에서 제공하는 session tree, result/visualization tools, run context 기능을 제거하지 않는다.
- 데스크톱의 좌/우 panel width handle과 하단 workbench height handle은 desktop 전용 조절 UI다. Compact layout에서는 중앙 workspace 높이를 viewport 기준으로 잡고 drawer open state만 UI-local로 관리한다.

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
- `VisualizationContextPanel` exposes the 1/2/4 layout controls and displays the pane currently controlled by the shared toolbar/tool panel.
- `ResultWorkspace` lays out one, two, or four independent `VtkResultViewer` panes. In split mode, only the selected pane portals its viewer chrome to the fixed top toolbar host and its tools to the right-side tools portal, and split handles resize the column/row ratios locally.
- `VtkResultViewer` remains responsible for one VTK scene, timestep cache, camera, analysis tools, and export state. In split mode, unselected instances hide their control chrome while preserving their own camera/timestep/tool state, and the selected pane is marked with a 5px blue inset frame.
- `visualizationSplitLayout.ts` is a pure UI helper for split mode options, pane labels, selected pane clamping, and split percent clamping.

## 2026-06-19 Color Map Tool Tab
- `VtkResultViewer` renders Color Map as the first `Analysis / Tools` tab instead of a separate right-panel tool section.
- Color map state and VTK lookup table application remain owned by `VtkResultViewer`; only the presentation grouping changed.

## 2026-06-20 PFM Draft Store
- `components/simulation/sessions/usePfmDraftStore.ts` is the only Zustand store introduced for the user PFM workbench.
- The store owns recoverable UX draft state only: unsent chat input, editable parameter drafts, raw extra parameter input text, and the most recent text-based simulation file bundle.
- `Simulation2Page` keeps backend workflow state as the page source of truth and uses the store only to hydrate or persist drafts around the existing workflow.
- `ResultExplorerPanel` may write the currently viewed text excerpt bundle to the store, but it must not store downloaded binary blobs or direct VTK timestep content.
- Drafts are persisted to `sessionStorage`, not `localStorage`, and are cleared on successful send/save, explicit edit cancel, session delete, TTL expiry, or schema version mismatch.

## 2026-06-28 Components Folder Boundaries
- `components/ui/*` remains the shadcn primitive layer and does not own domain workflow behavior.
- App-wide presentation boundaries are split into `components/layout/*`, `components/providers/*`, `components/public-site/*`, and `components/cms/*`.
- Route-facing page containers are grouped under `components/pages/admin`, `components/pages/auth`, `components/pages/board`, `components/pages/cms`, `components/pages/public`, and `components/pages/simulation`.
- Simulation UI is grouped by ownership: `components/simulation/workbench/*` for shell/layout, `components/simulation/viewer/*` for VTK rendering/cache/helpers, `components/simulation/results/*` for result exploration and job result UI, and `components/simulation/sessions/*` for chat/session/simulation list state.
- Cross-folder imports should prefer the `@/...` alias; relative imports are reserved for same small subfolder helpers and tests.

## 2026-06-28 Component CSS Modules
- Components that own extracted static CSS use `Foo/Foo.tsx`, `Foo/Foo.module.css`, and `Foo/index.ts`.
- Move fixed inline styles such as dimensions, positioning, shadows, static transforms, scrollbar styling, and fixed grid placement into the CSS Module.
- Use `useApplyCssVariables` for mixed static/dynamic cases when JSX `style=` is not part of a public passthrough or framework contract.
- Keep runtime-only JSX style only when it depends on Motion values, Recharts theme injection, VTK/chart point coordinates, viewer-local colors, or pass-through `style` props.
- Do not move Tailwind utility class names into CSS Modules as part of this convention-only refactor.
- Allowed inline-style exceptions: `ColorBends`/`LogoLoop`/`sidebar` public style passthrough, `TiltedCard` MotionValue transforms, `chart` Recharts dynamic `<style>` and payload colors, and `VtkResultViewer` analysis tooltip/legend/marker CSS variables.

프로젝트 단위를 어떻게 분리하고 재사용하는지 기록한다.

## 분리 기준
- 공통 단위: `components/ui/*` shadcn primitives, `hooks/*`, `lib/utils.ts`.
- 기능 전용 단위: `components/simulation/*`는 `/simulation2` PFM 시뮬레이션 앱 전용 UI를 담당한다.
- 워크벤치 단위: `components/simulation/workbench/*`는 `/simulation2`의 좌측 세션 트리, 중앙 3탭, 우측 컨텍스트 패널 배치만 담당한다.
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
- `JobResultListCard`는 Result Explorer 탭의 Task 목록을 표 형식으로 표시한다. 각 행은 실행 작업을 기준으로 만들고, 같은 `jobId`를 가진 result가 있으면 별도 Result 상태 컬럼에 연결한다. Job 상태와 Result 상태는 서로 다른 badge로 표시하며 한쪽 상태를 다른 쪽 상태로 대체하지 않는다.
- `ResultExplorerPanel`은 선택된 result의 상세, 기본 파일 다운로드, 로그/BASIC excerpt, result detail에 포함된 시각화 field 후보 선택을 담당한다. field catalog 조회와 field file 조회/다운로드 UI는 제공하지 않는다. endpoint/path/query/download 처리는 `lib/api/results.ts` helper에 위임하고, visualization 생성은 직접 수행하지 않고 callback으로 상위 페이지에 전달한다.
- `ResultWorkspace`는 result explorer와 VTK viewer 배치만 담당한다. viewer URL, iframe, backend visualization session id를 받지 않는다.
- `ResultWorkspace`는 `mode='explorer' | 'viewer' | 'all'`로 Result Explorer와 direct VTK viewer를 중앙 워크벤치 탭에 분리 렌더링할 수 있다. API helper 호출이나 visualization session 생성 책임을 갖지 않는다. `/simulation2` 워크벤치에서는 `VtkResultViewer`의 컬러맵/range/analysis/export 도구를 우측 context panel host로 portal 렌더링한다.
- `PfmWorkbenchLayout`은 toolbar, left sidebar, center workspace, right context panel의 구조, panel collapse 상태, 데스크톱 좌/우 패널 폭 조절 handle, 전체 워크벤치 높이 조절 handle만 담당한다. 워크벤치 본문은 VTK.js viewer 표시 공간을 확보하기 위해 조절 가능한 고정 높이 안에 배치하고, 좌측/중앙/우측 패널은 같은 높이 안에서 서로 독립된 내부 스크롤 경계를 가진다. `xl` 미만 compact layout에서는 좌측 세션 트리와 우측 context panel을 각각 좌/우 overlay drawer로 열어 desktop 기능을 유지한다. 좌/우 폭 조절 handle과 하단 전체 높이 handle은 VTK canvas보다 높은 stacking layer에 두며 compact layout에서는 숨긴다.
- `SimulationTreeSidebar`는 `useChatSessions`, `useSimulationList`, `useSimulationJobResults`를 사용해 chat session -> linked simulation -> selected simulation jobs 트리를 구성한다. 전체 simulation별 job을 반복 조회하지 않고 현재 선택된 simulation의 job만 채운다. 사용자가 다른 simulation job 패널을 펼치면 해당 simulation 선택 흐름을 트리거해 실제 job 목록을 로드한다. 세션은 좌측 패널 상단에서 backend page/size 응답으로 이동하고, rename/delete는 `useChatSessions`의 `updateChatSession`/`deleteChatSession` helper 경계를 통해 수행한다. 현재 simulation의 job 목록은 로드된 cache-only 응답 안에서 client page를 나눈다.
- `WorkbenchTabs`는 `chat`, `visualization`, `resultExplorer` 세 중앙 탭의 전환과 고정 높이 탭 content frame만 담당한다. 탭 바깥의 중앙 스크롤을 만들지 않고, 각 탭 view가 필요한 내부 스크롤 경계를 소유한다.
- `ChatWorkbenchView`, `VisualizationWorkbenchView`, `ResultExplorerWorkbenchView`는 각 중앙 탭의 frame과 empty state만 담당하고 기존 chat/result/viewer 컴포넌트를 재사용한다. 채팅 탭은 별도 simulation/job/input summary 카드를 두지 않고 `ChatPanel`의 compact header가 현재 chat session title, rename, delete intent를 노출한다. 하단 입력 영역은 고정하고 message timeline 영역만 남은 높이에서 스크롤한다. Result Explorer 탭은 자체 result content 스크롤을 가진다.
- `ContextPanel`과 탭별 context panel은 현재 탭에 맞는 요약과 액션을 노출한다. 시각화 context panel은 field/open/close 액션과 `VtkResultViewer` 도구 portal host만 제공하며, API endpoint 문자열, backend DTO parsing, VTK 분석 계산을 직접 구현하지 않는다.
- `VtkResultViewer`는 API 서버가 반환한 timestep content를 VTK.js 장면으로 렌더링하고, 현재/cached VTK view model 기반 후처리 분석 UI를 표시하는 client component다. field selector, render mode(points/surface/wireframe) selector, viewer background color picker, visible label이 있는 상단 viewer toolbar, 현재 카메라 기준 X/Y/Z 방향을 보여주는 좌측 상단 축 overlay, debounced timeline, 0부터 마지막 timestep 사이의 정수 직접 입력 이동, 현재 timestep 물리 시간 표시, ±1/±5 step control, color map 선택/사용자 팔레트 조작, 사용자 팔레트 stop 의미 이름/위치/적용 scalar 값 표시, scalar 범례, scalar range mode, x,z 평면 기준 Top View/Fit/Reset/Lock 2D, coordinate-based point probe, coordinate-based line profile selection display, profile line overlay color/style, histogram, ROI stats, cached phase fraction/mass check, hover 가능한 분석 그래프와 x/y 값 표 표시, PNG/CSV export, 도구별 도움말 dialog를 담당한다. VTK canvas는 중앙 viewer container의 남은 높이를 채우며, 별도 viewer 내부 높이 handle을 두지 않는다. PNG export는 camera를 reset하지 않고 현재 VTK render window state를 캡처한다.
- `useVtkTimestepCache`는 viewer가 열린 동안 timestep metadata polling과 ±5 sliding window 중심 content cache를 담당한다. current timestep content를 먼저 요청하고, `VtkResultViewer`가 해당 content를 렌더링한 뒤 같은 window의 주변 buffer timestep content를 요청한다. 사용자가 새 timestep을 선택하면 새 buffer prefetch는 중단하고, 이전 current in-flight request는 buffer 우선순위로 낮춘다. 선택 timestep이 이미 buffer request로 진행 중이면 이를 current request로 승격해 재사용한다. current request를 시작할 in-flight 여유가 없을 때만 필요한 수의 buffer request를 abort하며, 이미 도착한 buffer content는 cache window 또는 retained cache budget 안에서 보관한다. endpoint/path/query/abort signal 처리는 `lib/api/results.ts` helper에 위임한다.
- `useVtkTimestepCache`가 노출하는 cached ready content는 분석 계산을 위한 읽기 전용 입력이며, 분석 패널은 이 데이터를 사용해도 추가 endpoint 호출을 만들지 않는다.
- `vtkRectilinearPointCloud.ts`는 PVTR/VTR XML 문자열을 DOMParser로 해석해 VTK.js `PolyData` points, 가능한 경우 surface quad cells, 분석용 좌표/grid/scalar view model, backend `physical_time` 우선 물리 시간 메타데이터로 변환한다. backend `physical_time`이 없으면 VTK FieldData/TimeValue 기반 물리 시간을 fallback으로 사용한다. backend DTO와 UI 상태를 섞지 않는다.
- `vtkAnalysis.ts`는 scalar range 병합, point probe, histogram, ROI statistics, line profile, cached phase fraction, cached mass check, CSV 직렬화를 순수 함수로 제공한다. VTK.js 런타임이나 backend API helper를 import하지 않는다.
- `vtkColorMaps.ts`는 VTK color transfer function에 주입할 color stop template, 사용자 팔레트 stop 검증, 사용자 의미 label 보존, scalar range 기반 legend row 계산만 담당한다. API DTO나 backend visualization session 상태와 결합하지 않는다.
- `vtkCameraAxes.ts`는 VTK camera position/focal point/view-up을 화면 기준 X/Y/Z 축 overlay vector로 변환하는 순수 helper다. VTK.js 런타임이나 backend API helper를 import하지 않는다.
- Legacy Trame/Lab Server direct viewer components are removed. `/simulation2` visualization uses `VtkResultViewer` with API server result content only.
- `PFMSimulationPage`는 legacy workbench로 남아 있지만 PFM backend 호출은 `lib/api/chatSessions.ts`, `jobs.ts`, `results.ts` helper 뒤에 둔다. 자체 `fetch`/`apiRequest` 구현을 두지 않는다.

## 회귀 테스트 경계
- API helper contract는 `lib/api/*.test.ts`에서 path/query/body/binary/WebSocket URL 단위로 검증한다.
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
