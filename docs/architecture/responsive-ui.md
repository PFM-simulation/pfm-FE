# 시뮬레이션 반응형 UI와 정보 밀도

## 범위와 규칙

2026-09-07 작업은 컨트롤러/라우트/UI 경계 작업, 레이아웃 리팩터링과 문서화다. 전역·아키텍처·코드 스타일·문서화 규칙을 적용한다. 공통 primitive → 레이아웃 → 기능별 표현 순서로 변경하며 API/인증/파라미터 검증, VTK 데이터 처리·렌더러 lifecycle은 변경하지 않는다. `/simulation2` 설정은 홍보 페이지에 전파하지 않는다. 최초 구현은 배포 없이 진행했으며, 후속 사용자 요청에 따라 회귀 점검 후 새 브랜치 → dev PR → main PR 순으로 배포한다.

홈 논문 팝업과 `/cmsl20043?tab=publication-popups` 최상위 논문 팝업 관리 탭은 사용자 지정 범위에 따라 1024px 이상 desktop에만 제공한다. tablet/mobile에서는 관련 query, dialog와 편집 진입점을 활성화하지 않으며 별도 축소 UI를 만들지 않는다.
데스크톱 홈 논문 팝업과 관리자 미리보기는 폭 240px의 무그림자 panel로 표시한다. 홈의 첫 팝업은 viewport 좌측 상단 20px에 고정하고 추가 팝업은 12px 간격으로 오른쪽에 배치하며, 목록이 가용 폭을 넘으면 해당 수평 영역에서 스크롤한다. 높이는 첫 페이지 비율과 header/action을 따르되 viewport 높이를 넘지 않는다.

## 1. 기존 구조 조사와 핵심 문제

| 조사 대상 | 소유 파일/영역 | 확인한 문제 또는 유지한 경계 |
| --- | --- | --- |
| 전역 레이아웃·헤더 | `app/layout.tsx`, `components/layout`, `PfmWorkbenchLayout` | 공개 사이트 Header/Footer와 IDE shell을 구별한다. IDE는 외부 페이지 스크롤 없이 본문별 스크롤을 사용한다. 기존 `vh/dvh`만으로는 키보드 가시 영역을 반영하지 못했다. |
| breakpoint·토큰·Tailwind | `tailwind.config.ts`, `app/globals.css`, `app/ui-preferences.css`, `preferences/uiScale.ts` | 기존 배율 토큰 위에 VTK/coarse pointer의 강제 44px 규칙과 페이지별 높이가 중첩되어 정보 밀도를 낮췄다. |
| navigation·sidebar·floating | `WorkbenchTabs`, `PfmWorkbenchLayout`, `FloatingChatPopup`, `SessionListView` | 태블릿에서 컴퓨팅 탭을 숨기고 다른 탭으로 강제 전환했다. 목록의 빈 액션 칸과 확장 hit area가 좁은 서랍에서 넘쳤다. 플로팅 채팅의 기존 44–72px 반응형 원형 계산은 유지한다. |
| button·icon·input·select·textarea | `components/ui` | 보이는 크기와 클릭 영역을 혼용했다. native 입력과 Radix 선택기의 글자/높이 정책도 구분이 필요했다. |
| card·accordion·dialog·sheet | `components/ui`, `preferences/settings.css` | 데스크톱 padding, 복잡한 설정의 상시 열린 영역, 고정 높이 계산이 작은 화면을 소비했다. |
| chat·avatar·Markdown | `ChatPanel`, `MarkdownMessage` | viewport 비율의 말풍선 폭은 반대편 avatar를 예약하지 않았다. ScrollArea의 내부 table 레이아웃과 긴 pre의 min-content 폭이 바깥 레이아웃을 밀었다. |
| parameter·Markdown/input 편집기 | `ParameterPanel`, `ParameterProfilePanel`, `ParameterSectionSelector`, `ParametersWorkbenchView` | 중복 여백, 고정 footer 높이, 긴 이름/코드와 시트 높이 계산을 정리해야 했다. 검토·저장·복사 계약은 유지한다. |
| viewer·toolbar·timestep·player | `VtkResultViewer`, `VtkViewerToolbar`, `VtkTimestepTimeline`, `VtkPlaybackDialog` | min-width/44px utility가 캔버스를 압박했다. 모바일 재생은 아예 차단되어 있었다. 6자리 숫자 입력과 컬러바 옆 설정이 좁은 폭에서 잘릴 수 있었다. |
| analysis·chart·table | `analysis/AnalysisWorkspace`, `AnalysisChartFrame` | 카드 헤더의 과밀 액션, 숫자 필드 2열 고정, 그래프의 intrinsic grid 폭을 확인했다. 차트 추가 전 빈 카드만으로는 문제를 찾을 수 없었다. |
| toast·tooltip·popover | `components/ui/toast`, `GlobalUITooltip`, `VtkToolHelpPreview`, `VtkScalarBarSettingsPanel` | 하단 알림이 탐색 바를 고려하지 않았고, 컬러바 설정은 canvas의 overflow 경계에 잘릴 수 있었다. hover 전용 도움말은 터치로 열 수 있어야 한다. |
| list·computing | `NodeMonitoringPanel`, session/result 목록 | 긴 노드명과 수치 metadata의 단일 행 배치를 점검했다. 표/코드는 자체 스크롤로 보존한다. |

폭 비율/고정 px/min-width/min-height/height/padding/gap, `calc(100vw ...)`, absolute/fixed, `!important`, 중복 media query를 검색해 위 소유 경계와 실제 사용처를 대조했다. 모든 고정값이 결함은 아니다. 그래프의 최소 표시 높이, 드래그 경계, 모달 최대 폭, 과학 canvas 픽셀 및 native range thumb 기하는 유지한다. 데이터 삭제나 단순 `overflow:hidden`으로 문제를 감추지 않는다.

## 2. Responsive/density 정책

`preferences/responsiveLayout.ts`가 viewport를 분류하고 기존 `uiScale.ts`가 토큰을 계산한다. 새 저장 모델이나 별도 디자인 시스템은 만들지 않는다.

| 구간 | 분류 | 표현 |
| --- | --- | --- |
| ≤360px | small-mobile | 모바일 navigation, 양쪽 avatar 예약, compact 조작부 |
| 361–480px | mobile | 같은 구조, 콘텐츠 영역만 가변 |
| 481–767px | large-mobile | 모바일 작업면 유지 |
| 768–1023px | tablet | 상단 navigation과 compact density, 서랍형 패널 |
| 1024–1366px 및 높이 ≤800px | compact | 노트북용 compact density; 기능/탭을 숨기지 않음 |
| 나머지 ≥1024px | desktop | 기존 desktop density와 배치 |

기존 휴대폰 가로모드 조건 `≤932px, ≤536px, landscape`는 모바일 presentation으로 통합한다. 카드의 입력/액션 줄바꿈은 viewport가 아닌 실제 카드 폭 400px container query로 판단한다. 탐색 구조 breakpoint와 density 분류를 혼동하지 않는다.

기본 모바일 Auto 100%, default density에서 제목 16px, section 15px, 본문 14px, 보조 12px, 버튼 글자 13px를 사용한다. 버튼 34px, compact 버튼 30px, 입력/선택 36px, gutter/카드 padding 10px, avatar 28px가 기준이다. 입력을 여는 native mobile 필드는 iOS 자동 확대를 피하도록 16px를 유지한다. 사용자의 글자·아이콘·배율·density 선택은 계속 반영한다.

`--font-size-title/section/control`, `--control-height-compact`, `--page-gutter`, `--card-padding`, `--section-spacing`, `--avatar-size`, `--ui-bottom-navigation-height`를 기존 토큰에 추가한다. spacing은 density, 치수는 scale과 viewport 정책을 소비한다. 전체 `transform`, `zoom`, 새 전역 80% 축소는 사용하지 않는다.

터치 버튼은 보이는 박스와 확장된 hit area를 분리한다. 기본 coarse target 44px, 직접 입력은 34–40px를 유지하며 큰 조작부 설정은 visible 최소 40px다. 화면 끝/전체 폭 버튼은 hit area를 수평으로 확장하지 않고, 인접한 삭제 액션과 Run split button은 영역을 분리한다. 기본 icon button 접근성 이름과 focus를 유지한다.

## 3. 공통 UI component

- `app/ui-preferences.css`: IDE 전용 Button/Input/Select/Textarea/Card/Dialog/AlertDialog/Sheet/Accordion/Toast 토큰 소비, 긴 선택값 말줄임, 옵션 줄바꿈, viewport 경계.
- `components/ui`: 의미 marker를 제공하고 기존 Radix keyboard/focus/collision 계약을 유지한다. 공통 Table은 wrapper 내부 가로 스크롤, Select popup은 viewport 여백을 확보한다.
- `UIPreferencesProvider`: visualViewport resize/scroll의 height/offset을 전달한다. 모달/하단 시트/작업면이 키보드 이후 가시 영역을 사용한다. 공개 경로로 나가면 설정 토큰을 복원한다.
- 전체 화면 튜토리얼은 `data-ui-dialog-layout="fullscreen"`으로 일반 Dialog 여백·최대 높이 규칙을 제외한다. 가시 viewport 전체를 사용하고 안내 카드의 높이는 실제 target 반대편 여유 공간으로 제한해 클릭을 가리지 않는다.

## 4. Chat 레이아웃

`ChatPanel.module.css`는 `[avatar] minmax(0, 1fr) [avatar]` grid를 사용한다. AI/avatar는 왼쪽, USER/avatar는 오른쪽이며 말풍선은 가운데 열 안에서 정렬한다. 반대쪽 avatar 열도 항상 예약한다. 빈 상태/응답 대기도 같은 구조를 사용한다.

메시지/URL은 `overflow-wrap:anywhere`, code와 table은 내부 스크롤, 이미지/본문은 content 폭 제한을 사용한다. Radix ScrollArea 내부 table의 min-content 전파를 해당 채팅 viewport에서만 해제한다. metadata와 padding은 공통 작은 spacing을 따른다.

Composer는 min-height 입력 토큰, max-height `min(132px, 가시 높이의 25%)`를 사용한다. 더 긴 입력은 textarea 안에서 스크롤한다. 탐색 바는 flex sibling으로 공간을 예약하고 safe-area를 소유하여 composer가 중복 여백을 더하지 않는다.

## 5. Settings

기존 카테고리 목록/상세 구조에 native `details/summary` accordion을 적용한다. 모바일은 첫 section부터 열고, desktop은 초기 전체 열림, 검색 일치 section은 펼쳐 접근할 수 있다. 긴 설명은 secondary typography, 컨트롤은 label 옆의 유연한 열에 배치한다. 작은 설정을 다시 큰 중첩 카드로 감싸지 않는다.

`VtkOptimizationSettingsFields`의 기존 7개 설정도 `SettingsRow`를 소비한다. 기능, capability 제한, 기존 callback과 저장 계약을 유지한다. 모바일은 viewport에 가까운 모달, 카테고리 목록 복귀, 내부 상세 스크롤을 제공한다.

## 6. Viewer와 player

주요 도구/필드/추가 조작부와 timestep을 두 개의 compact 행으로 유지한다. 모든 도구를 세로로 쌓지 않고 추가 도구는 기존 disclosure와 행 내부 스크롤로 접근한다. 가로로 긴 timestep 트랙의 불필요한 최소 폭을 제거한다. 숫자 이동 입력은 6자리 값을 읽을 수 있는 폭과 numeric keyboard를 제공한다.

모바일에서도 실제 재생 모달을 열 수 있다. timeline/action은 가변 grid, 조작부는 제한된 내부 스크롤, 남은 영역은 VTK에 배정한다. 기존 초당 N timestep 설정을 유지한다. 검증 fixture에서 캔버스는 모든 지정 viewport에서 전체 높이의 40% 이상을 확보한다. 이는 운영 데이터/사용자 배율 전체에 대한 최솟값 보장은 아니다.

컬러바 overlay 배치는 오른쪽 설정 버튼을 위한 52px를 예약한다. 설정 패널은 `useAnchoredPanelPosition`과 body/fullscreen portal을 사용해 anchor를 따라가며 visual viewport 안에서 옆/위/아래로 배치한다. ResizeObserver만으로는 drag/translate 위치 변경을 알 수 없으므로 패널이 열려 있는 동안만 anchor 위치를 프레임마다 비교하고, 변경 시에만 위치를 갱신한다. 닫으면 관찰을 해제한다. 데이터 도형, camera/VTK lifecycle과 과학 컬러맵은 수정하지 않는다.

## 7. Analysis cards

400px 이하의 실제 카드 폭에서 제목/도움말과 액션 행을 나눈다. 활성/표시/접기/초기화/삭제 기능을 제거하지 않고 삭제는 별도 간격으로 구분한다. 숫자 입력 pair는 사용 가능한 폭에 따라 자연스럽게 한 열로 바뀐다.

결과 grid는 `minmax(0,1fr)`로 intrinsic SVG/표 폭이 부모를 늘리지 않도록 한다. 차트는 가변 폭과 최소 높이를 함께 유지하고 결과 표는 내부 스크롤한다. 실제 histogram 생성 → 확대 → PNG 다운로드까지 검증한다. 도움말 카드는 portal/collision 처리를 유지하면서 터치 클릭으로도 연다.

## 8. 저해상도 노트북

기존 Auto 배율 1280×720=88%, 1366×768=90%는 유지하되 compact token을 사용한다. 예를 들어 기본 visible button은 각각 29.92px/30.6px, 입력은 34px/34.2px다. 입력과 터치 대상의 하한을 따로 둔다. 1920×1080은 기존 Auto 100% desktop 배치를 유지한다. 태블릿에서 컴퓨팅 탭을 숨기고 강제 전환하던 effect/CSS는 제거한다.

## 9. 정리한 legacy CSS

- VTK toolbar/tab/input을 무조건 44px로 만들던 coarse 공통 규칙과 중복 Tailwind 높이/너비 override.
- 채팅 viewport 비율 말풍선 폭과 모바일 전용 padding 반복.
- 설정의 큰 중첩 label/hint 배치, 파라미터 패널의 중복 max-width 639px 규칙.
- VTK 타임라인의 300px 최소 폭, 서로 다른 landscape 조건, 휴대폰 재생 비활성 분기.
- Workbench 높이/가로모드 shell의 반복 media query와 tablet 탭 숨김 규칙.
- 세션 액션의 빈 grid 칸과 coarse 강제 44px utility.

focus/reduced-motion, 명시적 높이 우선순위, ScrollArea table 재설정 같은 필요한 `!important`는 남아 있다. 전역 CSS를 무차별 삭제하거나 root overflow로 데이터 문제를 숨기는 방식은 사용하지 않는다.

## 10. 브라우저 검증

`tests/browser/responsive-workbench.cjs`는 실제 provider/layout, ChatPanel, ParameterPanel/Profile/Input, Settings, VTK reader/cache/player, 분석 Worker를 묶는다. 서버 경계만 계정 없는 로컬 fixture로 제공한다. Tailwind와 실제 앱 CSS를 생성하며 외부 font 요청은 제거하고 시스템 fallback을 사용한다.

필수 viewport: 320×568, 360×640, 375×667, 390×844, 412×915, 430×932, 768×1024, 1024×768, 1280×720, 1366×768, 1920×1080.

각 viewport에서 11개 검사 그룹: 전체 화면 튜토리얼의 모든 단계, 긴 채팅, 설정 accordion/선택 popup/시각화 설정 7개, 파라미터/Profile/AA_Input, 실제 VTK+컬러바 설정+player, 17개 분석 카드+histogram/확대/PNG, 빈/대기/오류/컴퓨팅 데이터/CMSL, 채팅 popup 또는 가상 키보드 축소, 양쪽 서랍, toast, AI 응답 대기 문구·점 애니메이션·종료/재시작. 문서 크기뿐 아니라 말풍선 양측 예약 공간, 실제 카드/스크롤 컨테이너 폭, 팝업 bounding box와 하단 navigation 경계를 검사한다. 튜토리얼 테스트는 surface를 직접 mount하며 모바일 메뉴에 새 튜토리얼 진입점을 추가하지 않는다.

데이터는 긴 한국어 합금/상 이름, technical term, 긴 URL, Markdown 목록/표/긴 코드, 6자리 timestep, 큰 부하 수치를 사용한다. screenshot은 OS 임시 디렉토리에 남긴다. `node tests/browser/responsive-workbench.cjs 320`처럼 폭 하나를 선택하거나 `node tests/browser/responsive-workbench.cjs all viewer`로 특정 그룹만 모든 해상도에서 재검증할 수 있다.

## 11. 자동 검증 명령

```text
npm run lint
npx tsc --noEmit
npm test
npm run build
node tests/browser/responsive-workbench.cjs
node tests/browser/ui-preferences.cjs
```

2026-09-07 최종 회귀 결과: lint/typecheck/production build 성공, Vitest 22개 파일/144개 테스트 통과, 지정 11개 viewport의 121개 브라우저 검사 그룹 통과. 컬러바 anchor 이동, 채팅 대기 애니메이션 종료/재시작, 전체 튜토리얼의 클릭 흐름을 포함한다. `tests/ResponsiveLayout.test.tsx`는 breakpoint·density·터치 영역·legend 여백을 검증한다. 별도 설정 브라우저 검사도 1366px/390px의 글꼴·아이콘·고정폭·density·클릭 영역과 공개 페이지 격리를 통과했다. Browserslist의 오래된 `caniuse-lite` 안내는 기능 오류와 구분하며 이 작업에서 의존성을 갱신하지 않는다.

## 12. 검증 한계와 잠재 위험

- Chromium fixture 검증이며 인증된 운영 route의 실서버 E2E는 아니다. 실제 LLM streaming/원격 job lifecycle은 이번 변경에 포함하지 않는다.
- 실제 VTK 작은 rectilinear dataset/분석 Worker는 실행했으나 거대 dataset, 장시간 재생, GPU/WebGPU 기기 조합을 모두 검증한 것은 아니다.
- 키보드는 visualViewport 축소 이벤트로 검증했다. 물리 iOS/Android 키보드, 노치 safe-area, Safari/Firefox, 모든 확대/글꼴/언어 조합의 실기기 점검은 추가로 필요하다.
- 외부 웹폰트 로딩 실패/지연은 시스템 fallback과 차이가 있을 수 있다. 과학 컬러바의 사용자 지정 폰트 크기는 UI density로 덮어쓰지 않는다.
- 기존 드래그로 저장된 아주 좁은 패널이나 수동 150%+큰 글자 조합은 내부 스크롤/줄바꿈을 사용한다. 모든 가능한 저장 조합을 전수 검증했다고 주장하지 않는다.

## 범위 다운로드 Dialog (2026-09-12)

Integrated 그래프 Dialog는 최대 폭 960px와 viewport 24px 여유를 사용한다. 640px 미만에서 범위·X/Y 선택을 세로로 배치하며 Y열 메뉴, 본문과 그래프는 가로 overflow 없이 표시한다. 선택한 Y열은 공통 X·Y축의 한 그래프에 여러 선으로 겹쳐 표시하고 범례는 자동 줄바꿈한다. 기존 확대·PNG action은 선택한 모든 선과 범례를 함께 제공한다. [그래프 명세](integrated-data-charts.md).

Desktop·Mobile 모두 완료된 범위를 메모리에 보관해 창 재열기 시 CSV 재전송·재파싱 없이 복원한다. 캐시 재사용과 목록 새로고침 안내는 기존 본문에서 줄바꿈하며 별도 컨트롤을 추가하지 않는다. 최대 3개 범위와 공통 수신 byte/cell 예산을 적용한다.

두 화면 모두 그래프 진입점은 `VisualizationContextPanel`의 Job 도구 영역에서 유지한다. 기본 그리드에서 실제 VTK 파일로 전환되거나 필드·pane을 바꾸어도 열린 그래프와 진행 중인 CSV 작업을 유지한다. VTK 도구 portal에 같은 버튼을 중복 생성하지 않는다.

그래프 안의 X·Y 배율은 현재값·양 끝값이 있는 0.5~1000배 슬라이더이며 640px 미만에서 1열로 배치한다. 슬라이더 조작 영역과 확대·축소·보기 초기화 버튼은 44px 이상이다. 방향 이동 버튼은 제거하고 데스크톱은 Space+드래그, 모바일은 그래프의 한 손가락 드래그를 사용한다. `touch-action: none`은 SVG에만 적용해 그래프 밖의 본문 스크롤을 보존한다. 원본/확대창에서 같은 배율·위치를 사용하고 clip으로 데이터가 축/범례 영역을 침범하지 않게 한다.

Integrated 그래프의 hover 값 카드는 최대 240px, plot 폭에서 16px를 뺀 너비 안에 배치한다. 위치는 실제 카드 크기로 뒤집거나 제한하며 긴 열 이름은 생략 표시와 전체 title을 제공한다. 포인터 입력을 통과시켜 wheel·드래그를 유지한다. Mobile에서는 선을 탭해 원본/보간 값을 확인하고 드래그 시 카드를 숨긴다. 확대창에서도 같은 배치 규칙을 적용한다.

파일 선택은 체크박스가 있는 dropdown이며 전체 선택/전체 해제 버튼을 제공한다. 메뉴는 긴 이름을 줄바꿈하고 viewport 안에서 스크롤한다. 여러 파일을 선택하면 timestep 기준마다 시작·종료 한 쌍을 표시하고, 같은 VTK 기준은 공유한다. 메뉴 checkbox/전체 선택 버튼은 44px 이상이며 Space로 체크 상태를 바꾸고 Escape로 메뉴만 닫는다. 전체 화면에서는 메뉴와 Dialog가 같은 fullscreen root에 portal된다.

`SidebarDownloadDialog.module.css`는 최대 폭 640px, 폭/높이 각각 viewport에서 24px 여유, scrollable body와 safe-area footer를 사용한다. 640px 미만에서 두 timestep dropdown을 1열로 전환하고 action의 다운로드 버튼을 전체 폭으로 배치한다. Control 높이는 44px다. Desktop 1366×768, Mobile 360/390/430px 및 가로 844×390에서 실제 파일 선택·저장과 overflow를 확인했다.
