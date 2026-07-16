# PFM Frontend 전역 UI/UX Findings

## 읽는 법

- **ACTUAL**: 실제 브라우저에서 진입·조작·측정한 결과
- **SOURCE-ONLY**: 소스로 확인했지만 권한·데이터·부작용 제한으로 실제 재현하지 않은 상태
- **BLOCKED**: 현재 계정 권한이나 browser capability로 진입할 수 없었던 상태
- 예상 수정 범위: S(국소), M(복수 component/state), L(여러 계층/API), XL(아키텍처 변경)

---

## P0 Critical

### P0-01. 화면에서 저장한 input file과 실제 실행 input이 달라질 수 있다

**Category:** Simulation safety, data integrity, reproducibility  
**Route / Component:** `/simulation2` / `GeneratedInputFileCard`, Run actions  
**Source:** `components/pages/simulation/Simulation2Page.tsx:1391-1406, 1671-1688, 2062-2076`; `components/pages/simulation/simulation2/GeneratedInputFileCard.tsx`  
**Viewport / State:** All / generated input edited and saved, then Run  
**Evidence:** **SOURCE-ONLY**, confidence High; scope L; structural Yes; quick win No

**Observed:** input file Save는 `workflow.inputFileContent`와 local recent-file cache만 갱신한다. Run은 file content, artifact id, version, hash 없이 `submitSimulationJob(simulationId)`만 호출한다. 현재 계정에 generated-input card가 나타나는 샘플이 없어 실제 제출은 하지 않았다.

**Expected:** 사용자가 확인·저장한 authoritative input artifact와 job이 검증 가능한 version/hash로 결합되어야 한다.

**User impact:** 화면에서 수정한 것과 다른 이전 서버 input으로 계산될 가능성이 있다. 잘못된 시뮬레이션, 계산 비용 손실, 결과 재현 불가로 연결된다.

**Likely cause:** generated input editor가 server persistence가 아닌 presentation/local cache layer에만 연결됐고, job API는 simulation id를 authoritative input으로 가정한다.

**Recommendation:** Save가 server-side immutable/revisioned input artifact를 생성·갱신하고 `artifactId/version/hash`를 반환하게 한다. Run payload과 job record가 해당 version을 명시적으로 참조해야 한다. 대안으로 server persistence를 즉시 제공할 수 없다면 editor를 read-only preview로 전환하고 “Save” 표현을 제거한다.

**Implementation caution:** 기존 simulation의 input migration, concurrent edit, stale version, backend-side validation을 포함해야 한다. Local hash만 비교하고 server artifact를 갱신하지 않는 방식은 해결이 아니다.

**Acceptance criteria**

1. Save 후 새로고침해도 수정 내용이 server에서 복원된다.
2. Run request에 사용자가 확인한 `artifactId/version/hash`가 포함된다.
3. Save 후 server version이 다른 클라이언트에서 변경되면 Run을 차단하고 재검토를 요구한다.
4. Job detail에 사용한 input version/hash가 표시된다.
5. `수정 → 저장 → 실행 → job input 다운로드`의 byte-equivalence E2E test가 통과한다.

---

## P1 High

### P1-01. Run이 입력 버전·수정 내역·예상 시간/비용 확인 없이 즉시 제출된다

**Category:** Error prevention, commitment boundary  
**Route / Component:** `/simulation2` / header, Parameters, context Run actions  
**Evidence:** **ACTUAL + SOURCE-ONLY**, confidence High; mobile 390×844 ready-to-run state에서 Run 진입점 3개 확인. Source의 `startSimulation` 이후 confirm 없이 `submitJob` 호출. 부작용 방지를 위해 실제 Run은 하지 않음. Scope M/L; structural Yes.

**Impact:** AI 초안이나 잘못된 파라미터를 실수로 제출하고 계산 자원을 소비할 수 있다. 3개의 동등한 Run은 실행 경계를 더 약화한다.

**Recommendation:** 모든 Run을 동일한 pre-run review dialog로 수렴한다. 파라미터 validation, input artifact version, AI↔user diff, 예상 시간·비용(알 수 없음도 명시), 실행 후 영향을 보여준다.

**Acceptance criteria**

1. 모든 Run 진입점은 network submit 전 동일한 review dialog를 연다.
2. Cancel 시 job request가 0건이고 opener로 focus가 복귀한다.
3. Confirm 시 중복 클릭/엔터에도 job이 1개만 생성된다.
4. Review 중 input version이 변경되면 confirm을 차단하고 새 snapshot을 보여준다.

### P1-02. Mobile drawer가 열리면 우측에 15px white scrollbar gutter가 남는다

**Category:** Responsive overlay, scroll locking  
**Route / Component:** `/simulation2` / workspace and context drawers  
**Viewport / State:** 390×844, 320×568 / drawer open  
**Evidence:** **ACTUAL**, confidence High; screenshot `screenshots/simulation2__workspace-drawer__mobile-small-320x568__open__001.png`. 390 viewport에서 `innerWidth=390`, root `clientWidth=375`; 320에서 320/305. Backdrop/panel은 client width까지만 덮고 root scrollbar gutter에 white line이 남는다. Outside-click, Escape, focus restore, backdrop click area는 통과. Scope S/M; quick win Yes.

**Expected:** drawer backdrop가 visual viewport 전체를 빈틈없이 덮고 root와 body 모두 배경 scroll이 잠겨져야 한다.

**Likely cause:** `body` 중심 scroll lock만 적용되고 `documentElement` scrollbar/overflow가 남는다. Overlay width도 layout viewport/client width를 따라간다.

**Recommendation:** 기존 drawer focus/inert 로직은 유지하고 open 동안 `html`+`body`에 동일한 root scroll-lock lifecycle을 적용한다. 필요한 경우 기존 scrollbar width를 padding compensation해 open/close layout shift를 방지한다.

**Implementation caution:** iOS visual viewport, safe-area, nested drawer internal scroll을 깨뜨리지 않고, drawer unmount·route change·exception 시 root style을 항상 복구해야 한다.

**Acceptance criteria**

1. 320×568과 390×844에서 open 시 backdrop가 viewport 우측 끝까지 연속적으로 보이고 white gutter가 0px이다.
2. Root/body scroll position은 drawer open 중 변하지 않고 close 후 정확히 복원된다.
3. Open/close 시 본문의 수평 layout shift가 발생하지 않는다.
4. 기존 outside-click, Escape, focus trap/restore, drawer 내부 scroll test가 계속 통과한다.

### P1-03. 844×390 landscape Home hero에서 heading이 fixed header에 가리고 CTA가 initial fold 아래로 내려간다

**Category:** Adaptive hero layout, orientation  
**Route / Component:** `/` / Home hero, global fixed header  
**Viewport / State:** 844×390 landscape / initial entry  
**Evidence:** **ACTUAL**, confidence High; screenshot `screenshots/home__hero__mobile-landscape-844x390__responsive-layout__001.png`. Scope M; quick win partly.

**Impact:** 첫 화면에서 페이지 주제와 핵심 행동을 파악하지 못하고, hero가 고장난 것처럼 보인다. 단순 축소가 아닌 landscape 정보 우선순위 재구성이 필요하다.

**Likely cause:** viewport-height 기준 hero와 fixed header offset, portrait 기준 typography/vertical spacing이 landscape에서 조정되지 않는다.

**Recommendation:** short-height media condition에서 hero content를 header 아래로 명시적으로 offset하고, title/description gap과 vertical padding을 줄이며 action을 compact inline/priority pattern으로 재배치한다. Background media는 content 가독성을 기준으로 crop한다.

**Acceptance criteria**

1. 844×390 초기 진입에서 h1 전체가 fixed header 아래에 보인다.
2. Primary CTA가 initial visual viewport 안에 있고 최소 44×44 touch target을 유지한다.
3. 390×844↔844×390 orientation 변경 후 content 중복/클리핑이 없고 포커스와 scroll이 안정적이다.
4. 320×568, 390×844, 844×390, 1280×800의 visual regression test를 추가한다.

### P1-04. Mobile CMS Asset Picker에서 Select/Import action에 도달할 수 없다

**Category:** Adaptive dialog, task blocker  
**Routes:** board/CMS editor  
**Source:** `components/pages/cms/CmsAssetPickerDialog.tsx`, `CmsAssetBrowser.tsx`  
**Evidence:** **ACTUAL**, confidence High; `screenshots/news-edit__cms-asset-picker__mobile-390x844__open__001.png`. Dialog는 약 2205px content에 `overflow:hidden`이고 내부 scroll container가 없다. Select/Import는 viewport 밖, window scroll은 배경만 이동. Scope M.

**Impact:** mobile에서 asset 선택·가져오기 작업을 완료할 수 없다.

**Acceptance criteria**

1. 320×568, 390×844, 844×390에서 dialog header/action bar가 viewport 안에 있고 content만 내부 scroll된다.
2. Tab/Shift+Tab과 touch로 첫 asset에서 Select/Import/Cancel까지 접근할 수 있다.
3. Dialog open 중 배경은 scroll되지 않고 close 후 opener focus가 복귀한다.
4. 가상 키보드가 열려도 primary action을 사용할 수 있다.

### P1-05. 비인증 board edit deep link가 전체 editor를 먼저 노출한다

**Category:** Authorization UX, information exposure  
**Routes:** `/board/news/12/edit`, `/board/gallery/11/edit`  
**Source:** route pages and `EditNoticePage.tsx`, `EditGalleryPage.tsx`  
**Evidence:** **ACTUAL**, confidence High. Logout 상태에서 EN/KO tabs, title fields, rich editor, asset picker가 렌더되고 asset API에서만 authorization alert가 발생. Scope M; structural Yes.

**Impact:** 편집 가능한 것처럼 보였다가 뒤늦게 실패하며, CMS 구조와 content가 불필요하게 노출된다.

**Acceptance criteria**

1. Auth/role 확인 전 editor data와 editor UI를 렌더하지 않는다.
2. Unauthenticated는 login으로, insufficient role은 명시적 403 state로 이동한다.
3. Login 성공 후 권한이 있으면 원래 deep link로 복귀한다.
4. 권한 없는 상태에서 CMS read/write request가 발생하지 않는다.

### P1-06. Public card/filter가 click만 가능하고 keyboard control로 노출되지 않는다

**Category:** Accessibility, semantics, focus  
**Routes / Components:** Home capability/research/news cards; Members cards/filters; Alumni filters; News/Gallery rows  
**Source:** `HomePage.tsx`, `MembersPage.tsx`, `AlumniPage.tsx`, board list components  
**Evidence:** **ACTUAL + SOURCE-ONLY**, confidence High; DIV + `cursor-pointer/onClick`, role/tabindex 없음. Alumni filter 클릭 후 focus=BODY. Member modal Escape 후 opener가 비포커스라 BODY로 복귀. Screenshots `members__member-detail__desktop-large-1440x900__open__001.png`, `alumni__degree-filter__desktop-large-1440x900__phd-selected__001.png`. Scope L; structural Yes.

**Acceptance criteria**

1. Navigation card는 `<a>`, 상태 변경은 `<button>`으로 구현한다.
2. Filter는 `aria-pressed` 또는 tab/listbox pattern으로 현재 상태를 전달한다.
3. Tab/Enter/Space로 pointer와 동일한 결과를 얻는다.
4. Modal close 후 정확한 opener로 focus가 복귀한다.
5. Coarse pointer에서 target이 최소 44×44 CSS px이다.

### P1-07. Canvas/WebGL 핵심 정보와 조작에 동등한 keyboard/비시각 경로가 없다

**Category:** Visualization accessibility  
**Routes:** `/introduction`, `/simulation2` visualization  
**Source:** `Section3_ResearchAreas.tsx`, `VtkViewer.tsx`, `VtkResultViewer.tsx`  
**Evidence:** Introduction은 **ACTUAL**: canvas 2개 role/name/tabindex 없음, pointer 중심 선택. `screenshots/introduction__research-areas-canvas__desktop-large-1440x900__pointer-selected__001.png`. VTK result interaction은 completed data 부재로 **SOURCE-ONLY/BLOCKED**. Confidence High/Medium; scope L/XL.

**Acceptance criteria**

1. Canvas와 동일한 핵심 정보를 semantic list/table로 제공한다.
2. Field/timestep/probe/profile/zoom/pan/reset에 keyboard 경로와 accessible name을 제공한다.
3. 선택 field, timestep, probe 값을 text/live status로 전달한다.
4. WebGL 미지원/렌더 실패에서 데이터 표·다운로드 대체 경로가 있다.

### P1-08. 전역 motion stack이 `prefers-reduced-motion`을 일관되게 존중하지 않는다

**Category:** Accessibility, motion  
**Routes:** Global, especially Home/Introduction  
**Source:** `components/layout/SmoothScroll.tsx`, scroll/video/WebGL RAF components  
**Evidence:** **SOURCE-ONLY**, confidence High. Lenis, scroll animation, autoplay media, perpetual RAF에 통합 policy가 없고 일부 simulation spinner만 `motion-reduce` 처리. Scope L; structural Yes.

**Acceptance criteria**

1. Reduced-motion에서 smooth scroll, parallax, nonessential autoplay, perpetual RAF가 정지/정적 대체된다.
2. 필수 state feedback은 즉시 변경 또는 저강도 fade로 유지된다.
3. OS setting 변경을 reload 없이 반영한다.
4. Media query on/off automated test가 있다.

### P1-09. Publications filter가 current page를 정규화하지 않아 count는 1이지만 목록은 0이 된다

**Category:** State synchronization, search  
**Route:** `/publications`  
**Source:** `components/pages/public/PublicationsPage.tsx:104-124`  
**Evidence:** **ACTUAL**, confidence High. Page 2에서 `Metal–Organic Framework` 검색 시 count 1, 목록 없음; page 1에서는 결과 표시. Screenshot `screenshots/publications__search-from-page-2__desktop-large-1440x900__filtered__001.png`. Scope S; quick win Yes.

**Acceptance criteria**

1. Search/year 변경 시 유효한 첫 page로 atomic하게 이동한다.
2. `currentPage > totalPages`가 발생하지 않는다.
3. 0건일 때 query와 reset action을 포함한 explicit empty state가 보인다.
4. Page 2 이상에서 search/year 조합 test가 통과한다.

### P1-10. 320px에서 Publications Previous/Next가 잘리고 overflow가 숨겨져 접근할 수 없다

**Category:** Responsive overflow  
**Route:** `/publications`  
**Viewport:** 320×568  
**Evidence:** **ACTUAL**, confidence High. Content client width 약 305px, Previous x≈-40, Next right≈345; root overflow hidden으로 scroll로도 접근 불가. Scope S; quick win Yes.

**Acceptance criteria**

1. 320 CSS px과 200% zoom equivalent reflow에서 모든 pagination control이 viewport 안에 있다.
2. Localized long label은 wrap 또는 compact icon+accessible-name variant로 전환된다.
3. 첫/마지막 page disabled 상태가 semantic하게 전달된다.

### P1-11. Parameter editor가 변경, 제약, 단위를 신뢰성 있게 전달하지 못한다

**Category:** Form integrity, scientific UX  
**Route:** `/simulation2` Parameters  
**Source:** `ParameterPanel.tsx`, `Simulation2Page.tsx`  
**Evidence:** **ACTUAL + SOURCE-ONLY**, confidence High. Numeric fields가 `type=text`, min/max/step 없음; 단위 부재; null이 `"null"`로 표시. Cooling rate 10→11에서도 “Applied parameters”, 11→10 복원 후도 Save enabled. Screenshot `screenshots/simulation2__parameters__desktop-large-1440x900__dirty-cooling-rate__001.png`. Scope L; structural Yes.

**Acceptance criteria**

1. Numeric parameter마다 unit, valid range, step, required/optional을 보여준다.
2. Locale-safe parse와 inline validation으로 invalid value의 Save/Run을 차단한다.
3. Server applied snapshot과 draft를 deep-compare해 pristine/dirty가 정확하다.
4. Changed field, AI original, current value, reset action을 제공한다.
5. Null은 blank/Not provided 등 명시적 의미로 표시한다.

### P1-12. Job progress·cancel·connection state의 사용자 feedback과 안전 장치가 불완전하다

**Category:** Long-running task feedback, destructive action  
**Route:** `/simulation2` Results/Jobs  
**Source:** `useJobMonitorSession.ts`, `JobResultListCard.tsx`, `SimulationTreeSidebar.tsx`  
**Evidence:** **SOURCE-ONLY + ACTUAL empty/failed states**, confidence High. Internal progress는 있으나 user-facing semantic progressbar가 없고 cancel button은 confirm 없이 handler 호출. WebSocket→poll fallback은 있으나 stale/reconnecting을 명확히 표시하지 않음. Scope M/L.

**Acceptance criteria**

1. Determinate progress는 `role=progressbar`, 현재 단계, 최종 갱신 시간을 제공한다.
2. Unknown progress는 indeterminate와 현재 단계로 구분한다.
3. Running job 중단은 job 식별자와 partial-result 영향을 알리는 confirm을 거친다.
4. Offline/reconnecting/stale/retry가 다른 state로 표시된다.
5. Cancel pending 중 모든 entrypoint가 중복 request를 차단한다.

### P1-13. Chat send 실패 후 optimistic 사용자 message가 전송된 것처럼 남는다

**Category:** Error recovery, chat  
**Route:** `/simulation2` Chat  
**Source:** `Simulation2Page.tsx:1441-1571`  
**Evidence:** **SOURCE-ONLY**, confidence High. 사용자 message를 먼저 append하고 API 실패 시 assistant error만 추가; 원 message에 pending/failed/retry 상태 없음. Scope M.

**Acceptance criteria**

1. 모든 outgoing message가 sending/sent/failed 상태를 갖는다.
2. Failed message에 retry/edit/remove가 있다.
3. Retry는 stable client id/idempotency key로 server duplicate를 방지한다.
4. Reload 후 server에 없는 optimistic message를 sent로 복원하지 않는다.

### P1-14. Feedback sheet의 미저장 row edit가 sheet/filter/refresh 전환 시 경고 없이 소실된다

**Category:** Data loss prevention  
**Route:** `/simulation2/feedback-sheet`  
**Source:** `FeedbackSheetPage.tsx:240-300`  
**Evidence:** **SOURCE-ONLY**, regular role에서 내부 UI는 **BLOCKED**; confidence High. `loadSelectedSheet`가 rows를 교체하고 effect가 drafts와 `dirtyRowIds`를 초기화. Scope M; structural Yes.

**Acceptance criteria**

1. Dirty 상태에서 sheet/filter/refresh/navigation 시 Save/Discard/Cancel guard가 열린다.
2. Cancel은 draft, active cell, focus를 유지한다.
3. Save failure에서 draft가 유지되고 오류가 row와 연결된다.
4. Sheet 전환, filter, refresh, auth expiry E2E test가 있다.

### P1-15. Contact/Auth 폼이 placeholder와 native validation에 의존하고 오류를 announce하지 않는다

**Category:** Form accessibility  
**Routes:** `/contact`, `/pfm_chat/login` signup/reset  
**Source:** ContactPage, LoginPage  
**Evidence:** **ACTUAL**, confidence High. Contact 4 fields에 연결 label/id/aria/autocomplete 없음; map iframe title 없음; native invalid focus만 발생하고 `aria-invalid`/live error 없음. Signup/reset도 name/autocomplete/live error가 불완전. Screenshot `screenshots/contact__form__mobile-390x844__native-validation__001.png`. Scope M.

**Acceptance criteria**

1. 모든 field에 persistent visible label, id/name, autocomplete, 적절한 inputMode가 있다.
2. Error가 `aria-describedby`, `aria-invalid`, summary/live region과 연결된다.
3. Submit 시 첫 error로 focus가 이동하고 기존 입력은 보존된다.
4. Map iframe에 목적을 설명하는 title이 있다.

### P1-16. Route-level loading/error boundary 부재로 failure가 무한 loading·빈 화면·silent empty로 보일 수 있다

**Category:** Resilience, system status  
**Routes:** Global CMS public/board  
**Evidence:** **SOURCE-ONLY + ACTUAL empty ambiguity**, confidence High. App-level `loading.tsx`/`error.tsx` 부재; page별 direct fetch. News unmatched search는 explicit empty message 없이 공백. Scope L; structural Yes.

**Acceptance criteria**

1. Route/feature별 loading, empty, permission, recoverable error, stale state가 구분된다.
2. Recoverable error에 retry와 safe navigation이 있다.
3. Stale content에 갱신 시간과 revalidating 상태를 표시한다.
4. Reject, timeout, empty, 401/403/404/500 fixture test가 통과한다.

---

## P2 Medium

### P2-01. Session tree expander가 expansion과 navigation을 동시에 수행한다

**Category:** Interaction predictability  
**Route / Component:** `/simulation2` / mobile workspace tree  
**Evidence:** **ACTUAL**, confidence High; scope S/M; quick win Yes. 다른 session의 `물의 녹는 점은 어떻게 돼: Expand` chevron만 클릭했는데 `aria-current`, URL session id, workspace header가 해당 simulation으로 변경됐다. Screenshot `screenshots/simulation2__session-tree__mobile-390x844__expanded-other-session__001.png`.

**Impact:** 하위 항목만 확인하려던 사용자가 현재 작업 context를 의도치 않게 바꾼다.

**Acceptance criteria**

1. Chevron은 expand/collapse만, row/name은 select/navigation만 수행한다.
2. 두 control의 accessible name, expanded/current 상태, focus target이 독립적이다.
3. Arrow/Enter/Space keyboard behavior가 tree/treeitem pattern과 일치한다.

### P2-02. Mobile에서 session을 선택해도 workspace drawer가 열린 채 남는다

**Category:** Adaptive navigation  
**Route:** `/simulation2`  
**Evidence:** **ACTUAL**, confidence High; scope S. Leaf simulation 선택 후 배경 workbench는 갱신되었지만 drawer는 유지됐다.

**Impact:** 선택 적용 여부를 즉시 확인하기 어렵고 outside tap이 한 번 더 필요하다.

**Acceptance criteria:** leaf selection은 drawer를 닫고 workbench h1/tab으로 focus를 이동한다. Expand, rename, delete confirmation은 drawer를 유지한다.

### P2-03. Simulation list를 첫 100개만 가져오고 다른 data source의 loading을 하나로 결합한다

**Category:** Scalability, state model  
**Source:** `simulationListConstants.ts`, `useSimulationList.ts`, `SimulationTreeSidebar.tsx`  
**Evidence:** **SOURCE-ONLY**, confidence High; scope M; structural Yes. `SIMULATION_LIST_FETCH_SIZE=100`; sidebar `isLoading = sessionsLoading || simulationsLoading`.

**Impact:** 100개 초과 simulation이 누락될 수 있고, 하나의 data source refresh만으로 전체 tree가 잠긴 것처럼 보인다.

**Acceptance criteria:** cursor/page 기반 전체 탐색, total/current range, source별 skeleton/error/retry, stale/revalidating 표시가 있다.

### P2-04. Feedback sheet가 860–980px 고정 최소 폭 table을 mobile에 그대로 사용한다

**Category:** Adaptive data UI, accessibility  
**Route:** `/simulation2/feedback-sheet`  
**Source:** `FeedbackSheetPage.tsx:683-1113`  
**Evidence:** 내부 UI는 regular role에서 **BLOCKED**, 배치는 **SOURCE-ONLY**, confidence Medium. `min-w-[980px]`, `min-w-[860px]`과 unnamed input/select가 반복. Scope L.

**Impact:** 권한이 있는 mobile/tablet 사용자가 row/column 관계를 잃고 과도한 양방향 scroll을 하게 될 위험이 크다.

**Acceptance criteria**

1. Mobile/tablet에서 row-card 또는 frozen-key-column pattern으로 재구성한다.
2. 의도된 horizontal scroll이라면 방향·범위 affordance와 sticky row identity를 제공한다.
3. 모든 cell editor가 row+column을 포함한 accessible name을 갖는다.
4. Dirty/save/error 상태를 row별로 표시한다.

### P2-05. Rich editor toolbar와 contenteditable의 accessible name/state가 부족하다

**Category:** Editor accessibility  
**Routes:** board/CMS edit  
**Evidence:** **ACTUAL**, confidence High; scope M. News editor에서 약 13개 icon-only toolbar control이 aria-label/title/pressed state 없이 노출되고 contenteditable에 role/name이 없다. Screenshot `screenshots/news-edit__language-tab__desktop-large-1440x900__korean__001.png`.

**Acceptance criteria:** toolbar roving tabindex, 각 action의 name/shortcut/pressed state, editor role/name, format state announcement, undo/redo keyboard test가 있다.

### P2-06. Heading과 landmark가 route 구조를 안정적으로 표현하지 않는다

**Category:** Information architecture, accessibility  
**Routes:** Global, especially `/introduction`  
**Evidence:** **ACTUAL + SOURCE-ONLY**, confidence High; scope M. Introduction에 `<main>` 2개, `<h1>` 0개. 일부 card title은 heading이 아닌 일반 text.

**Acceptance criteria:** route당 main 1개, 고유 h1 1개, 논리적 heading 순서, dialog/drawer label-heading 연결을 lint/component test로 검증한다.

### P2-07. Public/CMS/Simulation 사이의 언어와 전문 용어 규칙이 일관되지 않다

**Category:** Content design, localization  
**Evidence:** **ACTUAL + SOURCE-ONLY**, confidence High; scope M; structural Yes. 한국어 context에 Workspace, Sheet, Run, Applied parameters 등이 혼용되고 CMS EN/KO와 runtime language fallback 정책이 화면마다 다르다.

**Acceptance criteria:** action/status/domain glossary를 만들고 동일 locale에서 같은 개념에 같은 용어를 쓰며 fallback language를 명시한다.

### P2-08. Carousel이 현재 slide·총 slide·자동 재생 상태를 충분히 전달하지 않는다

**Category:** Carousel interaction  
**Routes:** Home, research pages  
**Source:** `ImageCarousel.tsx`, `ResearchHighlightsSlider.tsx`  
**Evidence:** **ACTUAL + SOURCE-ONLY**, confidence High; scope M. Pointer next로 media/title은 변경되지만 `n of N` announcement, autoplay pause/reduced-motion policy가 불완전. Screenshot `screenshots/research-pfm__image-carousel__desktop-large-1440x900__next__001.png`.

**Acceptance criteria:** previous/next accessible name, `n of N` state, focus 유지, autoplay pause/stop, reduced-motion 정지, swipe/keyboard 동등성을 제공한다.

### P2-09. Semantic token 대신 feature별 fallback CSS variable과 hard-coded value가 혼재한다

**Category:** Design system  
**Routes:** Global, especially Simulation/CMS/Feedback  
**Evidence:** **SOURCE-ONLY**, confidence High; scope L/XL; structural Yes. Tailwind arbitrary values, `var(--pfm-*, fallback)`, hard-coded slate color, 서로 다른 radius/shadow/height/z-index가 공존.

**Impact:** breakpoint, touch target, state color를 수정할 때 화면마다 다른 결과가 나오고 회귀 위험이 높다.

**Acceptance criteria:** semantic color/space/type/radius/motion/z-index source를 단일화하고 Button/Input/Dialog/Table/Drawer의 canonical adaptive variant를 문서화한다. 신규 arbitrary interactive value를 review/lint로 제한한다.

### P2-10. Viewer의 upload·parse·large-file·render 실패 복구 UX를 실제 브라우저에서 완전히 검증할 수 없었다

**Category:** File workflow, resilience  
**Route:** `/viewer`  
**Evidence:** Empty entry는 **ACTUAL**. Codex in-app Browser가 file chooser를 지원하지 않아 upload 이후는 **BLOCKED/SOURCE-ONLY**; confidence Medium; scope M/L.

**Impact:** malformed/large VTI, parse/render 실패 시 원인·진행·복구 방법이 불분명할 위험이 있다.

**Acceptance criteria**

1. Supported type/size를 upload 전에 알린다.
2. Upload/parse/render 단계별 progress와 cancel을 제공한다.
3. Error에 file/line/field 위치와 retry/replace action을 제공한다.
4. 소형 valid, malformed, unsupported, large-file fixture로 E2E/component test를 추가한다.

---

## P3 Low

### P3-01. Generated input file의 보조 action 구성과 기존 PPT 요구가 충돌한다

**Category:** Action hierarchy, requirement conflict  
**Component:** `GeneratedInputFileCard`  
**Evidence:** **SOURCE-ONLY**, confidence High; decision-dependent. 현재 Copy/Download/Edit/Save 계열이 있지만 `UI feedback.pptx`는 Copy 제거와 Input download 위치 변경을 요구한다.

**Impact:** primary task에 비해 보조 action이 과밀하고 최종 제품 의도가 불명확하다.

**Acceptance criteria:** product owner가 action set과 우선순위를 확정하고 desktop/mobile에서 같은 primary/secondary/overflow 규칙을 적용한다. P0-01의 server save 계약 확정 전에 시각적 배치만 먼저 바꾸지 않는다.

### P3-02. Route metadata와 document language가 실제 page context와 충분히 동기화되지 않는다

**Category:** Orientation, polish  
**Routes:** Global, not-found  
**Evidence:** **SOURCE-ONLY**, confidence High; scope S/M; quick win Yes. Root metadata 공유 비중이 높고 route별 localized title/description이 제한적이다.

**Acceptance criteria:** 주요 route별 localized title/description, 현재 locale와 일치하는 document `lang`, meaningful not-found/permission title을 제공한다.

---

## 검증 제한을 finding과 혼동하지 말아야 할 항목

- `/simulation2/feedback-sheet` 내부와 `/cmsl20043` 8개 admin tab은 regular test role로 permission denied다. Permission state는 ACTUAL, 내부 interaction은 SOURCE-ONLY/BLOCKED다.
- Completed VTK result data가 없어 real-data visualization 조작은 SOURCE-ONLY/BLOCKED다.
- In-app Browser file upload 제한으로 Viewer의 upload 이후는 BLOCKED다.
- Run, chat send, job cancel, delete confirm, password-reset request는 실제 부작용을 피하기 위해 final action 직전까지만 검증했다.
