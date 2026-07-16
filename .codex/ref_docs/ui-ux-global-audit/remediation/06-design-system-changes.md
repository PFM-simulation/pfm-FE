# Design System Changes

## Tokens and global policy

- 기존 PFM semantic variables(`--pfm-surface`, `--pfm-border`, `--pfm-text`, `--pfm-shadow-overlay`, `--pfm-transition`, touch target)를 우선 사용했다.
- `prefers-reduced-motion: reduce`에서 global smooth scroll, animation iteration/duration, transition duration을 제한한다.
- 새 breakpoint나 dependency를 추가하지 않았다. 기존 Tailwind와 workbench media query를 유지했다.

## Shared behavior

- Workbench drawer: viewport portal backdrop, html/body lock, inert background, focus return, 44px compact close controls.
- Route boundaries: 공통 loading/error/retry surface.
- Auth guard: `loading | anonymous | forbidden | authorized | error` 상태와 fail-closed timeout.
- Forms: visible label, name/autocomplete/inputMode, `aria-invalid`, `aria-describedby`, live error summary, first-error focus.
- Carousel: current/total live text, named navigation, explicit autoplay control, reduced motion.
- Rich editor: toolbar/editor name, pressed state, duplicate extension 제거, coarse target.

## Domain component variants

- Parameter 상태를 Applied/Unsaved로 분리하고 dirty 설명을 추가했다.
- Chat delivery 상태를 sending/sent/failed로 분리하고 failed message의 draft restore action을 제공한다.
- Generated input preview는 editable surface가 아니라 server read-only disclosure/download action이다.
- Session tree expander와 selection을 독립 control로 분리했다.
- Public cards/filters는 keyboard 가능한 native button/link로 전환했다.

## Motion

- shared `usePrefersReducedMotion`이 OS preference change를 실시간 반영한다.
- Lenis, GSAP/Framer wrappers, video, canvas/WebGL, reactbits component, carousel consumers에서 static/reduced path를 사용한다.
- drawer transition은 상태 이해를 돕는 180ms motion을 유지하고, focus는 transition 완료 또는 220ms fallback 후 확정한다.

## Migration/risk

- semantic token consolidation은 이번 범위에서 전체 재작성하지 않았다(P2-09 deferred).
- feature별 fallback CSS variable/hard-coded value가 일부 남아 있다.
- common focus/motion changes는 route-wide regression 위험이 있어 component test와 public/workbench browser sweep으로 확인했다.
