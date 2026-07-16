# PFM Frontend UI/UX Remediation Summary

## 범위와 결론

- 감사 finding 29건 전체에 최종 상태를 지정했다.
- 실제 제품 코드는 25건을 대상으로 수정했다: `RESOLVED 9`, `PARTIALLY_RESOLVED 16`.
- 구현하지 못한 항목은 `BLOCKED 1`, `DEFERRED 3`이며 `NOT_REPRODUCED 0`, `OBSOLETE 0`이다.
- 새 dependency, backend/API 계약 변경, database 변경은 없다.
- 감사 원본 Markdown/CSV는 보존했다. 원본 문서는 PNG 93개가 있다고 기록하지만 현재 감사 경로에는 원본 `screenshots/`가 없었다. 동일 조건에 가까운 이전 실제 캡처 4개와 사용자 제보 캡처 1개를 `screenshots/before/`에 복사하고 이 차이를 manifest에 명시했다.

## 가장 중요한 사용자 경험 변화

1. Generated input은 서버가 만든 read-only preview로 한정하고, 모든 Run 진입점은 동일한 최종 검토 dialog와 최신 snapshot 재검증을 거치도록 했다. 입력 artifact version/hash 계약이 없어 이 finding은 부분 해결이다.
2. Mobile left/right drawer는 root와 body를 함께 잠그고 viewport 전체 backdrop을 사용한다. 320×568과 390×844에서 white gutter가 사라졌고, 외부 클릭·Escape·세션 선택으로 닫히며 정확한 trigger/heading으로 focus가 복원된다.
3. Parameter dirty 상태는 `Applied parameters`와 `Unsaved changes`를 구분한다. null/blank/deep equality와 원값 복귀가 일관되며, browser에서 30→31→30 변경 시 Save가 다시 disabled 되는 것을 확인했다.
4. Chat send 상태, job cancel confirmation, Feedback Sheet draft guard, route error/loading, admin fail-closed guard가 실패·중복·데이터 소실 경계를 명시한다.
5. Public cards/filters/forms/editor/carousels/canvas 대체 경로와 reduced-motion 정책을 보강하고 Publications의 page reset 및 320px pagination clipping을 해결했다.

## Adaptive/Responsive 결과

`/simulation2`를 1440×900, 1280×800, 1024×768, 768×1024, 390×844, 320×568, 844×390에서 실제 production build로 검사했다. 측정한 모든 viewport에서 `documentElement.scrollWidth === clientWidth`였다.

- Desktop sidebar default width: 336px (1280/1440에서 실제 측정)
- 390 drawer backdrop: x=0, right=390, width=390; sidebar width=331
- 320 drawer backdrop: x=0, right=320, width=320; sidebar width=276
- Mobile drawer open focus: visible `Collapse left/right panel`
- Outside click close focus: `Open left/right panel`
- Mobile session selection: drawer closes, selected session `<h1>` receives focus

Tablet Portrait의 DOM viewport/overflow 검증은 768×1024로 통과했지만 in-app Browser가 한 screenshot을 473×1024로 반환했다. 해당 PNG는 도구 출력 그대로 보존하고 manifest에 캡처 제약을 기록했다.

## 최종 검증

- ESLint: PASS, warning 0
- TypeScript: PASS (`npx tsc --noEmit`)
- strict scope: PASS
- Vitest: PASS, 93 files / 479 tests
- Production build: PASS, Next.js 15.5.19, static pages 24/24
- Browser console: error 0, warning 0
- Browser smoke: authentication, session selection/tree, Chat draft, Parameters dirty/revert, Results/Visualization, both drawers, Contact validation, Publications page reset, board 403 guard, Feedback Sheet permission state
- 실제 Run, message send, cancel, delete, Contact send는 외부 부작용을 피하기 위해 제출하지 않았다.

## 남은 핵심 위험

- 서버 artifact ID/version/hash와 job provenance 계약, 예상 runtime/cost API가 없다.
- Board app의 authoritative auth/backend가 Supabase인지 현재 PFM CMS API인지 repository 지침과 구현이 충돌한다.
- Admin/KMU_CMSL 권한 내부 UI, running/cancellable job, completed VTK, upload failure fixture를 사용할 수 없다.
- 200% zoom, iOS Safari/Android Chrome, 실제 virtual keyboard와 screen reader는 별도 실기기 검증이 필요하다.
- Home 844×390은 DOM geometry와 source/component test를 통과했지만 정확한 hero 상태의 after screenshot을 남기지 못해 P1-03을 부분 해결로 유지했다.

## Git 상태

Codex는 commit, push, stage를 실행하지 않았다. 작업 중 별도의 Git client/automation이 branch를 `6874335 (save)`로 commit/push했으며 이를 되돌리지 않았다. 최종 handoff에는 그 이후의 추가 로컬 변경 9개가 남아 있다.
