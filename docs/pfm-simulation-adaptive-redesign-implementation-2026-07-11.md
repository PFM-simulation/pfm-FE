# PFM Simulation 적응형 UI 리디자인 구현 기록

- 기준일: 2026-07-11
- 대상: `/simulation2`
- 작업 유형: Presentation/UI 경계 리팩토링, 반응형 레이아웃, 문서화, 브라우저 검증
- 디자인 방향: Calm Scientific Workbench

## 범위와 경계

이번 변경은 PFM Simulation의 정보 위계, surface, navigation, touch target, viewport별 reflow만 다룬다. Simulation/job/result API DTO, workflow callback, polling/WebSocket, VTK timestep/cache 의미와 인증 계약은 변경하지 않았다. UI component는 새 endpoint를 조립하거나 backend 상태를 추론하지 않는다.

## 구현 결과

### Foundation과 shell

- 전역에 namespaced 선언된 `--pfm-*` semantic token을 PFM workbench와 공유 Node presentation에서만 참조해 primary, surface, border, text, status, radius, shadow를 통일했다. Pretendard 적용 자체는 workbench shell에 scoped했다.
- PFM route에는 compact header를 적용하고 footer와 scroll-to-top button을 제거해 하나의 workbench surface가 viewport를 사용하게 했다.
- 주요 명령 `Run`은 command bar에 유지하고 refresh/bug report는 phone과 짧은 landscape에서 하나의 overflow menu로 정리했다.
- coarse pointer의 workspace action, tab, drawer close, session action, VTK tool control은 최소 44px hit target을 사용한다. Split separator는 10px 시각선 주위 pseudo hit area를 포함해 44px pointer target을 제공한다.

### 화면 비율별 navigation

| Viewport | Navigation | 주요 적응 |
| --- | --- | --- |
| iPhone 12 portrait `390x844` | 52px 하단 tab bar | Chat composer 유지, KPI/Result card reflow, 좌우 panel은 Sheet |
| iPhone 12 landscape `844x390` | 52px 좌측 icon rail | 48px command bar, 보조 명령 overflow, 중앙 panel 우선 |
| Tablet portrait `768x1024` | 상단 segmented tabs | 넓은 readable chat, panel Sheet, 4개 tab label 유지 |
| Tablet landscape `1024x768` | 상단 segmented tabs | single/split VTK canvas, 비교 table과 context tools 유지 |

### 주요 component

- Chat: 최대 720px message width, 52~132px composer, 정돈된 session/context surface를 적용했다.
- Parameter: panel 실제 폭을 따르는 container query를 적용했다.
- Result Explorer: phone에서는 요약 card와 기술 상세 disclosure, tablet 이상에서는 semantic table을 사용한다.
- Nodes: phone에서는 2열 KPI와 node detail card, tablet 이상에서는 9열 비교 table을 사용한다. 계약에 없는 CPU 정상/경고 임계값은 만들지 않았다.
- VTK: toolbar와 metadata를 한 줄 chrome으로 정리하고 phone에서 독립 가로 scroll을 허용했다. Split pane은 키보드 focus로도 선택할 수 있고 선택 pane은 2px inner ring과 우측 상단 label로 구분해 좌측 camera axis와 겹치지 않는다.
- 우측 도구 panel: compact Sheet 안에서 Field, split mode, Color Map/Range/Probe/Profile/Stats/Time/Export를 기존 portal ownership으로 유지했다.

## Chrome DevTools MCP 검증

실제 계정 로그인이나 backend mutation 없이 reserved `.invalid` API base와 메모리 기반 read-only fixture를 사용했다. fixture는 브라우저 검증 과정에만 주입했고 저장소 설정에는 기록하지 않았다.

| Viewport | 확인 결과 |
| --- | --- |
| `390x844` | root 가로 overflow `0px`, footer 미노출, Run/overflow/button 가시, overflow item `178x44`, Node table 미노출, VTK canvas `388x474`, context tool의 화면 내 조작부 44px 이상 |
| `844x390` | root 가로 overflow `0px`, 좌측 tab rail `44px` trigger와 중앙 panel `792px`, Run과 overflow가 잘리지 않음, composer 접근 가능 |
| `768x1024` | root 가로 overflow `0px`, 상단 tab trigger `163x44`, active panel `750x788` |
| `1024x768` | root 가로 overflow `0px`, active panel `1006x532`, single VTK canvas `988x373`, split VTK canvas `494x373` + `484x373` |

로컬 시각 검증 캡처는 `artifacts/pfm-simulation-redesign-2026-07-11/*.webp`에 생성했으며 저장소의 `*.webp` ignore 정책에 따라 Git에는 포함하지 않는다.

## 자동 검증

- `npm run test:run`: 64 files, 327 tests 통과
- `npx tsc --noEmit --pretty false`: 통과
- `npm run lint`: 통과
- `npm run test:boundaries`: 통과
- `npm run test:strict-scope`: 통과
- `npm run test:api-docs`: canonical endpoint 28개 양방향 일치
- `npm run test:secrets:all`: tracked/untracked 610개 파일 통과
- `npm run build`: 통과

Production build와 격리된 브라우저 fixture에는 process-local 비밀이 아닌 placeholder EmailJS 값과 reserved `.invalid` API URL만 사용했다. 환경 파일이나 실제 credential은 변경하지 않았다.

## 의도적으로 유지한 제약

- Phone VTK의 1차 toolbar는 기능을 숨기지 않고 가로 scroll rail로 유지한다. 첫 화면에는 render mode, 배경색, timestep 이전 조작을 노출하고 나머지 명령은 같은 rail에서 접근한다.
- 권한이 없는 사용자의 Nodes tab은 기존 role 계약대로 표시하지 않는다.
- Split mode는 pane당 `240x160px`를 확보할 수 있을 때만 활성화한다.
