# 시뮬레이션 UI Preferences

## 범위와 소유권

파라미터 작업면의 하단 고정 액션 영역에는 `전체 파라미터 컨펌 (검토 대상 개수)`을 `파라미터 저장` 바로 왼쪽에 둔다. 편집기 본문에는 전체 컨펌을 중복 표시하지 않는다. 섹션 컨펌은 해당 섹션에 유지하며 전체 컨펌 대상·mutation 잠금·API 계약은 기존과 동일하다. 모바일도 두 버튼의 좌우 순서를 유지한다.

UI 설정은 `/simulation2` IDE 전용 브라우저 개인화 상태다. 홍보용 페이지와 그 외 경로에는 적용하지 않는다. Simulation parameter, request payload, API, Solver,
TDB, 연구 데이터, VTK scalar/colormap, geometry sampling, framebuffer 및 cache 처리 계약을 변경하지 않는다.
기존 VTK 옵션 7개는 환경설정의 `시각화 설정` 카테고리에서 제공하며 UI import/export/reset 대상에 포함하지 않는다. `VtkOptimizationSettingsPanel`은 톱니바퀴 버튼을 유지하되 동일한 `WorkbenchSettingsDialog`를 해당 카테고리로 바로 연다. 모바일도 상세 화면부터 표시한다. `VisualizationSettings`는 기존 설정 controller를 사용하고 `VtkOptimizationSettingsFields`는 기존 capability 제약과 변경 callback을 재사용한다. 별도 저장 키나 API 변경은 없다. 튜토리얼 진입점은 전달받은 mock 설정 callback을 유지한다.

- `UIPreferencesProvider`: 기존 `useWorkbenchSettingsState`를 한 번 mount하여 저장된 snapshot을 유지하되 `/simulation2`에서만 Context와 DOM 설정을 노출한다. 그 외 경로의 optional 소비자는 기본값을 사용한다.
- `useWorkbenchSettings`: provider snapshot과 action을 소비하며 별도 storage/state를 만들지 않는다.
- `workbenchSettingsStorage.ts`: 기존 `pfm-workbench-settings-v1` key의 version 9 저장·복구 경계다.
- `preferences/uiPreferences.ts`: UI 모델, 기본값과 범위 검증이다.
- `preferences/uiScale.ts`: viewport → Auto 배율과 디자인 토큰의 순수 계산이다.
- `preferences/uiPreferenceTransfer.ts`: UI만 포함하는 JSON의 allowlist와 원자적 검증이다.
- `preferences/preferenceMetadata.ts`, `preferenceSections.ts`: 한·영 label/description/keyword와 카테고리별 열린 section을 정의한다.
- `SettingsWorkspace`, `SettingsSidebar`, `SettingsSearch`, `SettingsContent`: 일시적인 카테고리 탐색, 검색, 좁은 화면의 목록·상세 전환과 상세 조립을 나눈다.
- `SettingsRow`, `SettingsSection`, `PreferenceField`, `ShortcutSettings`, `AdvancedSettings`: 공통 행/section과 기존 설정 control/action을 재사용한다.
- `preferences/settings.css`: IDE 설정의 2-pane shell, 독립 scroll, 모바일 master-detail 표현이다.
- `app/ui-preferences.css`: 모든 토큰과 control 규칙을 `html[data-ui-preferences='true']`로 제한하며 IDE의 body portal에도 적용한다. 공개 페이지에서는 기존 CSS가 그대로 사용된다.
- `GlobalUITooltip`: 공유 Button의 `title`을 `data-ui-tooltip`으로 받아 지연·표시 설정을 적용한다. Icon button의 accessible name은 툴팁을 꺼도 유지한다.

Provider는 `LanguageProvider` 안에 위치한다. 언어 setter는 현재 경로에 따라 IDE의 `pfm-simulation-language`와 공개 페이지의 `app-language`를 분리한다. IDE 언어가 아직 없으면 기존 공유 언어를 초기값으로 사용하며 이후 IDE 변경·import·reset은 공개 언어를 덮어쓰지 않는다.
Panel disclosure, tutorial marker와 browser draft는 기존 owner를 유지하며 Preferences에 중복 노출하지 않는다.
마지막 사용 layout은 별도 `pfm-workbench-layout-v1`에 저장한다. 사이드바 폭, 채팅/파라미터 및 시각화 분할 비율, 로그 높이와 채팅 popup 크기를 복원한다. 전체 작업영역은 viewport 높이에 고정하며 하단 높이 조절 handle과 저장 높이 적용은 제공하지 않는다. UI 설정의 sidebar 폭을 명시적으로 바꾸면 해당 사용 폭도 갱신하지만 다른 설정 변경과 viewport 축소는 저장된 layout 의도를 덮어쓰지 않는다.
Theme와 UI token은 IDE에서만 `<html>`에 적용되어 body portal의 Dialog, Select, Toast에도 전달된다.
경로 이탈 또는 unmount 시 layout effect cleanup은 설정이 바꾼 inline token과 data attribute를 이전 값으로 복원하며 관계없는 root 속성과 저장값은 보존한다. 재진입 시 저장된 설정을 다시 적용한다.
테마 기본값은 OS 설정과 관계없이 `light`이며 Desktop과 Mobile에 동일하게 적용한다.
`system`과 `dark` 선택은 IDE 경로 `/simulation2`에서만 적용한다. 홍보 사이트와 그 외 경로
(`/simulation2/experiments`, `/simulation2/feedback-sheet` 포함)는 항상 라이트다.
Provider는 경로 변경 시 layout effect에서 dark class와 color-scheme을 갱신하여 IDE에서 공개 페이지로
이동할 때 다크 테마가 남지 않게 한다. 초기 CSS도 `color-scheme: light`를 사용한다.
설정의 `IDE 테마` 항목은 이 적용 범위를 안내한다. 저장된 유효한 선택은 IDE 재진입 시 복원하며,
공개 페이지 표시 때문에 저장값을 덮어쓰지 않는다. 신규·누락·잘못된 테마 값과 UI 초기화는 라이트를 사용한다.
뷰어 도구의 section·통계표·그래프·프로파일 해상도·도움말 portal과 파라미터 section 본문은 고정 흰색/회색 대신 PFM surface/text/border 토큰을 사용한다. 상태 안내의 success/warning/danger/info foreground와 soft background도 다크 palette를 제공한다. 파라미터 section header와 선택 원소의 글자는 primary-foreground를 사용해 밝은 다크 accent 위에서도 대비를 유지한다.
분석 그래프 PNG는 현재 테마의 surface/text 색상과 계산된 SVG 스타일을 함께 복사한다. 데이터 계열 색상, 과학 컬러맵, VTK canvas의 사용자 배경색은 테마 전환으로 변경하지 않는다.
Dialog/Select와 공유 tooltip은 browser fullscreen 안에서도 현재 fullscreen host를 사용한다.
기존 `usePrefersReducedMotion`과 MotionConfig는 IDE에서만 UI motion 선택을 적용한다. 공개 사이트의 Lenis와 모션은 OS 설정을 따른다. 알림 표시·위치·지속시간도 공개 페이지에서는 기본값을 사용한다.
사용자 설정의 지연 툴팁과 디버그 overlay는 IDE에서만 mount하며 공개 페이지 Button은 기본 native title을 유지한다. 설정 footer에는 시뮬레이션 전용임을 안내한다.

## 저장 모델

기존 settings payload에 `uiPreferences`가 추가된다. 아래 필드는 모두 필수이며 null을 허용하지 않는다.
Storage 복구 시 누락·잘못된 필드만 기본값을 사용한다. Import는 한 필드라도 잘못되면 전체 파일을 거부한다.

| Field | Type / 허용값 | 기본값 | 의미 |
| --- | --- | --- | --- |
| `theme` | `light`, `system`, `dark` | `light` | IDE 전용 선택. `system`일 때만 OS theme change를 화면에 반영; 공개 페이지는 항상 라이트 |
| `accent` | `blue`, `violet`, `teal`, `rose` | `blue` | Primary control, active tab, focus 등 UI chrome |
| `scale` | `auto` 또는 number `0.8..1.5` | `auto` | 수동 배율은 Auto보다 우선 |
| `density` | `compact`, `default`, `comfortable` | `default` | 같은 배율에서 여백과 행 높이 |
| `uiFont` | `system`, `pretendard`, `arial` | `system` | 기존 설치·로드된 font와 fallback stack |
| `uiFontSize` | number `12..20` | `14` | 배율 적용 전 UI px |
| `monoFont` | `system`, `consolas`, `courier` | `system` | 로그와 코드성 UI 글꼴 |
| `monoFontSize` | number `11..20` | `12` | 배율 적용 전 monospace px |
| `iconSize` | number `14..26` | `18` | UI control icon 크기 |
| `motion` | `normal`, `reduced`, `off` | `normal` | reduced/off는 CSS motion을 최소화하고 Framer reducedMotion 적용 |
| `sidebarWidth` | number `240..512` | `336` | Workspace 선호 폭, 실제 폭은 공간에 맞춰 제한 |
| `rightPanelWidth` | number `260..480` | `330` | Context 선호 폭, 중앙 영역을 확보하여 제한 |
| `headerCompact` | boolean | `false` | 사이트 header와 workbench navigation 여백 축소 |
| `tabSize` | `default`, `tall` | `default` | Desktop tab 기본/높은 높이 |
| `sidebarLabels` | boolean | `true` | Workspace 탐색 button의 icon + label |
| `tooltipsEnabled` | boolean | `true` | 공유 control의 시각적 hint |
| `tooltipDelay` | number `0..2000` | `500` | hint 지연 ms |
| `toastDuration` | number `2000..15000` | `5000` | 공통 Toast 표시 ms, hover/focus pause는 Radix 유지 |
| `toastPosition` | `top-right`, `top-left`, `bottom-right`, `bottom-left` | `bottom-right` | viewport 내 위치 |
| `showInfoToasts` | boolean | `true` | 기존 default variant 알림 표시 |
| `showErrorToasts` | boolean | `true` | 기존 destructive variant 알림 표시 |
| `highContrast` | boolean | `false` | chrome 보조 글자와 경계 대비 |
| `enhancedFocus` | boolean | `false` | keyboard focus ring 3px |
| `largeControls` | boolean | `false` | 최소 click target 44px |
| `largerText` | boolean | `false` | UI font 1.15배 |
| `forceLabels` | boolean | `false` | `sidebarLabels=false`보다 우선하여 Workspace 이름 표시 |
| `ctrlWheelZoom` | boolean | `false` | 작업영역 control/toolbar에서 Ctrl+wheel로 수동 배율 변경 |
| `developerInfo` | boolean | `false` | viewport, DPR, effective UI scale와 density 표시 |
| `layoutBounds` | boolean | `false` | 주요 chrome control/panel의 점선 경계 |

Fonts는 지정된 fallback stack만 사용한다. 설정 변경은 외부 font 요청을 만들지 않는다.
기존 사이트 CSS의 font import 자체는 유지된다. Tooltip 표시 설정은 공유 Button hint와 기존
`role=tooltip` preview에 적용하며 VTK tool help와 context hover preview도 같은 지연 설정을 따른다.
버튼으로 명시적으로 여는 dialog help content나 브라우저 native title 전체를 대신하지 않는다.

Version 1~8은 기존 shortcut 배정·해제와 해당 버전에서 지원하던 VTK/UI 값을 보존하고 누락된 기본값을 채운다.
기존 로컬 cache compression은 서버 전송 설정으로 해석하지 않고 `vtkTransferGzip=true`를 기본값으로 추가한다. 새 action 기본키가 이미 사용 중이면 미지정으로 추가하며 다음 저장은 version 9다. [gzip 전송 설정](visualization-transfer.md)을 따른다. 지원하지 않는 version,
JSON 손상, storage 접근 거부는 안전한 기본값을 사용하고 이후 in-memory 편집을 허용한다.
같은 origin의 다른 탭에서 이 key가 바뀌면 storage event로 snapshot을 다시 읽는다.

## 편의 단축키

모든 키는 설정의 단축키 섹션에서 변경하거나 `없음`으로 해제할 수 있다.

| 기본 키 | 동작 | 범위 |
| --- | --- | --- |
| `Alt+1/2/3/4` | 채팅·파라미터·실행·컴퓨팅 자원 탭 | 파라미터는 데스크톱에서 통합 탭, 컴퓨팅 자원은 권한 필요 |
| `Alt+C` | 채팅 팝업 열기/닫기 | 데스크톱의 채팅 탭 외 화면 |
| `Alt+L` | 작업 로그 펼치기/접기 | 실행 탭, 브라우저 전체화면 제외 |
| `Alt+U` | 시각화 UI 켜기/끄기 | 실행 탭; 컬러바·좌표축·물리시간과 외부 사이드바는 유지 |
| `Alt+A` | 분석 바로가기 펼치기/접기 | 데스크톱 선택 뷰어의 UI가 표시된 상태 |
| `Alt+Shift+1~7` | 컬러맵·범위·프로브·프로파일·통계·시간 분석·내보내기 도구 선택 | 실행 탭의 선택된 뷰어만 적용 |

입력 필드, contenteditable, 메뉴, 모달, 모바일 설정 페이지에서는 실행하지 않는다.
한글 조합 중, 키 반복, Ctrl/Meta/AltGraph 조합은 무시하며 physical key code로
한글 키보드와 Shift 숫자 기호를 처리한다. 튜토리얼 안내/진행 중에는 실행하지 않는다.
Mobile 외부 키보드는 탭·로그·UI·분석 도구 선택을 지원하지만 기존에 제공하지 않는
플로팅 채팅과 세로 분석 바로가기를 새로 노출하지 않는다. 뷰어가 없으면 분석 동작은 실행하지 않는다.
단축키로 도구를 선택하면 기존 사이드바와 바로가기의 동일한 선택 상태를 갱신한다.
로그·채팅도 기존 open state와 onboarding callback을 사용하므로 일회성 안내와 충돌하지 않는다.

## 배율과 반응형

2026-09-07의 viewport 분류·공통 density·실제 브라우저 검증은 [반응형 UI 명세](responsive-ui.md)를 따른다. 아래 역사적 측정 기록과 현재 치수 정책을 구분한다.

Auto는 layout viewport와 visualViewport 중 작은 width/height를 사용한다. 각 축을 기준 해상도 사이에서
선형 보간한 뒤 더 작은 배율을 선택하여 폭이 넓어도 높이가 낮으면 작업 공간을 우선한다.
CSS pixel은 이미 OS/browser zoom을 반영하므로 DPR만큼 곱하거나 별도의 DPR 배율을 더하지 않는다.
Desktop Auto 범위는 `0.88..1.2`다. 예를 들어 2560×720도 88%를 사용한다.
Phone portrait/낮은 landscape는 Auto 1을 유지하고 기존 bottom navigation과 sheet를 사용한다.
수동 `0.8..1.5`는 viewport Auto 계산과 독립적이다.

기본 density와 DPR 1의 계산 결과:

| Viewport | Auto | 기본 control 높이 |
| --- | --- | --- |
| 1280×720 | 88% | 29.92px (compact, 입력 34px) |
| 1366×768 | 90% | 30.6px (compact, 입력 34.2px) |
| 1440×900 | 95% | 38px |
| 1920×1080 | 100% | 40px |
| 2560×1440 | 108% | 43.2px |
| 3840×2160 | 120% | 48px |

Scale는 rem UI와 `--control-height`, `--icon-size`, `--pfm-font-size-*` 등의 실제 치수에 반영한다.
Density는 `0.8|1|1.2` spacing factor이며 control 높이, 글자 크기나 scale을 변경하지 않는다.
Button/input/select/toolbar/tab/menu/sidebar/header는 viewport별 기본 치수에 기존 scale을 적용한 공통 token을 사용한다.
모바일·태블릿·저해상도 노트북은 compact 기본값을 사용하며 입력 높이와 hit area 하한을 따로 둔다. padding/gap에는 density도 적용한다.
소수 CSS px를 반올림하지 않으며 root rem에 축소를 상쇄하는 font 보정을 더하지 않는다.
기본 글자 14px/보조 12px는 90%에서 12.6px/10.8px가 된다. 최소 글꼴과 수동 80%를 함께 선택한
극단적인 조합에서는 본문 11px/보조·monospace 10px 하한을 둔다.
클릭 영역 token은 desktop 32px, compact 40px, coarse pointer/large controls 44px다. 보이는 버튼은 기본 모바일 34px이며 확장 hit area와 별개다. 큰 조작부 설정의 visible 하한은 40px다.
Input/Select의 기본 padding은 component utility로 제공하여 검색 아이콘용 `pl-*` 등 개별 여백을 덮지 않는다.
결과 선택기·로그 선택기·Context section·tab의 고정 너비/간격도 scale을 따른다.
Bottom panel header는 내부 control 높이에 작은 여백을 더해 버튼이 세로로 잘리지 않게 한다.
Root transform/zoom을 사용하지 않으며 viewer pointer 좌표나 scientific field 값을 변환하지 않는다.

Workbench는 기존 compact 조건 또는 `innerWidth < 1280 × effectiveScale`이면 Context를 Drawer로 전환한다.
중앙 workspace는 유지하고 기존 panel disclosure 복원을 사용한다. 사용자 선호 폭은 scale을 적용한 뒤
가용 공간과 기존 resize 제약으로 제한한다. 다른 모양 설정을 바꾸는 것만으로 drag한 panel 폭을 초기화하지 않는다.
Desktop 최상위 탭은 label 길이와 무관하게 모두 `176px × effectiveScale` 폭과 `--tab-height` 높이를
사용한다. 공간이 부족하면 동일 폭을 유지한 채 탭 목록 안에서 가로로 이동하며, scrollbar가 탭 높이를
잠식하지 않는다. 긴 label은 말줄임과 기존 title/accessible name으로 제공한다. Mobile은 같은 높이와
동일 grid column 폭을 사용한다. 상단 navigation의 탭과 보조 버튼 SVG는 모두 `--icon-size` 정사각형이다.
보조 toolbar action은 기존 overflow menu를 재사용한다.

컴퓨팅 자원의 scroll owner는 `WorkbenchTabs`의 해당 `TabsContent`다. Page와 tutorial은 내용만 전달하며
`height: 100%`인 내부 scroll wrapper를 추가하지 않는다. 긴 node 목록은 이 본문 안에서만 스크롤하고
탭 root/navigation/content frame은 `overflow: clip`으로 포커스에 의한 숨은 scroll을 막는다.
탭 전환의 focus 복원은 `preventScroll`을 사용한다. 방문한 탭은 mount 상태를 유지해 목록 scroll 위치를 보존한다.
Preferences modal은 `width: min(88vw, 980px × scale)`, `height: min(82dvh, 680px × scale)`를 사용한다.
크기 변경 시 shell의 width/height만 따로 transition하지 않으며 내부 control과 같은 시점에 반영한다.
Header/footer는 고정하고 body는 overflow hidden이다. 좌측 검색 아래 카테고리 목록과 우측 상세
content는 별도로 scroll하며, 우측 제목은 고정한다. Sidebar 폭은 `224px × scale`, control column은
`200px × scale`, 숫자 입력은 `104px × scale`(직접 지정 배율은 `78px × scale`)다.
설정 행은 label/description과 control column으로 나눈다. 480px 이하의 상세 폭에서는 label과 가변 control 열을 유지하고 긴 설명만 자연스럽게 줄바꿈한다.
768px 미만 또는 기존 낮은 모바일 landscape 조건에서는 카테고리 목록 → 상세 → 목록 복귀로 전환한다.
Mobile은 기존 IDE 설정 page 진입점을 유지한다. Native accordion은 모바일에서 첫 section을 열고 나머지는 접으며, desktop은 초기 전체 열림이다. 검색 일치 section은 자동으로 열고 사용자는 직접 접기/펼치기할 수 있다.

### Mobile 작업 영역 우선

Phone portrait와 `<=932px × <=536px` landscape는 동일한 compact presentation을 사용한다.
기본 Auto에서 상단은 41px(40px 헤더 + 경계선), 하단 navigation은 48px + safe-area다.
하단 탭은 동일한 grid 폭과 아이콘/짧은 label을 함께 사용하며 긴 label은 말줄임한다.
Results 상태 dot은 아이콘 옆에 겹쳐 배치하여 다른 탭과 아이콘 중심이 달라지지 않게 한다.
각 버튼의 accessible name, 선택 상태, title은 유지하고 열린 menu/sheet 안에서는 설명 label을 제공한다.
기존 접근성 `forceLabels`는 별도 `data-ui-force-labels`로 전달해 Workspace·하단 탭·실행 버튼의
label 표시와 넉넉한 탐색 행을 보장하며, 일반 sidebar label 설정이 mobile 탐색 표현을 덮지 않는다.
사용자가 큰 control을 선택하면 해당 token의 크기를 존중한다.

상단에는 simulation 제목 한 줄을 남긴다. Chat의 중복 세션 header는 mobile에서 숨기며 이름 변경·삭제는
Workspace에서 제공한다. Desktop에서 시작한 편집/삭제 또는 오류가 있으면 header를 계속 표시한다.
Chat composer는 기본 36px, padding 6px/10px이며 입력 안내는 기존 accessible label을 재사용한다.
본문 입력은 최소 16px를 유지하고 내용에 따라 최대 `min(132px, visualViewport 높이의 25%)`까지 늘어난 뒤 입력창 안에서 scroll한다.
메시지 row는 양쪽 avatar column을 예약한 grid다. 긴 URL은 줄바꿈하고 code/table만 내부 가로 스크롤한다.
CSS 최소 높이와 line box가 최대값보다 크면 실제 한 줄을 담을 수 있는 크기를 우선한다.
회전·viewport resize 시 입력창 높이를 다시 측정하며, 가로 모드에서도 공통 CardContent의 desktop padding을 제거한다.

Results footer는 `WorkbenchRunControls`가 표현을 소유한다. 작업 로그·중단·자동 실행·실행 방식 메뉴를
한 줄의 아이콘 control로 묶으며 기본 높이는 약 43px다. 실행 준비 완료 문구는 숨기고 실행을 막는 이유는
텍스트로 유지해 disabled Run의 `aria-describedby`와 연결한다. 로그 본문은 기존 sheet에서만 열린다.
VTK toolbar는 공통 compact spacing과 기본 34px 카메라 action을 사용한다.
필드·timestep 데이터 선택과 추가 도구 disclosure를 유지하며 두 compact 행의 남은 공간을 canvas에 배정한다.
모바일에서도 재생 모달을 열 수 있고, 제한된 player 조작부 스크롤과 가변 timeline 열을 사용한다. 컬러바 옆 설정은 가시 viewport에 맞춘 portal로 표시한다.
Mobile에서도 Chat 이외의 탭에 floating chat trigger/popup을 표시한다. 최초 spotlight 안내는 Desktop 전용이다. PC·모바일 모두 드래그 중 하단 중앙 휴지통에 놓으면 현재 페이지에서 플로팅 버튼을 숨긴다.

## 사용자 흐름과 실패 처리

1. 설정은 IDE 전용이다. Desktop은 Workbench 설정 버튼, Mobile은 IDE 설정 탭에서 진입한다. 공개 사이트 header에는 Desktop/Mobile 모두 설정 버튼을 표시하지 않는다.
2. 좌측의 일반·모양·레이아웃·키보드 및 마우스·알림·접근성·고급 navigation에서 선택하면 우측 상세만 교체한다. Desktop 기본 선택은 일반이며 Mobile은 목록에서 시작한다.
3. 한·영 label/description, canonical key, section/category와 keyword로 navigation을 필터링한다. 관련 카테고리에 들어가면 일치하는 행/section을 강조하고 상세 scroll 안으로 가져온다. 검색 결과가 없으면 빈 상태와 검색 지우기를 제공한다. 검색을 지우면 선택한 카테고리로 돌아간다. 상세 진입은 제목으로, 목록 복귀는 선택한 navigation item으로 포커스를 옮긴다.
4. 변경은 공유 snapshot과 DOM token에 즉시 반영하고 기존 key에 저장한다. Numeric field의 미완성 입력은 local form state이며 blur/Enter 때 범위가 맞으면 반영한다.
5. 탭 전환·창과 표시·분석 도구 선택으로 나눈 단축키를 편집한다. 이미 배정된 키는 충돌을 표시하며 기존 binding을 유지한다. 개별 해제, 전체 켜기/끄기와 기본값 복원을 제공한다. 실행 범위는 아래 편의 단축키를 따른다.
6. Export는 `format=pfm-ui-preferences`, `version=2`, `language`, `ui`, `keyboardShortcutsEnabled`, `shortcutBindings`만 JSON으로 만든다.
7. Import는 version 1(기존 탭 4개)과 version 2(전체 15개)를 지원하며 기존 파일에는 새 action 기본값을 보완한다. 최대 32 KiB, JSON 구조, 정확한 허용 필드, 모든 enum/범위와 단축키 중복을 검증한다. 실패 시 기존 설정을 유지하고 오류를 표시한다. 성공 후 한 번에 UI/shortcut을 반영하고 기존 language setter를 호출한다.
8. UI reset 확인 후 UI 설정, 단축키, 언어만 기본값으로 복원한다. `localStorage.clear`, IndexedDB 삭제, draft/인증/resource 삭제는 수행하지 않는다.

## 제외한 설정

기존 URL/resource 복원과 충돌할 시작 화면, confirmation 생략, 없는 breadcrumb/탭 닫기 시스템,
Sidebar 좌우 반전, IDE preset, background job sound/highlight, Web Push, FPS 및 실체 없는 experimental 기능은 제공하지 않는다.
Success/Warning은 기존 Toast 계약에 별도 종류가 없으므로 임의 분류하지 않고 일반/오류 두 종류만 제공한다.
Data Color Map과 viewer rendering/cache 설정은 UI Preference 파일과 reset의 대상이 아니다.

## 검증 경계

`tests/UIPreferences.test.tsx`는 legacy migration, malformed fallback, allowlist transfer, reset 보존,
storage 실패, 여섯 viewport의 Auto/minimum control 계산, rem/글자/아이콘/간격/반경의 비례 관계,
극단적인 수동 축소 시 글꼴 하한, scale/density 독립성, mobile token,
카테고리 교체/search highlight/목록 복귀, 공유 state와 remount 복원, OS와 무관한 라이트 기본값, IDE 전용 system/dark 적용,
공개 페이지 이동 시 라이트 전환과 Desktop/Mobile 동일 정책을 검증한다. JSDOM은 실제 layout·pointer positioning을
검증하지 못하므로 실제 브라우저의 viewport별 시각 검증을 대체하지 않는다.

아래 2026-09-06 수치는 현재 density 변경 이전의 역사적 검증 기록이다. 2026-09-07 검증은 [반응형 UI 명세](responsive-ui.md)의 실제 VTK/분석 Worker fixture와 11개 viewport를 기준으로 한다.

2026-09-06 Chrome에서는 실제 `PfmWorkbenchLayout`, `WorkbenchTabs`, Preferences component를 사용하는
별도의 UI 검증 화면으로 1280×720, 1366×768, 1440×900, 1920×1080, 2560×1440와 Mobile 390×844를 확인했다.
검증 화면은 중앙에 데이터 없는 placeholder를 사용하므로 인증된 실험·VTK dataset의 end-to-end 검증은 아니다.
모달 viewport 경계, 가로 overflow 없음, 우측 상세 scroll, 검색/filter/highlight, 닫기와 Mobile 목록 복귀를 확인했다.
비례 축소 수정의 검증 기록과 100%/90% 비교는 로컬 `.tmp/proportional-ui-qa/`에 남긴다.
1280×720에서는 모달 약 862×590px/control 176×35.2px/중앙 폭 982px,
1366×768에서는 모달 882×612px/control 180×36px/중앙 폭 1061px였다.
같은 1920×1080 viewport에서 UI로 100% → 90%를 지정해 modal, select, 숫자 입력, tab,
일반·작은·큰·아이콘 버튼의 양축 크기와 글자/padding 비율을 비교한다.
검색 아이콘과 입력 텍스트 사이 여백, 모바일 44px 조작 영역도 검증한다.

2026-09-06 Mobile workspace 검증은 Chrome의 실제 `PfmWorkbenchLayout`, `WorkbenchTabs`, `ChatPanel`,
`WorkbenchRunControls`, `JobLogConsolePanel`, `VisualizationWorkbenchView`, `VtkViewerToolbar`를 조립한
UI 화면에서 수행했다. 채팅은 mock message/callback, 시각화 canvas와 도구의 데이터는 placeholder를 사용했다.
인증된 작업 실행, 실서버 LLM 응답, 실제 VTK dataset의 end-to-end 검증은 아니다.

| Viewport | Chat 본문 높이 | 시각화 자리 높이 | Results footer 높이 |
| --- | --- | --- | --- |
| 360×800 | 654px | 553px | 53px |
| 390×844 | 698px | 597px | 53px |
| 430×932 | 786px | 685px | 53px |
| 844×390 | 244px | 191px | 53px |
| 390×500 | 354px | 253px | 53px |

390×500은 화면 높이가 줄었을 때의 layout 확인이며 실기기 키보드 검증을 대신하지 않는다.
1280×720, 1366×768, 1920×1080도 함께 확인했다. 문서 가로/세로 overflow 없음,
동일 탭·아이콘 크기, 44px mobile action, 메시지 전송·긴 입력 내부 scroll, 로그 sheet 열기/닫기,
viewer 도구 접기/복원, 실행 방식 메뉴, 실행 차단 이유와 disabled Run, 강제 label 표시 복원을 확인했다.
기록은 로컬 `.tmp/mobile-workspace-qa/`의 screenshot과 `geometry.json`에 남긴다.
