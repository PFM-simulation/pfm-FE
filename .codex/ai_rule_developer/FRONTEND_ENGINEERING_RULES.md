# 프론트엔드 엔지니어링 및 CSS 규칙 - pfm-FE

이 문서는 Next.js UI, JSX 구조, Tailwind CSS, CSS Modules, 전역 스타일, 반응형 레이아웃, 접근성, 모션을 추가하거나 수정할 때 적용하는 필수 규칙이다. 문구만 바꾸는 등 시각·구조·상호작용에 영향이 없는 작업에는 필요한 항목만 적용한다.

## 1. 작업 시작 전 preflight

- 변경 대상이 게시판 앱(`/cmsl*` 계열)인지 PFM 시뮬레이션 앱(`/simulation2`)인지 먼저 명시한다.
- 두 앱은 같은 프런트에 있지만 인증, backend, 화면 목적이 다른 별도 앱이다. 한 앱의 UI 수정이 다른 앱의 전역 theme, layout, auth UI, provider에 영향을 주지 않게 한다.
- 변경할 컴포넌트, 상위 layout, `app/globals.css`, 관련 CSS Module, Tailwind token, shadcn primitive를 먼저 확인한다.
- UI 버그는 DOM 구조, flex/grid sizing, stacking context, viewport unit, portal, selector specificity 중 원인을 확인한 뒤 가장 좁은 경계를 수정한다.
- 새 화면이나 의미 있는 시각 개편에서는 구현 전에 대상 사용자, 화면의 한 가지 핵심 목적, 기존 디자인 언어, 필요한 token 변경, 반응형 동작을 짧게 정리한다. 프로젝트와 무관한 유행 스타일을 임의로 덧씌우지 않는다.
- 새 화면이나 redesign은 제품 맥락에서 나온 기억할 만한 시각적 특징을 하나만 선택하고, 나머지 장식과 모션은 절제한다.
- 명시적 redesign 요청이 없으면 기존 정보 구조와 시각 언어를 보존한다.

## 2. 앱과 스타일 소유권 경계

- PFM 전용 class와 CSS custom property는 `pfm-` 또는 `--pfm-` namespace를 유지한다.
- 게시판 앱 전용 전역 식별자가 필요하면 `cmsl-` 또는 `--cmsl-` namespace를 사용한다. PFM token을 게시판 앱의 일반 UI에 재사용하지 않는다.
- route 전용 theme과 element selector는 route 최상위 wrapper 또는 CSS Module 아래에 scope한다. route 전용 값을 전역 `:root`, `body`, `main`, `button`, `input`에 직접 덮어쓰지 않는다.
- `:root` 변경은 두 앱 모두에 적용할 공유 design-system token이거나 충돌하지 않는 namespace token일 때만 허용한다.
- `.panel`, `.header`, `.content`, `.active`처럼 충돌하기 쉬운 일반 이름의 global selector를 만들지 않는다.
- `components/ui`의 shadcn/Radix primitive는 명시적 요청이나 upstream 동기화가 아니면 직접 수정하지 않는다. 기능 전용 wrapper, `className`, CVA variant, 좁게 scope된 CSS Module로 확장한다.
- 공통 UI로 승격할 근거가 없는 route 전용 스타일을 shared component나 전역 stylesheet에 넣지 않는다.

## 3. 스타일링 수단 선택 순서

1. 기존 shadcn primitive와 공통 component를 우선 재사용한다.
2. layout, spacing, typography, color, breakpoint, interaction state는 Tailwind utility를 우선한다.
3. 조건부 class는 `lib/utils.ts`의 `cn()`으로 결합하고, 반복되는 variant는 CVA 또는 기존 variant 패턴으로 관리한다.
4. container query, 복잡한 grid, pseudo-element, 제3자 DOM override처럼 utility만으로 가독성이 나빠지면 component와 함께 있는 `*.module.css`를 사용한다.
5. `app/globals.css`는 reset, 공유 theme/token, font, 양쪽 앱이 함께 쓰는 base rule, namespace된 cross-component rule에 한정한다.
6. React inline `style`은 런타임 계산값, canvas/drag/resize geometry, CSS custom property 전달처럼 정적 class로 표현할 수 없는 값에만 사용한다.

- Tailwind가 정적으로 탐지하지 못하는 동적 class 조합을 만들지 않는다. 허용값을 완전한 class 문자열 map으로 선언한다.
- 상충하는 utility를 나열하지 않는다. 기본값과 override가 충돌하면 `cn()`/`tailwind-merge` 결과와 computed style을 확인한다.
- 한 번만 쓰이는 명확한 arbitrary value는 허용하되 같은 의미가 반복되면 semantic token이나 공통 variant로 승격한다.
- 새 CSS-in-JS 라이브러리나 두 번째 utility framework를 도입하지 않는다.
- 전역 shared rule은 가능한 한 Tailwind의 `@layer base`, `@layer components`, `@layer utilities` 안에 두고, source order가 계약인 제3자 override는 좁은 scope와 함께 예외로 둔다.

## 4. Design token과 theme

- 공유 shadcn token(`--background`, `--foreground`, `--primary` 등)은 HSL channel 값이다. raw CSS에서는 `hsl(var(--token))` 형태로 소비한다.
- PFM token(`--pfm-surface`, `--pfm-primary` 등)은 완전한 CSS color 값이다. `var(--pfm-token)`으로 소비하며 다시 `hsl()`로 감싸지 않는다.
- component가 token scope 밖에서도 안전하게 렌더되어야 하면 기존 패턴인 `var(--pfm-token, fallback)`을 사용할 수 있다. fallback은 기준 token 값과 동기화한다.
- semantic token이 있는데 raw hex, rgb, named color, Tailwind palette를 새로 하드코딩하지 않는다.
- 데이터 시각화나 canvas처럼 고유 값이 필요한 경우 raw color를 쓸 수 있다. 반복되거나 상태 의미가 생기면 namespace token으로 올린다.
- 새 token은 색상 이름보다 역할을 표현한다. 예: `--pfm-status-warning`, `--cmsl-surface-raised`.
- foreground/background, border, focus ring, disabled, hover, selected 상태를 한 세트로 검토한다. 적용 영역이 dark mode를 지원하면 light/dark 값을 함께 정의한다.
- font, radius, shadow, spacing을 화면마다 새 체계로 만들지 않는다. 기존 `tailwind.config.ts`, `--radius`, `--pfm-radius-*`, `--pfm-shadow-*`를 먼저 사용한다.
- 전역 외부 font import는 제품 전체 필요성, 한글/영문 fallback, `font-display`, 성능 영향을 확인하지 않고 추가하지 않는다. 가능한 경우 Next.js font 로딩과 기존 font stack을 우선한다.

## 5. Selector, cascade, override

- CSS Module의 낮은 specificity class를 기본으로 하고 state는 class, `data-*`, `aria-*`, pseudo-class로 표현한다.
- ID selector, 긴 descendant chain, 고 specificity selector, DOM 순서에 과도하게 의존하는 selector를 만들지 않는다.
- `!important`는 shadcn/Radix/제3자 component의 기존 specificity를 feature scope 안에서 덮는 등 대안이 없는 경우에만 허용한다. selector를 좁게 유지한다.
- 브라우저 기본 outline을 제거하면 같은 변경에서 명확한 `:focus-visible` 표시를 제공한다.
- 제3자 editor, viewer, map DOM override는 feature wrapper 아래로 scope한다.
- `html`, `body`의 `overflow-x: hidden` 같은 전역 clipping을 새 layout bug의 해결책으로 쓰지 않는다. 실제 child sizing을 고치고 table·toolbar·canvas처럼 의도된 영역에만 local overflow를 둔다.

## 6. Layout과 반응형

- base style은 mobile-first로 작성하고 `sm`, `md`, `lg`, `xl`, `2xl` 또는 근거가 있는 container query로 확장한다.
- 새 arbitrary breakpoint를 만들기 전에 기존 breakpoint를 재사용할 수 있는지 확인한다. height/orientation breakpoint는 실제 workbench 제약과 검증 viewport가 있을 때만 추가한다.
- 24-column grid는 중·대형 화면에 사용할 수 있지만 작은 화면에서는 읽기 순서가 보존되는 단순 grid로 명시적으로 전환한다.
- flex/grid child가 줄어들어야 하면 `min-width: 0`/`min-w-0`, 세로 scroll 영역이면 `min-height: 0`/`min-h-0`를 검토한다.
- app shell, dialog, drawer, workbench는 고정 `100vh`만 사용하지 않는다. fallback 뒤에 `dvh`/`svh`, safe-area, `/simulation2`의 `interactiveWidget: 'resizes-content'` 동작을 고려한다.
- fixed width/height는 icon, touch target, canvas control처럼 고정 크기가 의도인 경우에만 쓴다. content 영역은 `minmax()`, `clamp()`, `%`, `max-width`, wrapping으로 적응하게 만든다.
- table, code, 긴 식별자는 내용 손실 없이 wrap, truncate와 accessible label, 또는 해당 영역 horizontal scroll 중 하나를 의도적으로 선택한다.
- 한글/영문 전환, 긴 제목, 빈 값, 오류 문구, 200% zoom에서도 action과 핵심 정보가 겹치거나 잘리지 않게 한다.
- 이미지, video, canvas의 intrinsic size와 aspect ratio를 관리해 layout shift와 viewport overflow를 막는다.
- PFM workbench는 portrait breakpoint뿐 아니라 낮은 높이의 landscape와 on-screen keyboard resize를 검증한다.

## 7. 접근성과 입력 방식

- interactive element는 keyboard로 도달·실행할 수 있어야 하며 hover에만 정보를 두지 않는다.
- focus indicator는 배경과 구분되게 유지하고 portal/dialog/drawer를 열고 닫을 때 focus 이동과 복귀를 확인한다.
- coarse pointer에서는 주요 control의 실제 또는 pseudo-element hit area를 최소 44px로 유지한다. 인접 control과 hit area가 겹치지 않게 한다.
- 일반 텍스트는 WCAG AA 4.5:1, 큰 텍스트와 essential UI graphic은 3:1 이상의 대비를 목표로 한다.
- 상태를 색상만으로 표현하지 않고 text, icon, shape 중 하나를 함께 제공한다.
- disabled, read-only, loading, invalid 상태는 시각 표현과 semantic attribute를 일치시킨다.
- CSS로 content를 숨길 때 screen reader에서도 숨길지 화면에서만 숨길지 구분한다. `display: none`과 visually-hidden pattern을 임의로 교환하지 않는다.

## 8. 모션과 성능

- 모션은 상태 변화, 공간 관계, 작업 결과를 설명할 때만 사용한다. 의미 없는 반복 animation과 여러 장식 효과를 누적하지 않는다.
- 단순 transition은 `transform`과 `opacity`를 우선하고 `transition: all`을 새로 추가하지 않는다.
- 새 animation/transition은 Tailwind `motion-reduce:*` 또는 `@media (prefers-reduced-motion: reduce)`에서 제거하거나 즉시 완료되게 한다.
- JS animation은 Framer Motion을 우선하고 GSAP/scroll library는 기존 사용 영역이나 명확한 필요가 있을 때만 사용한다.
- layout을 지속적으로 강제하는 animation, 큰 blur/shadow의 반복 animation, 불필요한 `will-change`를 피한다.
- scroll/resize/pointer handler와 CSS layout이 결합되면 layout thrashing과 hydration 차이를 확인한다.

## 9. Overlay와 stacking context

- dialog, popover, tooltip, select는 가능한 한 기존 Radix/shadcn portal primitive를 사용한다.
- `z-[9999]`처럼 임의로 큰 값을 추가하지 않는다. 기존 header/drawer/dialog/toast 관계와 local stacking context를 먼저 확인한다.
- `transform`, `filter`, `opacity`, `isolation`, `position`이 새 stacking context를 만드는지 검토한다.
- overlay는 viewport 경계, scroll lock, safe-area, mobile keyboard, backdrop pointer behavior, Escape/외부 클릭 동작을 함께 검증한다.

## 10. 상태와 문구 품질

- 새 화면은 happy path만 만들지 않고 관련되는 loading, empty, error, disabled, partial-data, long-content 상태를 설계한다.
- control 문구는 사용자가 실행할 동작을 능동형으로 표현하고 button label과 성공/실패 feedback의 용어를 일치시킨다.
- placeholder를 label 대용으로 사용하지 않는다.
- divider, badge, 번호, icon은 실제 정보 관계를 설명할 때만 사용한다.

## 11. 검증 gate

UI, CSS, route layout, interaction을 변경한 작업은 다음을 완료하기 전까지 완료로 보지 않는다.

1. 변경 범위의 unit/component test를 실행한다. layout contract가 중요하면 class, state attribute, sizing 변수에 회귀 test를 추가한다.
2. `npm run lint`와 변경 위험에 비례한 type/build 검증을 실행한다. 저장소 전체의 기존 실패와 이번 변경의 신규 실패를 구분한다.
3. AGENTS.md와 `MCP_USAGE_RULES.md`에 따라 main Codex가 localhost dev server를 준비한 뒤, 가능한 경우 `claude_browser_qa` 사용자 정의 하위 에이전트가 `npm.cmd run qa:claude-browser`로 로컬 Claude Code CLI의 `opus` 모델을 독립 검증기로 호출하게 한다. 사용자 정의 하위 에이전트를 현재 클라이언트가 노출하지 않으면 main Codex가 같은 실행기를 직접 호출한다. Claude는 Playwright MCP로 실제 화면을 우선 확인하고, Playwright가 사용 불가능하거나 세부 원인 분석이 필요하면 Chrome DevTools MCP를 사용한다. 이 저장소에는 `MCP_USAGE_RULES.md`에 정의된 인증 localhost 외부 전송의 상시 승인이 있으므로 해당 범위 안에서는 작업별 재승인 없이 실행한다. Claude 호출이 실제로 실패하거나 승인 범위를 벗어나면 사유를 기록하고 Codex의 project-level Playwright/Chrome DevTools MCP로 같은 범위를 직접 검증한다. 배포 권한이나 인증이 없으면 local 검증을 수행하고 배포 검증 미수행 사유를 보고한다.
4. 최소 viewport matrix는 `360x800`, `768x1024`, `1280x720`, `1440x900`이다. PFM workbench 변경은 `932x536` landscape와 mobile keyboard resize에 해당하는 viewport도 확인한다.
5. 변경된 핵심 흐름에서 render, click/type, keyboard focus, overflow, overlay 위치, console error, 실패/빈 상태를 확인한다.
6. 시각 변경은 대표 viewport screenshot을 남겨 의도와 실제 결과를 대조한다.
7. global token/base style을 수정했다면 게시판 앱과 PFM 시뮬레이션 앱의 대표 route를 모두 smoke test한다.

문서/규칙만 수정해 런타임 UI가 바뀌지 않은 작업에는 browser test를 요구하지 않는다. 대신 경로, 링크, conflict marker, 문서 간 우선순위와 변경 diff를 정적으로 검증한다.

## 12. 완료 체크리스트

- 대상 앱과 style scope가 명확하다.
- 기존 component와 token을 우선 재사용했다.
- Tailwind, CSS Module, global CSS, inline style 선택이 이 문서와 일치한다.
- mobile, desktop, 낮은 높이, 긴 문구, zoom에서 핵심 내용이 손실되지 않는다.
- keyboard focus, touch target, contrast, reduced motion을 확인했다.
- selector specificity와 `!important`, overflow, z-index가 국소적이다.
- loading/empty/error/disabled 상태가 필요한 범위에서 처리됐다.
- test, lint/type/build, browser 검증 결과와 미수행 항목을 최종 보고에 남겼다.
