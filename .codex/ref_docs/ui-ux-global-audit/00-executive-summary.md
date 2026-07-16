# PFM Frontend 전역 UI/UX 감사 — Executive Summary

## 결론

현재 제품은 public site의 일반 탐색과 `/simulation2` workbench의 세션 탐색·탭 전환·결과 empty/error 표현은 상당 부분 작동한다. 특히 mobile drawer의 outside-click, Escape, focus restore, backdrop hit area와 세션 삭제 확인 dialog, 탭 전환 시 chat draft 보존은 좋은 기반이다.

그러나 핵심 여정을 “안전하게 완료 가능”하다고 판정할 수는 없다. 사용자가 화면에서 편집·저장한 generated input file이 실제 job에 전달되는 authoritative input과 동일하다는 계약이 프론트엔드 코드에서 확인되지 않았다. 이는 잘못된 시뮬레이션을 실행할 수 있는 P0 데이터 정합성 문제다. 또한 Run은 입력 버전·수정 내역·예상 시간/비용을 최종 확인하는 commitment boundary 없이 job을 즉시 제출한다.

## Coverage

- 소스에서 발견한 UI page route: **25개** 전수 인벤토리 및 브라우저 진입 확인
  - 실제 page render 21개, redirect 4개
  - 별도 not-found state 1개 확인
- 모든 정의 route를 Desktop Large 1440×900과 Mobile 390×844에서 확인
- 핵심 화면은 1280×800, 1024×768, 768×1024, 320×568, 844×390 추가 검증
- screenshot: **93개**
- 인증 후 `/simulation2` 세션 목록, Chat, Parameters, Results Overview, Visualization empty state, mobile left/right drawer, secondary actions, session tree, rename, delete confirmation까지 직접 조작
- 외부 부작용을 피하기 위해 Run, chat send, job cancel, delete confirm, password reset submit은 최종 제출 직전까지만 검증

## Finding 분포

| Severity | 건수 | 의미 |
|---|---:|---|
| P0 Critical | 1 | 실행 입력 정합성과 실험 재현성 위험 |
| P1 High | 16 | 실행 안전성, mobile 실질 손상, 접근성, 상태·오류 복구 문제 |
| P2 Medium | 10 | 작업 효율, adaptive pattern, 일관성, 확장성 문제 |
| P3 Low | 2 | action hierarchy와 metadata/content polish |
| **Total** | **29** | systemic root cause 기준으로 중복 통합 |

## 가장 중요한 전역 문제 5개

1. **실행되는 입력의 authoritative version이 화면의 수정·저장 결과와 결합되지 않음.** 모든 시각 개선보다 먼저 P0-01을 해결해야 한다.
2. **실행 전 최종 review/confirm boundary가 없음.** AI 원본, 사용자 수정, 입력 버전, 예상 비용·시간을 확인하지 않고 Run이 즉시 제출된다.
3. **상태 모델이 사용자에게 충분히 정직하지 않음.** Parameter dirty 상태에서도 “Applied parameters”라고 표시되고, chat optimistic message와 feedback draft는 실패·전환 시 상태를 잘못 전달하거나 잃을 수 있다.
4. **semantic HTML, form labeling, canvas alternative, reduced motion이 전역 규칙으로 정의되지 않음.** Public card/filter, Research Areas canvas, VTK, Contact/Auth, rich editor에서 반복된다.
5. **반응형은 대체로 overflow를 억제하지만 adaptive 재구성이 불완전함.** mobile drawer의 15px white gutter, 844×390 Home hero의 고정 header overlap/핵심 CTA below fold, 320px Publications pagination clipping, mobile Asset Picker action 접근 불가가 실제 재현됐다.

## 즉시 우선순위

1. P0-01 authoritative input artifact/version/hash 계약을 frontend/backend 공동으로 확정한다.
2. P1-01 모든 Run 진입점을 동일한 pre-run review dialog로 수렴한다.
3. P1-02 drawer scroll lock을 `body`뿐 아니라 `documentElement`까지 포함해 15px root scrollbar gutter를 제거한다.
4. P1-03/P1-04/P1-10 mobile landscape hero, Asset Picker, narrow pagination을 주요 실물 viewport에서 우선 수정한다.
5. P1-11–16 parameter/job/chat/feedback/form/error 상태를 통합한 feedback/recovery 규칙으로 구조화한다.

## 제품의 강점

- Desktop navigation dropdown과 mobile navigation dialog의 Escape 닫힘·focus restore가 정상 작동한다.
- `/simulation2` mobile left/right drawer는 backdrop hit area, outside-click, Escape, focus restore, background inert/scroll lock 표현이 잘 구현되었다. 단, root scrollbar gutter만 남는다.
- Chat→Parameters→Chat 전환 후에도 입력 draft가 그대로 보존됐다.
- Session delete는 영향을 구체적으로 알리는 AlertDialog를 제공하고 Cancel이 안전하게 작동한다.
- Results mobile card의 technical details는 native `<details>`로 progressive disclosure되고, Visualization의 1/2/4 선택은 `aria-pressed`를 제공한다.
- Job monitor는 WebSocket과 polling fallback, race protection을 포함하고 있어 기술적 회복 기반은 좋다. 사용자-facing stale/reconnecting 표현을 추가할 필요가 있다.

## 근거 등급

- **ACTUAL**: 현재 브랜치의 실행 화면을 브라우저에서 직접 열고 조작·측정한 결과
- **SOURCE-ONLY**: 소스에서 상태·행동을 확인했지만 권한·테스트 데이터·부작용 제한으로 실제 재현하지 않은 결과
- **BLOCKED**: 현재 계정 권한이나 in-app Browser 기능 제한으로 해당 상태에 진입하지 못한 경우

## 제한사항

- 일반 테스트 계정은 `/simulation2/feedback-sheet`와 `/cmsl20043`에서 permission denied를 받았다. 권한 상태는 ACTUAL, 내부 탭·폼은 SOURCE-ONLY이다.
- 테스트 계정에 completed VTK result가 없어 실제 데이터를 이용한 WebGL 조작은 SOURCE-ONLY다.
- Codex in-app Browser가 file chooser를 지원하지 않아 `/viewer` upload 이후 상태는 BLOCKED/SOURCE-ONLY다. Empty entry state는 ACTUAL이다.
- 브라우저 zoom 200% 자체를 제어하는 capability가 없어 작은 CSS viewport 스트레스 테스트로 보완했다.

## 산출물

- 상세 finding: `05-findings.md`
- 우선순위 roadmap: `10-prioritized-roadmap.md`
- Screenshot manifest: `11-screenshot-manifest.csv`
- Screenshots: `screenshots/`
