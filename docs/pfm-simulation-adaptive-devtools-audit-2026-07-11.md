# PFM Simulation 적응형 UI DevTools 가시성 감사

> Historical snapshot — 이 문서는 2026-07-11 리디자인 전/중간 상태의 결함과 당시 측정값을 보존한다. 현재 정책과 최종 검증은 `pfm-simulation-adaptive-redesign-implementation-2026-07-11.md`가 대체(supersede)한다. 아래의 448px landscape, 42px separator, phone Node table 설명은 현재 구현 기준이 아니다.

- 감사일: 2026-07-11
- 대상 경로: `/simulation2`
- 작업 유형: MCP 기반 브라우저 검증 / UI 경계 가시성 감사
- 판정 기준: 화면 안에 DOM이 존재하는지만 보지 않고, viewport 교차·clipping ancestor·scroll 도달성·portal stacking·touch target을 함께 확인

## 결론

기존 “적응형 UI 적용” 결과는 `/simulation2` 내부 UI를 개선하거나 검증했다고 보기 어렵다. 요청한 네 화면은 모두 `max-width: 1279px`의 동일한 compact drawer 모드이며, 태블릿 전용 composition은 없다.

특히 다음 두 항목은 단순 불편이 아니라 기능 가시성을 막는 P0 결함이다.

1. compact drawer의 `z-index: 10020`보다 Select/Dialog/AlertDialog portal의 `z-index: 50`이 낮아 drawer 안에서 연 UI가 화면 뒤에 숨는다.
2. VTK viewer의 고정 높이와 연속된 `overflow-hidden` 조합 때문에 단일 canvas의 일부가 영구적으로 잘리고, 해당 영역을 스크롤로 복구할 수 없다.

## 검증 환경과 방법

Chrome DevTools MCP의 device emulation, accessibility snapshot, screenshot, DOM/CSS evaluation, console/network inspection을 사용했다.

| 화면 | DevTools emulation |
|---|---|
| iPhone 12 세로 | `390x844x3,mobile,touch` |
| iPhone 12 가로 | `844x390x3,mobile,touch,landscape` |
| 태블릿 세로 | `768x1024x2,mobile,touch` |
| 태블릿 가로 | `1024x768x2,mobile,touch,landscape` |

실계정 로그인이나 운영 API write 없이 검증하기 위해 새 document의 app script보다 먼저 실행되는 DevTools `initScript`에 명백한 로컬 test token과 계약 형태의 in-memory API fixture를 넣었다. 실제 backend mutation, 계정 로그인, Job 취소, 세션 삭제는 실행하지 않았다. fixture에서 처리되지 않은 API 요청은 0건이었고 `example.invalid` 또는 실제 `/api/v1`로 유출된 네트워크 요청도 0건이었다.

검증한 상태는 다음과 같다.

- 인증 없음 redirect
- 일반 사용자와 admin 역할별 Nodes tab gate
- 빈 세션과 example prompt
- ready와 Start action
- running, progress event, Stop action
- failed와 error notice
- completed Job/Result, Result 상세와 파일 목록
- VTK single, split-2, split-4
- 좌·우 drawer, Parameter Select, 세션 삭제 confirm, VTK help dialog
- portrait/landscape 회전 중 active tab과 viewer 상태 보존

## 뷰포트별 실측

| 화면 | Workbench / 문서 | 핵심 실측 | 판정 |
|---|---|---|---|
| iPhone 12 세로 | Workbench `756px`, 문서 `1627px` | 제목 `3/211px`(1.4%), tab `28px`, Result scroller `364/768px`, Node table `306/791px`, VTK single canvas 가시율 47% | 실패 |
| iPhone 12 가로 | Workbench 최소 `680px`, 문서 `1265px` | 첫 화면에서 composer가 viewport 밖, 내려도 VTK single canvas 가시율 52.3% | 실패 |
| 태블릿 세로 | Workbench `936px`, 문서 `1521px` | 제목과 composer 가시, split-2 pane `333x475px` / `323x475px`; drawer portal 결함은 동일 | 부분 통과 |
| 태블릿 가로 | Workbench 최소 `680px`, 문서 `1219px` | VTK single canvas 가시율 62.3%, 태블릿도 persistent panel 없이 drawer | 실패 |

네 화면 모두 root document의 가로 overflow 자체는 발생하지 않았다. 그러나 이는 내부 콘텐츠를 숨기거나 중첩 scroller에 넣어서 얻은 결과이므로 전체 가시성 통과를 의미하지 않는다.

## 상세 결함

### P0-1. Drawer 안 portal UI가 완전히 가려짐

compact 좌·우 drawer는 `z-[10020]`이고 공통 Select/Dialog/AlertDialog는 `z-50`이다.

DevTools에서 실제로 다음을 열어 확인했다.

- 좌측 drawer의 세션 삭제 confirm
- 우측 Parameter Editor의 Simulation type Select
- VTK 우측 drawer의 Color Map help dialog

세 항목 모두 accessibility tree에는 나타났지만 screenshot에는 drawer만 보였다. computed style은 drawer `z-index: 10020`, portal `z-index: 50`이었고, Radix modal이 `body { pointer-events: none }`을 적용해 사용자는 보이지 않는 modal에 입력이 잡힌 상태가 됐다.

태블릿 세로에서도 Parameter Select의 실측값은 `listbox z=50`, `drawer z=10020`으로 동일했다. 따라서 이 문제는 요청한 네 화면 모두에서 재현된다.

관련 코드:

- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx:441`
- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx:460`
- `components/ui/select.tsx:76`
- `components/ui/dialog.tsx:39`
- `components/ui/alert-dialog.tsx:37`

### P0-2. VTK canvas 하단이 영구 clipping됨

single viewer canvas는 `420px` 높이인데 toolbar와 metadata가 먼저 공간을 사용하고, 그 아래 canvas가 여러 `overflow-hidden` ancestor에 잘린다. 잘린 영역을 가진 ancestor에는 복구 가능한 세로 scroller가 없었다.

| 화면 | canvas 전체 | 실제 가시 높이 | 가시율 |
|---|---:|---:|---:|
| iPhone 12 세로 | `346x420px` | `346x197.5px` | 47.0% |
| iPhone 12 가로, 문서 scroll 후 | `744x420px` | `744x219.5px` | 52.3% |
| 태블릿 가로 | `916x420px` | `916x261.5px` | 62.3% |

iPhone 12 가로의 첫 화면에서는 canvas가 viewport 아래에 있어 가시율이 0%였고, 문서를 내린 뒤에도 하단 47.7%는 clipping ancestor 때문에 보이지 않았다.

관련 코드:

- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx:41`
- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx:270`
- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx:372`
- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.module.css:7`

### P1-1. iPhone 세로 toolbar가 제목을 3px로 압축함

새로고침, Bug report, Run, 우측 panel 버튼이 모두 축소되지 않는 구조라 제목과 상태만 압축된다.

- completed 제목: `clientWidth 3px / scrollWidth 211px` (1.4%)
- idle 제목: `clientWidth 3px / scrollWidth 187px`
- ready/running/failed의 상태 subtitle도 같은 3px column에 들어가 사실상 읽을 수 없음

제목 앞뒤에 잘린 글자 조각만 남아, 사용자는 어느 Simulation과 상태를 보고 있는지 toolbar에서 확인할 수 없다.

관련 코드:

- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx:330`
- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx:355`
- `components/pages/simulation/Simulation2Page.tsx:1903`

### P1-2. Touch target 크기와 composer 비례가 부적절함

실측 결과:

- Workbench tab: 모두 `28px` 높이
- compact toolbar icon: `32x32px`
- 빈 상태 example prompt: `37.5px` 높이
- touch send button: `80x80px`
- iPhone 세로 textarea: `234x64px`
- split resize handle: `10px`

핵심 tab과 toolbar는 권장 touch target보다 작지만 send button만 과도하게 커서 composer 폭과 높이를 압박한다. split handle은 손가락으로 안정적으로 조작하기 어렵다.

관련 코드:

- `components/simulation/workbench/WorkbenchTabs.tsx:38`
- `components/pages/simulation/simulation2/ChatPanel.tsx:759`
- `components/pages/simulation/simulation2/ChatPanel.tsx:766`
- `components/pages/simulation/simulation2/ResultWorkspace.tsx:361`

### P1-3. 짧은 landscape에서 상·하단 핵심 조작을 동시에 볼 수 없음

compact Workbench 높이는 `Math.max(680, innerHeight - 88)`이다. 따라서 iPhone 12 가로 `390px` 높이에서도 Workbench는 `680px`이다.

첫 화면에는 toolbar, tab, message 상단만 보이고 composer는 `y=627..707`이라 viewport 밖이다. composer로 문서를 내리면 Workbench toolbar와 tab은 사라지고 sticky site header가 계속 `81px`을 차지한다. Simulation tab을 바꾸거나 context drawer를 열려면 다시 위로 이동해야 한다.

관련 코드:

- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx:41`
- `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx:270`
- `components/layout/Header.tsx:20`

### P1-4. 모바일 split mode의 최소 가시 면적과 handle 크기가 없음

iPhone 12 세로에서 실제 pane 크기는 다음과 같았다.

- split-2: `172x197px`, `162x197px`
- split-4: 상단 `172x98px`, `162x98px`; 하단 `172x88px`, `162x88px`
- column/row resize handle: `10px`

split-4 canvas는 DOM상 모두 보이지만 axis overlay가 pane 대부분을 차지해 결과 비교 도구로서 의미 있는 시야가 거의 없다. 화면 폭/높이에 따른 mode 제한이나 pane 최소 크기 gate가 없다.

관련 코드:

- `components/pages/simulation/simulation2/ResultWorkspace.tsx:372`
- `components/pages/simulation/simulation2/ResultWorkspace.tsx:398`

### P1-5. Result와 Nodes는 중첩 2축 scroll에 의존함

iPhone 12 세로 Result Explorer의 내부 viewport는 `364x625px`, 콘텐츠는 `768x1208px`였다. 마지막 Action은 `scrollLeft=404px`에서 접근할 수 있었지만, detail 전체도 table의 최소 폭에 끌려 함께 좌우로 이동한다.

Nodes는 세로 panel scroll 안에 `306/791px` 가로 table scroll이 다시 들어간다. 긴 node 이름은 매우 좁은 첫 column에서 여러 줄로 부서지고, 기본 위치에서는 오른쪽 load column이 보이지 않는다. 마지막 column은 `scrollLeft=485px`에서 도달 가능했다.

기능적으로 접근 불가능한 것은 아니지만 scroll affordance가 없고, 문서 scroll과 Workbench 내부 scroll까지 중첩돼 발견 가능성이 낮다.

관련 코드:

- `components/simulation/workbench/ResultExplorerWorkbenchView.tsx:16`
- `components/node-monitoring/NodeMonitoringPanel.tsx:217`
- `components/pages/simulation/Simulation2Page.tsx:2072`

### P1-6. Drawer를 닫는 명시적 경계가 부족함

iPhone 세로 drawer 폭은 `100vw - 2rem`이라 backdrop으로 남는 영역은 32px뿐이다. drawer 내부 close button이 없고 Escape도 drawer를 닫지 않았다. drawer가 열리면 body scroll은 잠기므로 사용자는 오른쪽 또는 왼쪽의 32px sliver를 정확히 눌러야 한다.

태블릿은 backdrop이 더 넓지만, dialog 역할을 선언한 drawer에 close control, focus trap, Escape close가 없는 문제는 동일하다.

## 정상 확인 항목

- root document 가로 overflow는 네 화면 모두 0
- 일반 사용자에게 Nodes tab이 숨고 admin에게 노출됨
- 빈 세션 greeting, 네 example prompt, composer가 노출됨
- ready 상태에서 toolbar Run과 본문 Start action이 노출됨
- running 상태에서 progress event, Stop action, disabled visualization action이 노출됨
- failed 상태에서 message와 alert가 노출됨
- completed Result 선택, summary, field, file action이 내부 scroll로 도달 가능함
- Node metric과 오른쪽 마지막 column이 내부 scroll로 도달 가능함
- 태블릿 세로 split-2 canvas는 각각 `333x475px`, `323x475px`로 충분한 면적을 확보함
- portrait/landscape 전환 시 active tab과 열린 viewer 상태는 유지됨

## 수정 우선순위

1. P0: overlay 계층을 하나의 token으로 통일하고 Select/Dialog/AlertDialog/Toast가 compact drawer보다 항상 위에 오도록 한다.
2. P0: short viewport에서 `680px` 강제 최소 높이를 제거하고, viewer toolbar와 canvas가 같은 높이 예산 안에서 scroll 또는 collapse되도록 한다.
3. P1: iPhone toolbar의 Bug report/Refresh/Run을 overflow menu 또는 2행 layout으로 재구성해 제목·상태 최소 폭을 보장한다.
4. P1: tab, toolbar, prompt, resize handle을 최소 44px touch target으로 만들고 send button은 48~56px 범위로 줄인다.
5. P1: split-4는 phone에서 비활성화하고, split-2도 pane 최소 크기를 충족할 때만 허용한다.
6. P1: Result와 Nodes table을 phone에서는 card/list로 전환하고 tablet에서는 sticky first column 또는 명확한 horizontal scroll affordance를 제공한다.
7. P1: tablet breakpoint에서는 적어도 한쪽 navigation/context를 persistent panel로 제공해 phone drawer composition과 구분한다.
8. P1: drawer 내부 close button, Escape close, focus trap, 회전 후 focus 복원을 추가한다.

## 증적

DevTools screenshot은 Git에 포함되지 않도록 `*.webp` ignore 규칙을 따르며 다음 위치에 저장했다.

- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-chat.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-landscape-chat-top.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-sidebar-delete-dialog-settled.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-context-select.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-running.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-failed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-result-detail-settled.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-vtk-loaded.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-vtk-split4.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-landscape-vtk-scrolled.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/tablet-portrait-vtk-split2.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/tablet-landscape-vtk.webp`

로컬 production 검증에서 유일한 console error는 `/_vercel/insights/script.js`의 404였으며, Simulation API 또는 responsive component 오류는 아니었다.

## 2026-07-11 수정 후 재검증

초기 감사의 P0 결함과 이번 범위에서 CSS/UI 경계로 안전하게 해소할 수 있는 P1 결함을 수정한 뒤 같은 Chrome DevTools MCP device emulation과 in-memory API fixture로 다시 확인했다. 실제 계정 로그인, backend mutation, job 취소, session 삭제는 수행하지 않았다.

| 화면 | 수정 후 핵심 측정 | 판정 |
|---|---|---|
| iPhone 12 세로 `390x844x3` | Workbench `756px`, 제목 `155.5px`, tab trigger `44px`, send `48px`, VTK canvas `346x408px` 전부 가시 | 통과 |
| iPhone 12 가로 `844x390x3` | Workbench `448px`, short-landscape header가 문서와 함께 스크롤, composer `48px`, VTK canvas `744x160px`를 40px 추가 문서 scroll 뒤 100% 가시 | 통과 |
| 태블릿 세로 `768x1024x2` | Workbench `936px`, split-2 canvas `357x630px` / `347x630px`, drawer `512px`, close `44px`, separator 실효 hit area `42px` | 통과 |
| 태블릿 가로 `1024x768x2` | Workbench `680px`, single canvas `964x374px` 전부 가시, Node table `908px` 안에 전체 column 표시 | 통과 |

추가 확인 결과는 다음과 같다.

- Compact drawer는 Radix `Sheet`로 교체되어 explicit close, backdrop, Escape, focus trap, trigger focus restore가 동작한다.
- iPhone 세로에서 drawer와 nested session delete `AlertDialog`, Parameter `Select`, VTK help `Dialog`는 모두 `z-index: 50`이지만 nested portal이 drawer portal 뒤에 mount되어 실제 hit test와 screenshot에서 위에 표시됐다.
- Result Explorer outer boundary는 `clientWidth=364`, `scrollWidth=364`이고 Task table만 `304/720px` 내부 가로 scroll을 소유한다.
- Node table은 중복 horizontal wrapper를 제거했고 node 이름은 `nowrap` sticky first column으로 유지된다. 태블릿 가로에서는 table 자체가 가로 scroll 없이 전부 들어온다.
- VTK compact toolbar/status는 각각 독립 가로 rail이며 document root의 가로 overflow는 네 화면 모두 0이다.

후속 잔여 항목까지 반영한 결과는 다음과 같다.

- Phone split mode는 CSS로 숨기지 않고 실제 viewer surface capability와 page state를 연결했다. Pane 최소 크기는 `240x160px`이며 iPhone 12 세로에서는 single만, 가로에서는 single/split-2만 허용한다. 회전으로 지원 범위가 줄면 기존 pane/field clamp handler를 통해 split-4 → split-2 → single 순으로 안전하게 낮춘다.
- Result Task는 `sm` 미만에서 같은 semantic table DOM을 6개 label이 있는 card/list로 reflow해 Action까지 가로 scroll 없이 노출한다. Nodes는 9열 비교 의미를 유지하기 위해 card로 복제하지 않고 단일 scroller, 112px sticky node column, swipe/방향키 안내를 제공한다.
- 태블릿에서 좌·우 panel을 persistent하게 두면 768px split pane과 1024px 중앙 VTK/Node table 폭이 감소한다. 따라서 이는 결함이 아니라 중앙 작업면 우선 정책으로 판정하고, phone과 다른 `448px/512px` 폭의 tablet Sheet를 유지한다.
- Parameter Editor의 모든 control은 고유 `id`/`name`과 연결된 label을 가지며, chat/VTK form control도 같은 접근성 계약을 따른다. KMU logo는 원본 `694x241` intrinsic 비율과 `width:auto` 렌더링 비율을 일치시킨다.

### 잔여 항목 후속 DevTools 검증

- iPhone 12 세로에서 Result Task table은 `display:block`, `306/306px`로 card reflow되어 내부 가로 overflow가 없고 시각화 Action target은 `44x44px`이다.
- iPhone 12 세로 Nodes는 `338/818px`인 단일 table scroller만 사용하고 sticky node column은 `112px`이다. Swipe/방향키 안내는 table의 accessible description으로 연결된다.
- Split capability는 iPhone 12 세로에서 single만, 가로에서 single/split-2만 활성화했다. 가로 split-2를 선택한 뒤 세로로 회전하면 active mode와 pane label이 single/All로 함께 낮아졌다.
- 태블릿 세로 split-4 기본 pane은 `359x316`, `349x316`, `359x306`, `349x306px`였다. Keyboard `End` 검증에서 작은 오른쪽 pane은 정확히 `240px`, 작은 아래 pane은 정확히 `160px`에서 멈췄다. 태블릿 가로 회전 뒤에도 split-4와 `240x160px` 하한이 유지됐다.
- Parameter drawer fixture의 form control 12개는 missing `id`/`name` 0건, label 9개는 미연결 0건이었다. VTK Color Map/Range/Profile/Stats/Time과 custom palette를 순회한 뒤에도 native control missing `id`/`name` 0건, unnamed slider 0건, orphan label 0건이었다.
- Chat textarea는 `id=simulation-chat-message`, `name=message`를 가진다. KMU logo의 intrinsic ratio는 `2.8797`, 실제 렌더링 ratio는 `2.8795`로 일치하며 Next Image ratio warning이 재발하지 않았다.
- 최종 console에는 form/label/image warning과 runtime error가 없었다. 로컬 production에서 남은 1건은 기존과 동일한 `/_vercel/insights/script.js` 404뿐이다.

수정 후 증적은 `*.webp` ignore 규칙 아래 다음 위치에 저장했다.

- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-sidebar-delete-dialog-fixed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-context-select-fixed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-vtk-help-fixed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-portrait-vtk-fixed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-landscape-chat-fixed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-landscape-vtk-fixed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/iphone12-landscape-context-fixed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/tablet-portrait-vtk-split2-fixed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/tablet-landscape-vtk-fixed.webp`
- `artifacts/pfm-simulation-devtools-2026-07-11/tablet-landscape-nodes-fixed.webp`
