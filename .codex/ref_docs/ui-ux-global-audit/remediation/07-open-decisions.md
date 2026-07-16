# Open Decisions and Blockers

## OD-01 — Authoritative execution artifact

- 관련: P0-01, P1-01
- 필요 결정: parameter snapshot과 generated input에 immutable artifact ID, version, hash를 부여하고 job이 그 artifact를 참조할지 확정.
- 현재 대응: local editing 제거, server preview, submit 직전 refetch/mismatch fail-closed.
- 추천: backend가 signed/immutable artifact metadata와 job provenance를 반환하고 pre-run review에 표시.

## OD-02 — Runtime/resource/cost disclosure

- 관련: P1-01
- 현재 API에 예상 runtime/cost/cancel cutoff가 없다.
- 추천: 값이 없음을 숨기지 말고 backend contract가 생길 때까지 `Unavailable`로 명시.

## OD-03 — Board authentication authority

- 관련: P1-05
- repository 지침은 board/Supabase 분리를 요구하지만 현재 source는 PFM token과 CMS API를 사용한다.
- 현재 대응: editor는 authorization 전에 render하지 않고 fail-closed 403/error를 표시.
- 추천: product/backend owner가 Supabase와 PFM CMS 중 authoritative 경계를 문서화한 뒤 guard/token storage를 단일화.

## OD-04 — Role-enabled QA

- 관련: P1-04, P1-14, P2-04
- blocker: 일반 계정은 Admin/KMU_CMSL 내부 UI에 접근할 수 없다.
- 추천: disposable admin 및 KMU_CMSL seed account를 제공해 Asset Picker, Feedback draft/import/export, table reflow를 실제 검증.

## OD-05 — VTK and running job fixtures

- 관련: P1-07, P1-12, P2-10
- blocker: completed VTK, malformed/large upload, running/cancellable/reconnecting job fixture가 없다.
- 추천: non-billable fixture와 upload 가능한 E2E harness를 제공.

## OD-06 — Deferred findings

- P2-03: 100-item simulation history/data-source loading 분리에는 product pagination/retention 결정 필요.
- P2-09: semantic token 전면 통합은 범위와 regression이 커 별도 migration 필요.
- P3-02: route metadata와 locale/document lang 동기화는 i18n policy 결정 필요.

## OD-07 — Manual platform acceptance

- Browser 200% zoom, iOS Safari, Android Chrome, virtual keyboard, screen reader gesture, physical GPU/WebGL은 별도 manual matrix가 필요하다.
- P1-03 Home landscape는 source/DOM evidence가 있으나 exact hero after screenshot을 다시 확보해야 한다.
