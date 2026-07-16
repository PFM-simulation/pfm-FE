# 디자인 시스템 감사

## 총평

현재 UI는 Tailwind, shadcn/Radix, 전역 CSS 변수, PFM 전용 CSS module을 함께 사용한다. Radix 기반 dialog/tab/menu의 기본 접근성은 강점이지만, public·CMS·simulation 세 영역이 서로 다른 spacing, radius, color fallback, control height를 갖는다. 문제는 미감의 차이 자체보다 **같은 의미의 상태와 action이 서로 다른 규칙으로 구현되는 것**이다.

## 현재 계층

```text
Global shell / public site
  Tailwind utilities + globals.css tokens + reactbits/GSAP/Lenis

CMS / board editor
  shadcn primitives + Tiptap + arbitrary sizing + CMS-specific dialogs

PFM Simulation
  --pfm-* semantic variables with fallbacks + CSS modules + Radix primitives

Admin / Feedback
  shadcn + slate hard-codes + wide tables + feature-local presenters
```

이 구조에서는 `Button`, `Dialog`, `Status`, `Table`, `Drawer`가 영역별로 다른 adaptive 규칙을 가진다.

## Foundations

### Color

- `globals.css` HSL tokens, `--pfm-*` semantic variables, Tailwind slate/blue arbitrary values가 공존한다.
- status가 색상뿐 아니라 text/icon을 함께 쓰는 PFM 일부 화면은 좋다.
- contrast 수치는 이번 도구로 전수 측정하지 않았으므로 WCAG 통과를 단정하지 않는다.
- `success`, `warning`, `danger`, `info`, `running`, `stale`, `disabled`를 공통 semantic token으로 정의해야 한다.

권장 구조:

```text
color.bg.canvas / surface / raised / inverse
color.text.primary / secondary / muted / inverse
color.border.default / strong / focus
color.action.primary / hover / active / disabled
color.status.success / warning / danger / info / running / stale
```

### Typography와 언어

- Public은 큰 editorial heading, PFM은 dense 11–14px control text, Admin은 표 중심이다.
- 한국어 화면 안에 Workspace, Run, Applied parameters, Sheet가 혼재한다.
- route마다 h1/heading 규칙이 일관되지 않으며 Introduction은 실제 `<main>` 2개, `<h1>` 0개였다.
- base type scale, data-label scale, code/identifier scale을 분리하고 locale별 line-height를 정의해야 한다.

### Spacing·size

- mobile icon button 다수가 32–40px다. 320px 측정에서 Navigation 40px, panel opener 36px, 여러 inline action 32–36px였다.
- visual glyph는 작게 유지해도 coarse-pointer hit area는 최소 44×44 CSS px가 되어야 한다.
- `control-sm/md/lg`, `touch-target`, `panel-padding`, `content-gutter` token을 둔다.

### Radius·shadow·elevation

- 8px, 12px, 16px, 24px 및 다수 arbitrary radius가 혼재한다.
- overlay z-index와 shadow가 feature별로 정의돼 있다.
- `surface`, `popover`, `modal`, `drawer`, `toast` elevation과 z-index를 공통 계층으로 고정한다.

### Motion

- Framer Motion, GSAP, Lenis, WebGL RAF, CSS transition이 함께 쓰인다.
- PFM 일부는 `motion-reduce`를 지원하지만 public 전역에는 통합 정책이 없다.
- duration 120/180/240ms, easing, enter/exit, reduced-motion 대체를 token화한다.

## Component audit

| Component | 현재 강점 | 구조적 gap | 표준화 방향 |
|---|---|---|---|
| Button/IconButton | Radix/shadcn focus 기반 | 32–40px hit target, 일부 icon name 없음 | size와 hit-area 분리, icon name 필수 |
| Navigation menu | desktop keyboard/focus 우수 | public/simulation breakpoint가 다름 | shell-aware breakpoint를 명시적 variant로 |
| Dialog/Sheet | focus trap과 Escape 양호 | Asset Picker mobile overflow; drawer root gutter | `modal`, `full-height-mobile`, `drawer` canonical variants |
| Tabs | simulation/CMS에서 semantic 기반 | 32px nested mobile tab과 복잡한 이중 tab | primary/secondary density 및 overflow 규칙 |
| Form field | shadcn primitive 존재 | caller가 label/name/error/unit을 누락 | `Field` compound component로 계약화 |
| Status | PFM tone 표현 일부 우수 | applied/dirty/stale/reconnect vocabulary 분산 | 공통 status state machine + badge/live copy |
| Data table | desktop 정보 밀도 우수 | Feedback 860–980px min-width | column priority + card/detail adaptive variant |
| Pagination | 기본 의미 존재 | 320px clipping, localization reflow 없음 | compact previous/current/next variant |
| Rich editor | 기능 폭이 넓음 | toolbar name/state, duplicate extension warning | canonical toolbar registry와 a11y contract |
| Canvas viewer | 전문 기능이 풍부 | semantic alternative와 keyboard path 부족 | viewer shell + data-table fallback |
| Toast/Error | feature presenters 존재 | loading/empty/permission/stale 간 규칙 분산 | 상태별 공통 presenter와 retry contract |

## Adaptive component 계약

### Dialog / Asset Picker

- Desktop: max-width, max-height, 내부 body scroll, footer 고정.
- Mobile portrait: viewport-height sheet, safe-area 반영, header/footer sticky.
- Mobile landscape: toolbar는 한 줄 또는 overflow menu, body만 스크롤.
- 가상 키보드에서도 primary action 접근 가능.

### Workbench Drawer

- Root와 body를 함께 잠그고 scrollbar compensation을 보존한다.
- backdrop은 visual viewport 전체를 덮는다.
- inside click 유지, outside/Escape 닫기, opener focus 복원.
- 320, 390, 768, 844 landscape 회귀 테스트를 갖는다.

### Parameter Field

- label, unit, description, min/max/step, current/original value, validation message를 하나의 계약으로 묶는다.
- `Pristine`, `Modified`, `Invalid`, `Saving`, `Saved`, `Conflict` 상태를 제공한다.
- numeric input은 명시적 parse/format 규칙을 사용한다.

### Long-running Job

- pending/running/completed/failed/canceling/canceled/stale/reconnecting을 분리한다.
- determinate 값은 semantic progressbar, unknown 값은 단계와 마지막 갱신 시각을 표시한다.
- cancel은 confirmation과 idempotency를 가진다.

## Token migration 순서

1. 기존 값을 즉시 삭제하지 말고 semantic alias layer를 만든다.
2. Button/Input/Dialog/Drawer/Status부터 alias로 전환한다.
3. public/CMS/PFM의 hard-coded interaction size와 status color를 제거한다.
4. Feedback/Admin table에 adaptive variant를 적용한다.
5. lint/review rule로 신규 arbitrary interactive color/size/z-index를 제한한다.

## Governance

- Storybook 또는 동등한 component harness에 desktop, mobile, reduced-motion, keyboard 상태를 고정한다.
- PR 체크에 axe, focus order, 320px overflow, 200% zoom 수동 checklist를 넣는다.
- product terminology glossary와 locale coverage table을 소유한다.
- UI component를 추가할 때 loading/empty/error/permission/disabled/read-only 상태를 함께 정의한다.
- 실제 screen reader, contrast analyzer, mobile virtual keyboard 검증은 release QA에 포함한다.

