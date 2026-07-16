# Validation Report

## Command validation

| Check | Baseline | Final | Status |
|---|---|---|---|
| ESLint | PASS | `npm run lint` PASS, warning 0 | PASS |
| TypeScript | PASS | `npx tsc --noEmit` PASS | PASS |
| Strict scope | PASS | `npm run test:strict-scope` PASS | PASS |
| Vitest | 77 files / 421 tests PASS | 93 files / 479 tests PASS | PASS |
| Production build | 24/24 pages PASS | Next.js 15.5.19, 24/24 pages PASS | PASS |
| Dependency change | none | package manifests/lockfile unchanged | PASS |

Vitest stderr에는 기존 test-harness 성격의 React `act(...)`, mocked Next Image boolean attribute, 의도적으로 발생시킨 cancel failure log가 남지만 test failure는 없고 browser console에서는 재현되지 않았다.

## Browser runtime

- URL: `http://localhost:3100`
- Route under primary test: `/simulation2`
- Build mode: production (`npm run build`, `npm run start -- -p 3100`)
- Login: 제공된 일반 test account로 성공; credential은 문서/코드에 저장하지 않음.
- Console after route/interaction sweep: error 0, warning 0
- Hydration/runtime crash: 0
- New failed request/duplicate mutation: 관찰된 것 없음. 사용 가능한 Browser API에 network request recorder가 없어 UI completion, console, submit lock tests로 보완했다.

## Responsive matrix summary

| Viewport | Route | document width | Result |
|---|---|---:|---|
| 1440×900 | `/simulation2` | 1440/1440 | PASS; sidebar 336px, context 330px |
| 1280×800 | `/simulation2` | 1280/1280 | PASS; sidebar 336px, context 330px |
| 1024×768 | `/simulation2` | 1024/1024 | PASS; compact shell |
| 768×1024 | `/simulation2` | 768/768 | PASS; screenshot tool returned 473×1024 capture |
| 390×844 | `/simulation2` | 390/390 | PASS; drawer 331px, backdrop 390px |
| 320×568 | `/simulation2` | 320/320 | PASS; drawer 276px, backdrop 320px |
| 844×390 | `/simulation2` | 844/844 | PASS; compact landscape |

## Interaction and accessibility checks

- Left/right drawer: close control focus after animation, focus trap, outside click, Escape (component test), opener restore.
- Session tree: expander keeps selected URL unchanged; leaf selection closes mobile drawer and focuses workbench h1.
- Chat: draft remains across Chat→Parameters→Chat and was removed without send.
- Parameters: dirty status, Save enable, original value restore, Save disable, server preview read-only.
- Results: Overview, result row selection, summary/empty file state, nested Visualization, split mode aria-pressed.
- Contact: four labelled invalid controls, `aria-describedby`, live summary, first invalid focus.
- Publications: page 2 current, search produces 7 results without stale pagination, Clear returns page 1; 320 horizontal overflow 0.
- Board edit: regular authenticated user receives 403 before editor render.
- Feedback Sheet: regular user receives explicit role-denied alert.
- Home capability: native button open state, labelled detail region, close control, trigger focus restore.

## States not executed

- Actual Simulation Run and job creation: external compute/cost side effect.
- Chat/contact send, delete confirm, cancel, import: persistent mutation.
- Admin/Feedback internal editor: role unavailable.
- Completed VTK/WebGL and file upload failure states: fixture/browser upload unavailable.
- Offline/reconnect, real mobile keyboard, 200% zoom, screen reader, iOS/Android devices.

## Exceptions

- Original audit manifest lists 93 screenshots, but original PNG directory was absent at remediation time. Manifest metadata remains available.
- Home 844×390 DOM geometry and component tests passed; exact hero after capture was not retained. A truthful 844×390 Home research-video screenshot is preserved instead and P1-03 remains partial.
- Browser screenshot output for the 768×1024 DOM viewport was 473×1024; DOM geometry/overflow evidence remains authoritative for that row.
