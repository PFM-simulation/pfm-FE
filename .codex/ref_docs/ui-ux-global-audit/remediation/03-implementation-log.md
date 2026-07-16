# Implementation Log

## Batch 1 — 실행 입력과 commitment boundary

- Finding: P0-01, P1-01, P3-01
- 재현: 감사에서 local generated input과 Run payload 사이 version contract가 확인되지 않았고 Run이 즉시 제출됐다.
- 근본 원인: 화면용 local file state와 backend authoritative parameter/job state가 분리돼 있었고 공통 Run gate가 없었다.
- 수정: `GeneratedInputFileCard`를 서버 preview/read-only/download로 축소했다. `PreRunReviewDialog`를 추가하고 모든 Run entry를 최신 simulation/parameter/input preview 재조회와 conflict 검사 뒤 하나의 submit 함수로 수렴했다. submit lock과 opener focus restore를 추가했다.
- 선택: 존재하지 않는 artifact metadata를 추정하지 않고 `unavailable`로 명시한다.
- 검증: component tests에서 mismatch/network fail-closed, duplicate submit, disabled confirm를 검사했다. 실제 비용이 발생할 수 있어 browser는 Run 직전까지만 확인했다.
- 결과: frontend safety는 개선됐지만 backend version/hash/provenance 계약 부재로 부분 해결.

## Batch 2 — Workbench adaptive shell과 drawer

- Finding: P1-02, P2-01, P2-02
- 재현: 390/320 drawer에서 root scrollbar gutter가 backdrop 바깥 흰 줄로 남았다. expander가 선택까지 수행하고 mobile leaf 선택 후 drawer가 남았다.
- 근본 원인: body-only lock, client-width backdrop, 결합된 tree action, 선택 성공 signal 부재.
- 수정: html/body scroll lock, viewport portal backdrop, inert background, outside pointer/Escape close, leaf selection signal, expander/selection 분리. Desktop sidebar default를 336px로 설정했다. 전환 중 focus 손실을 막기 위해 visible close control ref와 transition-end/220ms fallback을 함께 적용하고 stale timer를 정리한다.
- 대안: drawer 자체를 Radix Sheet로 교체하는 안은 상태 보존/회귀 범위가 커서 사용하지 않았다.
- 테스트: layout component 15 tests; 320/390 실제 backdrop geometry, focus, outside close; 7 viewport overflow; mobile selection focus; expander URL 불변.
- 결과: P1-02, P2-01, P2-02 해결.

## Batch 3 — Parameter, chat, job/result state

- Finding: P1-11, P1-12, P1-13
- 수정: parameter deep equality/null/blank 처리, dirty/applied status, local draft recovery; chat sending/sent/failed와 failed bubble draft restore; semantic progressbar, cancel confirmation, duplicate cancellation lock, partial-result warning.
- 브라우저: completed session에서 Parameters 30→31→30, server input preview, Results overview/result selection/Visualization 1↔2 split, Chat tab draft preservation 후 제거를 확인했다.
- 제한: 실행 중 reconnect/stale fixture와 cancellable job이 없어 P1-11/P1-12는 부분 해결. P1-13은 source/component regression으로 해결.

## Batch 4 — Feedback, CMS, board/auth

- Finding: P1-04, P1-05, P1-14, P1-16, P2-04, P2-05
- 수정: asset dialog internal scroll/sticky action/coarse target/focus restore; Feedback sheet dirty guard, beforeunload, response sequencing, row error association, stable scroll affordance; Tiptap toolbar/editor accessible name/state; board edit fail-closed guard와 safe `next` redirect; route loading/error boundary; auth request 8-second fail-closed timeout.
- 브라우저: 일반 계정 board edit는 editor 없이 403을 표시했고 Feedback Sheet는 permission state를 표시했다. 권한 내부 UI는 확인할 수 없었다.
- 결과: editor와 guard의 관찰 가능한 부분은 개선됐지만 role-enabled 내부 UI와 board backend authority가 남아 부분 해결.

## Batch 5 — Public accessibility, adaptive UI, motion

- Finding: P1-03, P1-06–10, P1-15, P2-06–08
- 수정: Home compact-height hero/capability controls; native card/link/button semantics; member modal focus restore; Introduction semantic list와 heading/landmark; Publications page normalize/compact pagination; Contact/Login label/name/autocomplete/error/live/focus; carousel current/total/live/autoplay control; shared reduced-motion hook와 animation/video/WebGL consumers.
- 브라우저: Home capability open/close, Contact empty validation first-error focus, Publications page 2→search reset→clear page 1, 320 overflow 0을 확인했다.
- 제한: exact 844×390 hero screenshot과 200% zoom/real device가 없어 P1-03/P1-08은 부분 해결.

## Batch 6 — 최종 browser regression

- Production server: `next start -p 3100`
- 계정: 제공된 일반 test account, 자격 증명은 산출물에 기록하지 않음.
- 안전 경계: Run/chat/contact/cancel/delete/import는 최종 제출하지 않음.
- 실제 확인: 7 viewports; left/right drawer; tree expander/selection; tabs/draft; parameter dirty/revert; result/visualization; Contact errors; Publications page reset; board 403; feedback permission; console.
- Browser console: warning/error 0.

## Batch 7 — 최종 QA와 handoff

- Full test: 93 files, 479 tests PASS.
- Build: PASS, 24/24 static pages.
- `git diff --check`: whitespace error 없음(CRLF 안내만 존재).
- credential scan, dependency/lockfile, added-comment scan을 최종 검토한다.
- 보고서와 before/after/comparison screenshot을 remediation 경로에 생성했다.
