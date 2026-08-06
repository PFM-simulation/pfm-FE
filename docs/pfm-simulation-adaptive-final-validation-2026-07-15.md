# PFM Simulation 적응형 UI 최종 검증 보고서

- 검증일: 2026-07-15
- 대상: `/simulation2` PFM 시뮬레이션 앱
- 브랜치: `UI-개선`
- 구현 커밋: `076473d feat: complete adaptive PFM simulation workbench`
- 판정: Pass
- 잔여 심각도: P0 0, P1 0, P2 0

이 문서는 실제 `Simulation2Page`, production component, production build와 비파괴 API fixture를 사용한 구현·브라우저 검증 결과다. 게시판 앱의 Supabase 인증/API 계약과 PFM 백엔드 endpoint·payload·response schema는 변경하지 않았다.

## 1. 기존 P1·P2 결함별 수정 결과

| 기존 결함 | 근본 원인 | 수정 | 결과 |
|---|---|---|---|
| 1279px ↔ 1280px에서 session search와 입력 상태 손실 | compact drawer와 desktop sidebar가 서로 다른 React instance로 렌더되어 breakpoint 전환 시 remount됨 | sidebar와 context panel을 각각 단일 DOM instance로 유지하고 CSS grid/drawer 배치만 전환했다. 탭 panel도 mounted 상태를 유지한다. | Pass |
| 1280×800·1440×900에서 workbench 높이가 약 980px로 급증 | expanded breakpoint에서 viewport보다 큰 고정/minimum height를 강제함 | route 전용 shell, `dvh` 기반 가용 높이, grid/flex의 `min-height: 0`과 `minmax(0, 1fr)`를 적용했다. | Pass |
| 390px의 `PFM Simulation Workbench`, 1280px의 `Result Explorer` 의미 손실 | action과 label의 축소 경쟁, 고정 폭과 무조건적인 truncation | 좁은 화면의 action 위계를 재배치하고 핵심 제목·navigation label의 최소 공간과 자연스러운 표시를 보장했다. | Pass |

## 2. 주요 변경 파일과 이유

| 영역 | 파일 | 변경 이유 |
|---|---|---|
| route shell | `app/simulation2/layout.tsx`, `app/globals.css` | PFM route가 footer/scroll utility에 높이를 빼앗기지 않도록 하고 safe area·touch·motion 정책을 적용 |
| 공용 header/navigation | `components/layout/Header.tsx`, `MobileNavigation.tsx`, `Navigation.tsx` | PFM route의 1366px navigation 경계, keyboard close/focus return, 일반 경로의 기존 1280px 경계 보존 |
| workbench layout | `PfmWorkbenchLayout.tsx`, `PfmWorkbenchLayout.module.css` | 단일 sidebar/context instance, viewport-aware 높이, drawer focus trap·Escape·backdrop·body lock, desktop panel resize |
| workbench IA | `WorkbenchTabs.tsx`, `WorkbenchTabs.module.css`, `ParametersWorkbenchView.tsx`, `ContextPanel.tsx` | 모바일 Chat/Parameters/Results 흐름, desktop Nodes 유지, mounted panel과 focus 보존 |
| workflow | `Simulation2Page.tsx`, `workflowTypes.ts`, `usePfmDraftStore.ts` | draft/run/result 상태를 화면 배치와 분리하고 resize/tab 전환 중 입력 유지 |
| chat/input | `ChatPanel.tsx`, `GeneratedInputFileCard.tsx` | composer 가시성, 긴 문자열 wrapping, 읽기 위치를 존중하는 autoscroll, 파일 편집 초안 유지 |
| parameter | `ParameterPanel.tsx`, `ParameterPanel.module.css`, `parameterNumericDraft.ts` | 소수·음수·과학 표기·배열·객체 편집, validation/missingFields/canRun 이유 표현 |
| results | `ResultWorkspace.tsx`, `JobResultListCard.tsx`, `ResultExplorerPanel.tsx` | loading/empty/error/failed/running 구분, 짧은 화면의 Stop 접근성, 핵심 label 보존 |
| VTK | `VtkResultViewer.tsx`, `VtkViewerToolbar.tsx`, `VtkRequestCache.tsx`, 두 timestep/field cache hook | container 기반 canvas, 모바일 핵심 제어·고급 disclosure, split 복원, 요청 dedupe·오류 재시도 제어 |
| i18n | `LanguageProvider.tsx` | 새 상태·오류·disclosure의 한국어/영어 접근 가능 이름 제공 |
| 로컬 production console | `app/layout.tsx` | Vercel이 아닌 `next start`에서 Analytics script 404가 발생하지 않게 함 |
| 회귀 테스트 | 각 `*.test.ts(x)` | 상태 보존, 경계, keyboard, cache, 오류와 접근성 계약 고정 |

## 3. 모바일에서 유지한 핵심 기능

- LLM 메시지, 긴 응답, 대기·partial·성공·오류·재시도 상태
- 채팅 composer와 전송 action
- 생성 parameter 확인·수정과 숫자/과학 표기/배열/객체 값
- validation 오류, `missingFields`, `canRun`과 실행 불가 이유
- 실행, 실행 중 Stop, 성공·실패 상태
- 결과 overview와 VTK 시각화
- Chat, Parameters, Results 간 명확한 tab 이동
- drawer, modal, 회전, resize와 tab 전환 이후 draft·focus·viewer 상태

## 4. 모바일 기본 화면에서 축소하거나 이동한 고급 기능

- session search·rename·delete와 복잡한 tree 관리는 왼쪽 Workspace drawer로 이동했다.
- 결과 metadata·분할·분석 도구는 오른쪽 context drawer로 이동했다.
- Nodes는 desktop 작업 tab에 유지하고 모바일 핵심 3단계 navigation에서는 제외했다.
- VTK 기본 toolbar는 field, 이전, timestep slider, 다음을 우선 노출한다.
- render/background/jump/direct timestep/camera·capture 계열은 `Show advanced controls` disclosure로 이동했다.
- phone에서는 다중 pane을 유효한 단일 pane으로 축소하지만 사용자가 요청한 split 값은 보존해 넓어지면 자동 복원한다.
- 기능과 코드는 삭제하지 않았고 tablet/desktop에서는 기존 고급 제어를 계속 제공한다.

## 5. 상태 보존 구조

- breakpoint마다 sidebar/context를 새로 렌더하지 않고 같은 element를 desktop grid와 compact drawer로 재배치한다.
- tab content는 비활성 상태에서도 mounted 상태를 유지하되 `hidden`/`inert`와 접근성 상태를 맞춘다.
- session search, title edit, chat draft, manual parameter key/value, numeric draft, input-file draft를 해당 소유 component 또는 기존 draft store에 유지한다.
- viewport 값으로 React `key`를 변경하지 않는다.
- VTK requested split과 effective split을 분리해 작은 화면의 일시적 축소가 사용자 설정을 덮어쓰지 않는다.
- VTK request cache는 result/field/timestep 단위로 concurrent request와 resolved content를 공유한다.

## 6. breakpoint와 높이 문제 해결

- phone 핵심 제어: 639px 이하
- tablet/compact workbench: 1279px 이하
- expanded workbench: 1280px 이상
- PFM 전체 desktop site navigation: 1366px 이상
- 일반 CMSL site navigation: 기존 1280px 이상 유지
- 짧은 landscape 보정: 높이 600px 이하의 landscape
- 극단적으로 짧은 chrome 축약: 높이 536px 이하
- workbench 높이: `100vh` fallback과 `100dvh` 가용 높이 변수 사용
- main stage, tabpanel, result viewer, canvas ancestor에 `min-height: 0`과 유동 grid track 적용
- safe-area inset을 composer/tab/action 여백에 반영

## 7. 추가 발견 결함과 수정 결과

| 심각도 | 추가 결함 | 수정 및 재검증 |
|---|---|---|
| P1 | running 상태의 짧은 화면에서 Stop이 header와 함께 숨음 | Stop은 유지하고 비핵심 heading만 축약. 568×320 running+previous result에서 Pass |
| P1 | VTK toolbar가 canvas 높이를 0에 가깝게 만들거나 control이 겹침 | 높이 예산과 short-landscape core controls를 재구성. 전체 matrix 최소 canvas 40px, overlap 0 |
| P1 | supplemental custom field 실패가 즉시 무한 재요청될 수 있음 | error entry를 자동 fetch 대상에서 제외하고 명시적 Refresh에서만 reset. 실제 브라우저에서 자동 1회 정지, Retry당 1회 확인 |
| P2 | desktop advanced control에 있던 focus가 mobile/short landscape 전환 시 손실 | 실제 숨김 조건과 동일한 media query에서 disclosure로 focus 복귀. 667×375 실제 브라우저 Pass |
| P2 | `toolbar` role이 roving keyboard 동작 없이 사용됨 | 일반 control group 의미에 맞게 `role="group"` 적용 |
| P2 | metadata poll·split pane에서 같은 VTK 요청 반복 가능 | shared request/result cache와 refresh 정책 분리. 4-pane 전환 후 API count 불변 |
| P2 | 536/537·600/601 높이에서 toolbar/canvas가 급격히 충돌 | short-height disclosure/status 규칙과 canvas track 조정. 모든 경계 Pass |
| P2 | 로컬 `next start`가 Vercel Analytics script 404를 기록 | `VERCEL` 환경에서만 Analytics 렌더. 최종 simulation console 0 |
| P3 | 공용 navigation의 비-PFM 1280px 경계 테스트 공백 | `/introduction` 경계 close/focus 회귀 테스트 추가 |

## 8. viewport별 결과

모든 행의 공통 기준은 document horizontal overflow 0, 핵심 overlap 0, frame viewport 내부, 제목 미절단, Chat/Parameters/Results 접근, VTK 양의 높이, toolbar horizontal overflow 0이다.

| 구간 | 검증 viewport | 결과 |
|---|---|---|
| 모바일 세로 | 320×568, 360×640, 360×800, 375×667, 390×844, 412×915, 430×932 | Pass |
| 모바일 가로·짧은 높이 | 568×320, 667×375, 844×390, 932×430, 360×500 | Pass |
| 태블릿 | 768×1024, 820×1180, 1024×768 | Pass |
| 작은 desktop | 1280×720, 1280×800, 1366×768 | Pass |
| 일반·대형 desktop | 1440×900, 1536×864, 1920×1080 | Pass |
| 자동 필수 matrix | 필수값과 경계값을 합친 61개 고유 크기 | 61/61 Pass |
| 연속 보간 matrix | 폭 320→1920, 짧은 landscape, 667px height sweep를 합친 96개 표본 | 96/96 Pass |

최종 대표 실측:

| viewport | mode | VTK canvas | control | 결과 |
|---|---|---:|---:|---|
| 320×568 | phone | 303×102 | core 4, overlap 0 | Pass |
| 568×320 | short landscape | 475×81 | core 4, overlap 0 | Pass |
| 768×1024 | compact tablet | 717×556 | 15, overlap 0 | Pass |
| 1280×800 | desktop | 559×261 | 15, overlap 0 | Pass |
| 1920×1080 | wide desktop | 1199×650 | 15, overlap 0 | Pass |

## 9. 실제 breakpoint 경계 결과

| 경계 | 검증값 | 결과 |
|---|---|---|
| mobile control | 639, 640, 641px | Pass |
| tablet composition | 767, 768, 769px | Pass |
| large tablet | 1023, 1024, 1025px | Pass |
| workbench expanded | 1278, 1279, 1280, 1281px × 800 | Pass; draft/search/focus 유지 |
| PFM desktop navigation | 1365, 1366, 1367px | Pass; menu/toolbar overlap 0 |
| container 384px | viewport 463, 464, 465px에서 container 383, 384, 385px | Pass |
| container 576px | viewport 689, 690, 691px에서 container 575, 576, 577px | Pass |
| short chrome | 667×535, ×536, ×537 | Pass |
| landscape advanced controls | 667×599, ×600, ×601 | Pass |

높이 경계의 canvas는 모두 양수였다. 667×535/536은 256/257px, 537은 108px, 599/600은 170/171px, 601은 84px이며 해당 composition에서 toolbar와 겹치지 않았다.

## 10. 상태별 결과

| 상태/상호작용 | 결과 |
|---|---|
| chat draft 후 Chat↔Parameters↔Results | Pass |
| parameter 수정 후 영역 이동 | Pass |
| session search 후 1279↔1280 drawer/sidebar 전환 | Pass |
| session title 수정 중 resize | Pass |
| 새 parameter key/value와 배열·객체 값 입력 중 resize | Pass |
| input file 편집 중 resize | Pass |
| portrait↔landscape, drawer/modal open/close | Pass |
| parameter 없음/다수, 긴 이름/값 | Pass |
| `missingFields` 없음/1개/다수 | Pass |
| `canRun=true/false`와 실행 불가 이유 | Pass |
| validation 진행/오류, 잘못된 `1e` numeric draft | Pass |
| LLM waiting/partial/long success/503 error와 draft 유지 | Pass |
| simulation running/Stop/success/failed | Pass |
| 결과 없음/loading/completed/failed | Pass |
| VTK metadata error, custom field error와 명시적 retry | Pass |
| split 1/2/4 요청과 작은 화면 fallback/넓은 화면 복원 | Pass |

## 11. keyboard, touch, zoom 접근성

| 항목 | 결과 |
|---|---|
| Tab·Shift+Tab drawer/modal focus trap | Pass |
| Arrow key tab 이동 | Pass |
| Enter·Space activation | Pass |
| Escape close와 trigger focus 복귀 | Pass |
| desktop menu ArrowDown/Escape | Pass |
| 1279↔1280·1365↔1366 focus 복귀 | Pass |
| VTK advanced control → 667×375 disclosure focus 복귀 | Pass |
| touch target | 핵심 interactive control 44px 이상 확인, Pass |
| hover 없는 흐름 | 모든 핵심 action에 click/touch/keyboard 경로 존재, Pass |
| reduced motion | motion media class와 회귀 테스트 확인, Pass |
| 200% 상당 확대 | 640×400 CSS viewport, DPR 2로 물리 1280×800 상당 환경 검증. overflow 0, VTK 562×162, composer 456×52, draft 유지, console 0, Pass |

## 12. 실행 명령과 결과

| 명령 | 실제 결과 |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0, warning/error 0 |
| `npm run test:run` | 77 files, 417 tests Pass |
| targeted VTK/navigation regression | 4 files, 21 tests Pass |
| `npm run build` | Next.js 15.5.19 production build Pass |
| `npm run start -- -p 3100` | production server Ready, 실제 브라우저 검증 Pass |
| `git diff --check` | Pass |

## 13. production build 결과

- static generation: 24/24
- `/simulation2`: 234 kB
- `/simulation2` First Load JS: 415 kB
- shared First Load JS: 103 kB
- 임시 `/adaptive-test` route 제거 후 최종 build route 목록에 존재하지 않음
- fixture API 환경변수 없이 `.env.local` 기준 정식 build를 마지막으로 생성함
- 새로운 dependency와 package/lockfile 변경 없음

## 14. console 및 network 결과

- 최종 `/simulation2` console warning/error: 0
- hydration error: 0
- unhandled promise rejection: 0
- DPR 2 확대 검증 console warning/error: 0
- local Vercel Analytics request: 0
- 제어된 503 harness에서는 의도한 failed-resource log만 발생했고 harness는 최종 bundle에서 제거했다.
- tab 이동과 1279/1280/390/1920 resize 조합 직후 추가 API request: 0
- polling: 10초 간격마다 실제 GET 1회, 중복 poll 없음
- cold VTK open: result detail·metadata·각 timestep content가 각각 실제 GET 1회
- 1-pane에서 4-pane 전환: 추가 API request 0
- supplemental field 503: 자동 request 1회에서 정지, 명시적 Retry당 GET 1회

## 15. 중복 요청과 viewer 재생성 판정

- tab/resize는 API side effect를 만들지 않았다.
- job/result polling은 하나의 interval만 유지했다.
- VTK metadata와 content는 shared cache에서 in-flight와 resolved result를 dedupe한다.
- error response는 성공 cache로 저장하지 않지만 supplemental hook이 같은 error를 즉시 자동 재요청하지 않는다.
- split pane은 cached content를 공유하며 4-pane 전환으로 network count가 증가하지 않았다.
- resize/orientation 후 현재 result, timestep, requested split과 toolbar state가 유지됐다.

## 16. 테스트용 임시 항목 제거

- `app/adaptive-test`: 없음
- `app/__adaptive_test`: 없음
- fixture script: 없음
- browser runtime loader/patch: 없음
- production/fixture log: 없음
- test server listener 3100/4174: 0
- 외부 검증 임시 폴더 파일: 0
- 최종 production build route에 test harness: 없음

## 17. 최종 git 상태

구현과 이 문서 커밋 후 남는 항목은 사용자가 기존에 보유한 untracked `AGENTS.md`뿐이다.

```text
?? AGENTS.md
```

`AGENTS.md`는 수정·삭제·stage하지 않았다.

## 18. 미해결 결함 수

| 심각도 | 개수 |
|---|---:|
| P0 | 0 |
| P1 | 0 |
| P2 | 0 |

최종 독립 정적 재감사에서도 같은 결과를 확인했다.

## 19. 검증 한계

- 앱 내 브라우저는 native coarse-pointer와 reduced-motion profile을 직접 전환하는 API를 제공하지 않았다. 대신 실제 44px geometry, keyboard/no-hover 흐름, media rule과 unit regression으로 대체 검증했다. 물리 touch device의 촉감·OS gesture 자체는 범위 밖이다.
- 앱 내 브라우저의 Ctrl/Cmd zoom은 동작하지 않아 별도 Chrome context의 DPR 2와 640×400 CSS viewport로 200% 상당 reflow를 검증했다. Chrome zoom UI 자체를 자동 조작한 것은 아니다.
- 운영 데이터 mutation을 피하기 위해 인증·workflow는 실제 production component와 비파괴 local fixture를 사용했다. 실제 운영 job 취소·session 삭제는 수행하지 않았다.
- 전용 CPU profiler trace는 수집하지 않았다. 대신 96개 연속 resize 표본에서 UI 정지·layout 실패가 없고 action 중 API 0, console 0임을 확인했다.

위 제한은 필수 사용자 흐름의 판정을 보류하게 하는 항목이 아니다. Chat, Parameters, Results, 실행, 오류, 결과, VTK, resize, focus, network 동작은 실제 production component에서 검증했다.

## 20. 커밋 목록

1. `076473d feat: complete adaptive PFM simulation workbench`
2. `docs: add adaptive UI validation report`

두 번째 항목은 이 문서 자체를 포함하므로 commit hash는 최종 응답의 커밋 목록에서 확인한다.

## 21. 원격 저장소

원격 저장소에는 push하지 않았다.

## 22. 완료 판정

- P0/P1/P2: 모두 0
- 필수 viewport와 breakpoint `-1/0/+1`: Pass
- Chat/Parameters/Results 전체 모바일 흐름: Pass
- 짧은 viewport의 composer·Run/Stop·VTK: Pass
- resize/tab 이동의 draft와 focus: Pass
- typecheck/lint/417 tests/production build: Pass
- console/hydration/unhandled error: 0
- tab/resize/split/polling duplicate request: 0
- 테스트용 임시 코드·route·server·loader: 0
- push: 수행하지 않음

따라서 요청된 PFM Simulation 적응형 UI 구현과 검증은 완료 조건을 충족한다.
