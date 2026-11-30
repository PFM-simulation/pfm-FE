# 시뮬레이션 반응형 UI와 정보 밀도

Lab Meeting 외부 파일 업로드는 768px 이상 화면에서 현재 폴더의 파일 목록 영역을 드롭 대상으로 사용한다. 한 파일과 대상 폴더 안내를 표시하고 파일 진입 시 파란 배경·안쪽 테두리로 강조한다. 768px 미만 모바일에서는 이 안내와 외부 드롭을 활성화하지 않으며 기존 파일 선택 버튼을 유지한다. 양 화면의 업로드 검증·인증·서버 계약은 같다.

`VTK 업로드` 탭은 PC 상단 workbench 탭과 모바일 bottom navigation에 모두 나타난다. 두 화면에서 로컬 파일·폴더 선택, 필드·성분 선택, 프레임 탐색·재생을 제공한다. 선택한 파일은 브라우저에서만 읽으며 서버로 전송하지 않는다. [로컬 결과 열기](local-vtk-import.md)의 공통 동작을 따른다.

Lab Meeting 파일 이동 손잡이는 PC 마우스와 모바일 터치 포인터로 드래그한다. 드래그 중 화면 하단에 스크롤 가능한 전체 폴더 대상 목록을 열어 현재 화면에 없는 폴더에도 드롭할 수 있다. 유효한 대상은 강조하며, 폴더 밖에 놓으면 이동하지 않는다. 손잡이는 독립된 터치 영역이라 파일 행의 일반 스크롤을 유지하고, 키보드 활성화에는 같은 대상 선택 목록을 제공한다.

Lab Meeting 탐색기는 PC에서 폴더 사이드바와 카드 그리드를, 모바일에서 한 열 카드와 상단 breadcrumb를 사용한다. 폴더·파일 업로드·원본 다운로드·PDF 내용 확인은 양쪽 화면에 동일하게 제공한다. 선택한 폴더 안의 `현재 디렉토리에 폴더 추가` 버튼은 삭제와 업로드 사이에 표시하며 모바일에서는 작업 버튼이 줄바꿈된다. 관리자용 폴더·파일 삭제와 확인 대화상자도 양쪽 화면에서 사용할 수 있다. 모바일 파일 행의 작업 버튼은 줄바꿈한다. 미리보기는 PC·모바일 모두 `새 창에서 보기`로 별도 창/탭을 열어 viewport 전체를 채우는 어두운 발표 화면에서 PDF 한 페이지를 표시한다. 원래 목록에는 미리보기 모달을 표시하지 않는다. 새 창 헤더는 자동으로 숨으며 모바일 터치로 다시 열 수 있다. 사이트 헤더·푸터·맨 위로 버튼은 숨기고 PC 방향키·모바일 좌우 스와이프로 페이지를 넘긴다. 브라우저 Fullscreen API를 사용할 수 있으면 새 창의 `전체 화면` 버튼으로 브라우저 UI를 숨긴다. 모바일에서 창 대신 탭이 열리는지는 브라우저가 결정한다.

2026-10-12 피드백 이슈 화면: Desktop과 Mobile은 폴더·조성별 게시판 선택 없이 모든
접근 가능한 form의 이슈를 한 목록에 표시하고 Open/Closed 버튼·새 이슈 action을 사용한다. Desktop은 넓은
행 목록, Mobile은 한 열 카드형 행과 줄바꿈되는 작업 버튼을 사용한다. 제목과 본문 요약은
긴 문자열에서도 화면 폭을 넘지 않고, 상태·글쓰기 버튼은 최소 40px 높이를 유지한다.
목록 행과 상세에서는 제목 왼쪽, 상태 변경 버튼 오른쪽을 기본으로 배치한다. 좁은 화면에서는
버튼이 제목 아래 오른쪽으로 내려가며 문구와 40px 이상 터치 높이를 유지한다.
긴급 버튼은 새 글 편집기의 PC·모바일 공통 40px 이상 터치 영역이며 선택 상태를 붉게 표시한다. 긴급 이슈는 두 화면 모두 Open 목록 최상단의 연한 붉은 배경·붉은 왼쪽 테두리·긴급 배지로 표시하고 상세 제목 영역도 붉게 강조한다.
Workbench와 실험 대시보드의 피드백 게시판은 PC·모바일 공통 Dialog로 표시한다. 폭은 화면 좌우 12px 여백 내 최대 72rem, 최대 높이는 화면 높이에서 2rem을 뺀 값으로 제한하며 내용은 내부 스크롤한다. 기존 화면·URL·방문 기록을 유지하고 닫기 후 실행 버튼으로 포커스를 복원한다. 모바일 더보기 메뉴에서 열 때는 메뉴의 포커스 복원 후 모달을 연다. 외부 클릭은 닫기를 실행하지 않으며 글·댓글 편집은 기존 중첩 모달을 사용한다.

2026-09-18 구현, 2026-09-19 디자인 수정: Desktop/Mobile 모두 시작 요청·검토·활성 Job 동안 시작 버튼과 실행 메뉴를 숨긴다. 플로팅 채팅은 Mobile에서도 Chat 이외 탭에 표시한다. 드래그 중 하단 중앙에 60px 차콜 회색 반투명 원과 22px 흰색 휴지통 아이콘을 표시한다. 68px 판정 영역은 고정하고 하단 safe area와 32px 여백을 반영한다. 하단 176px에는 옅은 그라데이션을 표시한다. 대상 진입 시 원을 1.1배 확대하고 밝은 링으로 강조하며, 드래그 중인 버튼은 축소·반투명 처리해 드롭 가능 상태를 전달한다. 안내 문구는 접근성 이름으로만 제공한다. 140–180ms 전환은 reduced-motion에서 비활성화한다. 휴지통 드롭은 현재 페이지에서 버튼과 열린 popup을 숨기고 일반 Chat 탭은 유지한다.

참고: [Pixel 버블 제거 패턴](https://support.google.com/pixelphone/answer/17126710?hl=en)의 하단 드롭 대상과 [Pencil & Paper 드래그 UX](https://www.pencilandpaper.io/articles/ux-pattern-drag-and-drop)의 활성 대상 피드백을 적용했다. 색상·치수·타이밍은 프로젝트 디자인 결정이며 해당 문서의 지정값이 아니다. 표현은 `components/simulation/workbench/FloatingChatPopup.module.css`가 소유하고 드롭 판정은 기존 hook에 유지한다.

## 범위와 규칙

공통 destructive 오류는 Desktop과 Mobile 모두 전역 우측 하단 오류 모달 viewport에서 표시한다. Desktop은 최대 24rem 폭, Mobile은 좌우 12px의 가변 폭을 사용하고 하단 safe-area를 더한다. 서로 다른 오류는 세로로 쌓고 viewport 높이의 70% 안에서 스크롤하며, 모달별 닫기 control은 터치 영역 44px을 유지한다. 입력 필드 오류와 warning/info는 수정 문맥을 잃지 않도록 인라인에 남긴다.

### 플로팅 버튼 액션 스타일 (2026-09-19)

PC·모바일 모두 그림자를 사용하지 않는다. Material FAB의 hover/pressed/focus 상태 구분을 참고해 흰색 state layer를 hover 8%, 누름·키보드 포커스 12%, 드래그 16%로 적용한다. 이 수치는 프로젝트 선택값이다. hover는 정밀 포인터에서만 적용하고 열린 상태는 8% 표시를 유지한다. 누를 때 아이콘만 92%로 축소해 최소 44px 버튼 영역과 드래그 좌표는 고정한다. 드래그 중에는 grabbing 커서를 사용하며 휴지통 진입 피드백이 우선한다. 키보드 포커스는 그림자 대신 3px 외곽선을 사용한다. 상태 전환은 120–140ms이며 reduced-motion에서는 전환과 누름 축소를 제거한다. 공통 Button의 기본 hover 배경을 해제해 전용 상태 레이어와 충돌하지 않게 한다.

참고: [Material FAB](https://m2.material.io/components/buttons-floating-action-button), [W3C Focus Visible](https://www.w3.org/WAI/WCAG21/Understanding/focus-visible).

2026-09-07 작업은 컨트롤러/라우트/UI 경계 작업, 레이아웃 리팩터링과 문서화다. 전역·아키텍처·코드 스타일·문서화 규칙을 적용한다. 공통 primitive → 레이아웃 → 기능별 표현 순서로 변경하며 API/인증/파라미터 검증, VTK 데이터 처리·렌더러 lifecycle은 변경하지 않는다. `/simulation2` 설정은 홍보 페이지에 전파하지 않는다. 최초 구현은 배포 없이 진행했으며, 후속 사용자 요청에 따라 회귀 점검 후 새 브랜치 → dev PR → main PR 순으로 배포한다.

홈 논문 팝업은 Desktop과 Mobile/Tablet 모두 [Latest Research 카드](home-research-card.md)로 제공한다. `/cmsl20043` 관리자는 768px 미만에서 Desktop 탭을 축소하지 않고, header의 독립된 icon navigation button과 modal tab chooser로 별도 조립한다. 현재 작업명과 관리자 이름만 header에 표시하고 새로고침은 icon-only control로 제공한다. 모달의 3×3 button grid는 icon과 짧은 이름, pressed/focus state를 유지하며 선택하면 닫힌다. 이 grid는 header의 독립 UI이므로 `TabsList` context를 사용하지 않고, 선택만 부모의 URL-backed tab state로 전달한다. 768px 이상에서는 기존 텍스트 탭과 header를 유지한다. 논문 팝업 관리도 Mobile에서 목록·PDF 첫 페이지 변환·미리보기·저장·수정·삭제를 모두 제공한다. 목록 action은 mobile icon-only, 640px 이상 text button으로 전환한다. 모바일 노드 모니터링의 실시간 노드·CPU 사용량 노드·노드별 필수 여유 코어는 하나의 3열 summary card에 표시하고 확인 시각도 그 아래 한 번만 표시한다. 관리자 overview의 모바일은 상단 header icon-only 새로고침만 제공하고 본문 요약 카드의 텍스트 새로고침은 렌더하지 않는다. Desktop의 세 metric card와 node table은 유지한다. 관리자와 관리자에서 여는 CMS 자산·피드백 목록은 mobile에서 제목·상태 같은 최소 요약과 36px icon-only 더보기 control만 먼저 보인다. 닫힌 항목은 배경·모서리·개별 카드 테두리 없이 항목 아래의 수평선으로 구분한다. CMS 자산을 제외한 더보기는 원본 항목 바로 아래에 붙는 detail/action 카드로 열며, CMS 자산은 기존 inline detail을 유지한다. Desktop table/card는 유지하며 항목의 조회·선택·승인·수정·삭제·파일 선택 동작은 펼친 영역의 기존 intent로 그대로 연결한다.
홈 Desktop 카드는 폭 460px·높이 540px(낮은 화면은 가용 높이로 제한), 기본 위치 (20,80), header drag와 viewport clamp를 사용한다. Mobile/Tablet은 좌우 12px·상단 72px와 safe area 여백의 상단 카드로 별도 grid·작은 썸네일·44px controls를 사용하고 drag를 제거한다. 관리자 PDF 미리보기의 240px 표현은 유지한다. 관리자 Simulation 상세은 콘텐츠 양과 무관하게 Mobile에서 `calc(100dvh - 1rem)`, 640px 이상에서 `92dvh` 높이를 유지하고 내부 body만 세로 스크롤한다. 모든 viewport에서 `Overview | Jobs | Results & Visualization` tab을 공유하고, 선택 Result는 `Summary | Fields & Files | Visualization` 하위 tab을 사용한다. 좁은 화면에서는 각 tab list만 내부 가로 스크롤한다. VTK 영역은 실행 탭의 `VisualizationWorkbenchView`와 `ResultWorkspace`를 그대로 사용하며 dialog 가용 높이에 맞춘 최소 높이, container를 채우는 canvas, 같은 toolbar/status bar를 Desktop/Tablet/Mobile에서 유지한다.

## 1. 기존 구조 조사와 핵심 문제

### 관리자 Result Visualization Chrome 검증 (2026-09-28)

관리자 현재 조성·설정 및 Job 제출/최종 설정은 Desktop/Mobile 공통 Markdown 프로필이다. 미리보기에서 JSON 요청 body는 표시하지 않는다. Job 실행 입력은 `JobInputPreview`로 실제 `AA_PFM_input.TXT`를 표시하며, 기존 원문 전체보기·다운로드와 준비/오류 상태를 재사용한다. 같은 Chrome runner가 5개 viewport에서 프로필의 literal 표시, 제출/최종 값 분리, TXT 로딩 및 내부 JSON 미노출을 확인한다.

기존 공용 workspace 연결에는 tools portal이 빠져 있어 분석 도구가 canvas 앞의 flex 공간을 차지했다. 설치된 Chrome 153.0.8010.54에서 1366×768 canvas 높이가 **0px**임을 재현했다. Canvas와 tools를 grid의 별도 영역으로 분리하고 `preferExternalVisualizationTools`/tools portal을 연결했다. 1024px 미만은 도구 버튼으로 여는 overlay를 사용하며 viewer는 그대로 유지한다. Mobile의 중첩 카드 padding도 줄였다.

`node tests/browser/admin-visualization.cjs`는 실제 Admin 상세 dialog, Result panel, production VTK renderer와 adapter를 사용한다. HTTP는 결정적인 로컬 VTR fixture로 대체하며 운영 서버나 실제 사용자 결과에 대한 검증은 아니다. 설치된 Google Chrome headless/SwiftShader 환경에서 아래 canvas 크기와 실제 색상 픽셀, timestep 0→1 전환, panel 열기·닫기 및 독립 스크롤, 가로 overflow 부재, tab 재진입을 검사한다. Desktop fullscreen도 확인한다. 스크린샷은 실행 시 출력되는 임시 디렉터리에 저장한다.

| Viewport | 렌더된 canvas 크기 (CSS px, 반올림) |
| --- | --- |
| 1366×768 | 909×387 |
| 320×844 | 259×501 |
| 390×844 | 329×501 |
| 768×1024 | 631×561 |
| 844×390 | 707×287 |

Home의 Recent Achievements 제목과 `View All Publications` 버튼은 768px 미만에서 세로로
배치하고 버튼을 제목 아래 좌측에 정렬한다. 간격은 16px이며, 768px 이상은 기존 가로 배치를 유지한다.

Introduction 연구 캔버스의 `InfiniteMenu` 오버레이는 768px 미만에서 제목과 `LEARN MORE`
버튼만 표시한다. 설명·장식선·설명 카드 배경/테두리/패딩을 숨기고 상단 24px에 최대 90% 폭으로
배치한다. 제목은 24px이며 버튼은 최소 높이 44px다. 버튼만 pointer 입력을 받고 나머지 오버레이는
캔버스 조작을 통과시킨다. 768px 이상 상세 설명 카드와 캔버스 밖 연구 목록은 유지한다.

모바일 연구 캔버스의 바깥 `menuFrame` 높이는 `50dvh`(미지원 브라우저는 `50vh`)로 화면의
절반을 사용한다. 캔버스 밖에서 페이지를 스크롤할 공간을 확보하며, 768px 이상 높이는 기존 600px다.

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

모바일에서도 실제 재생 모달을 열 수 있다. timeline/action은 가변 grid, 조작부는 제한된 내부 스크롤, 남은 영역은 VTK에 배정한다. 재생 배속은 0.1~3배를 직접 입력하며 기본 1배는 기존 초당 2 timestep과 같다. 검증 fixture에서 캔버스는 모든 지정 viewport에서 전체 높이의 40% 이상을 확보한다. 이는 운영 데이터/사용자 배율 전체에 대한 최솟값 보장은 아니다.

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

Introduction 영상 카드는 Desktop/Mobile 모두 50dvh 간격으로 배치한다. 한 카드가 중앙에 있을 때 앞뒤 카드가 보이지 않는다. 영상은 음소거 자동 반복 재생하며 스크롤은 자유롭게 동작한다. [재생 규칙](public-motion.md#introduction-시뮬레이션-영상의-자동-반복-재생).

공통 `components/ui/select.tsx`의 SelectTrigger는 여백 토큰이 없는 홍보 페이지에서도 좌우 12px·상하 8px 기본 패딩을 제공한다. 모바일의 선택 텍스트가 테두리에 붙지 않으며, 기존 UI 설정 토큰이나 호출부의 명시적 패딩이 있으면 해당 값을 유지한다.

AI 채팅 workbench의 모바일 상단 navigation은 기존보다 8px 높게 표시한다. 높이는 `--header-height + 9px`(기본 토큰 40px일 때 49px)이며 기존 모바일 세로/낮은 가로 화면 breakpoint에만 적용한다. Desktop 상단 navigation과 모바일 하단 탭 높이는 유지한다.

컴퓨팅 자원 탭의 모바일 노드 목록은 항목 사이에 1px `--pfm-border-strong` 수평 구분선을 표시한다. 마지막 항목 아래에는 선을 추가하지 않으며 Desktop 표는 유지한다. 부모의 `divide-y-0`가 항목 테두리를 지우던 충돌을 제거한다.

AI 채팅 모바일의 상하단 navigation·실행/중단·작업공간·새로고침은 아이콘 중심으로 표시한다.
하단 탭은 텍스트를 숨기고 aria-label을 유지한다. 모바일에서 forceLabels/sidebarLabels의 시각적
강제 표시는 적용하지 않으며 저장된 설정과 Desktop 표시값은 유지한다. 공통 아이콘 버튼은
최소 44px 영역과 8px 패딩을 사용하고 실행 footer는 8px 간격·좌우 12px 여백을 둔다.
모바일 GlobalUITooltip은 비활성화하여 터치/포커스 후 버튼 이름 팝업을 표시하지 않는다.
본문·데이터·폼 항목·오류 및 확인 안내는 필요한 텍스트를 유지한다.

실행 탭 모바일 도구 1열은 기존 순서와 배치를 유지하며 필드·렌더링 방식·분할 보기 선택은
아이콘 버튼으로 `MobileViewerChoice` 모달을 연다. 모달의 명시적 옵션 버튼으로 선택하며
사용자 정의 필드 입력·검증은 같은 모달에 유지한다. 사용할 수 없는 분할 옵션은 비활성화한다.
2열 타임스텝 도구는 상태·직접 입력/적용·이전·다음의 단일 grid 행이며 가로 스크롤과 줄바꿈이 없다.
버튼은 44px와 8px 패딩을 유지하고 긴 현재 단계 표시는 말줄임한다. 직접 입력의 전체 값은
기존 입력창에서 편집한다. 터치 확장 영역은 버튼 안으로 제한하여 인접 조작이나 행 밖을 침범하지 않는다.
Desktop의 드롭다운·타임라인 배치는 유지한다.

실행 탭 모바일에서는 뷰어 하단의 타임스텝·Result ID·캐시·저장소·렌더링 통계 줄을 렌더링하지 않는다. 상태 portal의 빈 높이도 제거한다. 준비 중/실패 안내와 직접 타임스텝 입력 오류는 유지하며 입력 오류는 도구 행 아래에 표시한다. Desktop 상태 줄은 유지한다.

모바일 시각화 컬러바는 VTK native renderer에서 하단 가로형으로 그린다. 너비는 기존의 66%인 66~171.6px이며 1px 검정 테두리를 표시한다.
색상 막대와 제목 영역은 30px 기준이며 좌측 36px, 하단 눈금/제목 여백과 우측 설정 버튼 공간을
예약한다. 최소·중간·최대값 3개를 표시하고, 눈금은 막대 위·필드명은 아래에 분리한다.
모바일 기본 글자 설정은 10px이며 기존 raster scale 보정을 사용한다. 긴 필드명은 26자 범위로
말줄임하고 접근성 이름에는 전체 값을 유지한다. 모바일은 하단 고정 배치이며 이동/크기 조절
핸들을 표시하지 않는다. 글자/색상 설정은 별도 모바일 상태로 유지해 Desktop의 우측 세로 컬러바,
11개 눈금, 위치·크기·글자 설정에 영향을 주지 않는다. 컬러맵과 적용 범위는 기존 데이터와 공유한다.
따라서 모바일 결과 뷰어에도 Desktop과 동일한 ParaView 6.2 `Fast` 기본 컬러맵과 Lab 보간을 적용한다.

모바일 시각화 물리시간 배지는 라벨 없이 시간 값과 확인된 단위만 표시한다. 단위가 없으면 숫자만, metadata가 없으면 `-`를 표시한다. 글자는 10px, 패딩은 좌우 6px·상하 4px로 축소하며 접근성 이름에는 물리시간 의미를 유지한다. Desktop 배지는 유지한다.

모바일 좌표축 SVG는 52×52px, 내부 패딩 2px, 시간 배지와의 간격 6px로 표시한다. Desktop 좌표축은 기존 76×76px와 패딩을 유지한다.
모바일 VTK 화면도 Desktop과 같은 기본 카메라 방향을 사용한다. XZ 시점에서는 `X+`가 오른쪽을 향하고, Reset과 2D 잠금 재고정 뒤에도 이 방향을 유지한다.

모바일 시각화 도구 1열 버튼은 36×36px, 아이콘 16px, 패딩 8px로 축소한다. 재생 trigger는 텍스트를 숨기고 접근성 이름을 유지한다. 2열과 Desktop 크기는 유지한다.

모바일 시각화에도 회전·이동·평면 회전 도구를 표시한다. 우측 상단 40px 위치에 32px 아이콘 버튼과 6px 내부 패딩을 사용하여 축/시간 표시와 분리한다. 선택 모드는 한 손가락 및 펜 입력에 적용하고 2D 잠금 중 회전은 비활성화한다. 기존 두/세 손가락 제스처와 Desktop 배치는 유지한다.

모바일 카메라 모드 도구의 후속 크기 조정: 버튼은 24×24px, 아이콘 14px, 내부 패딩 4px이며 컨테이너는 우측·상단 4px에 배치한다. Desktop은 기존 값을 유지한다.

모바일 실행 도구 두 행의 후속 축소: 1열 버튼 32×28px, 2열 버튼 36×28px, 패딩 6px로 표시한다. 2열 직접 입력도 높이 28px로 맞춘다. 모든 toolbar 버튼의 추가 터치 확장 영역은 버튼 안으로 제한한다. 1열 고급 도구는 행에 펼치지 않고 선택 모달로 열어, 기본/고급 상태 모두 가로 스크롤 없이 유지한다. Desktop의 인라인 고급 도구는 유지한다.

모바일 실행 도구 2열의 직접 타임스텝 입력은 12px 글자, 버튼 아이콘은 14×14px로 표시한다. 버튼 크기·패딩과 Desktop 표시는 유지한다.

모바일 컬러바 설정 trigger는 28×28px, 아이콘 14px, 패딩 6px로 축소한다. 설정 패널의 동작과 Desktop 크기는 유지한다.


## 시각화 요청 조절과 다운로드 오류 처리 (2026-09-19)

PC·모바일 공통 manifest 공유·동시성·대기열·재시도 예산, CSV snapshot 복구와 검증 한계는 [요청 조절 명세](visualization-resilience.md)를 따른다. `lib/api/visualizationManifestRequests.ts`가 탭 단위 manifest 요청과 세션별 구독을 소유하고 기존 UI hook은 선택과 표시 상태를 소유한다.


## 시각화 증분 갱신 적용 (2026-09-20)

PC·모바일은 같은 이벤트 병합·요청 예산·세션 격리를 사용한다. 모바일은 현재 timestep의 시간만 재검증하며 새 물리시간 축을 추가하지 않는다. 갱신 중 이전 값을 유지하고 stale 값은 별표와 설명으로 구분한다.

기존 전체 catalog 자동 캐싱·24개 선행 로딩 설명은 현재 기준 최대 4개 이웃 정책으로 대체한다. 24개 window는 보존 범위다. 상세 계약 한계와 검증은 [구현 결과](visualization-incremental-update-plan.md#구현-결과-2026-09-20)를 따른다.

## 공통 시각화 로딩 (2026-09-21)

모바일 화면 재설계 없이 PC·모바일 공통 준비/cache 계층에 선택 출력 조기 로딩과 조회 실패 시 화면 보존을 적용했다. 1366×768과 390×844의 실제 VTK/WebGL fixture에서 전체 catalog 완료 이전 렌더와 후속 page 실패 시 화면 유지를 확인했다. [측정값과 한계](visualization-early-load.md).

## 피드백 창 축소와 이동 (2026-11-03)

PC·모바일 피드백 게시판은 배경 음영 없이 기본 최대 36rem 폭, 보이는 화면 절반 높이로 표시한다. 좁은 화면의 폭은 좌우 12px 여백을 제외한 크기를 사용하고 본문을 내부 스크롤한다. 44px 이상 상단 손잡이로 이동하며 오른쪽 아래 44×44px 손잡이로 수동 크기를 조절한다. 두 손잡이는 마우스·터치·방향키를 지원한다. 크기 조절은 280×240px 이상을 기준으로 화면 경계까지 허용하며, 화면이 더 작으면 화면 크기를 우선한다. viewport 변화 시 크기와 위치를 보정하고 재진입 시 작은 기본 크기로 중앙 배치한다. 기존 포커스·중첩 편집기 동작과 상세 검증은 [게시판 명세](research-feedback-board.md)를 따른다.

공유 게시판 카드는 PC와 모바일 모두 Lab Meeting 제목 아래, 일반 폴더 탐색기 위에 전체 너비로 배치한다. 모바일은 설명을 줄바꿈하고 기존 터치 파일 선택·미리보기 창·뒤로 가기를 유지한다. 아이콘·화살표는 장식으로 제외하며 전체 카드가 키보드/터치 진입 버튼이다.

## 랩미팅 파일 행의 좁은 화면 배치 (2026-11-23)

파일 목록은 viewport가 아닌 실제 목록 컨테이너 폭을 기준으로 배치한다. 기본은 이동 핸들·아이콘·최소 너비 0의 파일 정보 3열이며 작업 버튼은 다음 행으로 내려가 줄바꿈한다. 목록 폭 46rem 이상에서만 작업 버튼을 네 번째 열로 배치한다. 긴 파일명은 말줄임과 원문 title을 유지하고 날짜·크기는 정상 줄바꿈한다. 사이드바는 1024px 이상에서만 표시한다. 320/390/640/760/768/820/1024/1280/1440px 및 다시 확대하는 브라우저 검사로 파일 정보 최소 폭, 버튼 영역·행 겹침·가로 넘침 없음을 확인한다.
