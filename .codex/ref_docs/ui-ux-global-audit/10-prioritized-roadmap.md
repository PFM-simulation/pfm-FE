# PFM Frontend UI/UX 우선순위 Roadmap

## 우선순위 원칙

1. 결과의 신뢰성과 실행 안전성을 visual polish보다 먼저 해결한다.
2. 잘못된 실행·데이터 손실·권한 노출을 막는 작업을 첫 release gate로 삼는다.
3. ACTUAL로 재현된 mobile blocker를 SOURCE-ONLY polish보다 우선한다.
4. 개별 page patch보다 state, overlay, form, feedback 규칙을 공유 component/token으로 고친다.
5. 각 phase는 “코드 변경”이 아니라 사용자가 검증 가능한 결과를 얻었을 때만 완료된다.

---

## 0. 안전성 게이트 — 즉시, 다른 Run/Input UI 변경 전

### 0.1 Authoritative input artifact 계약

- **Findings:** P0-01
- **User value:** 화면에서 확인한 입력과 실제 시뮬레이션 입력이 동일하다는 보장, 실험 재현성
- **Scope:** L, frontend + backend API + persistence + migration
- **Prerequisites:**
  - generated input의 authoritative owner가 simulation record인지 별도 artifact인지 결정
  - immutable version, hash algorithm, concurrent edit/stale policy 확정
  - 기존 simulation/job 호환 정책
- **Work:**
  - Save가 server artifact revision을 생성하고 `artifactId/version/hash`를 반환
  - job submit이 해당 revision을 명시적으로 참조
  - job detail/result provenance에 input revision 기록
  - version mismatch에서 fail-closed
- **Risk:** 이전 job의 provenance를 알 수 없음, API migration 중 frontend/backend 불일치, local cache와 server revision 경쟁
- **Completion criteria:**
  1. `수정 → 저장 → reload → 실행 → job input 다운로드`가 byte-equivalent다.
  2. Stale version submit이 server에서 거부되고 UI가 재검토를 요구한다.
  3. Job/result에서 artifact id/version/hash를 조회할 수 있다.
  4. 실행 입력 정합성 integration/E2E test가 merge gate에 포함된다.

---

## 1. 즉시 수정할 P0/P1 — 핵심 여정 안정화

### 1.1 Pre-run review와 중복 제출 방지

- **Findings:** P1-01, P1-11, P1-12
- **User value:** 실행 전 마지막 실수 방지, 실행 중 상태 신뢰성, 안전한 중단
- **Scope:** L
- **Prerequisites:** Phase 0의 input version/hash, 예상 시간/비용 API 제공 가능 여부, job idempotency key
- **Work:**
  - header/Parameters/context Run을 동일한 review dialog로 수렴
  - input version, changed parameters, validation, time/cost 표시
  - semantic progress, current phase, last update, stale/reconnecting 표시
  - cancel confirmation과 pending lock
- **Risk:** 확인 단계가 너무 길어져 반복 사용자의 효율을 떨어뜨릴 수 있음. 단, 확인 생략 옵션은 실행 위험도와 role 정책 없이 추가하지 않음.
- **Completion criteria:** confirm 전 request 0건, double-click에 job 1건, version mismatch fail-closed, cancel pending duplicate 0건, keyboard-only complete.

### 1.2 Parameter 정합성과 편집 provenance

- **Findings:** P1-11
- **User value:** 단위·범위·변경 여부를 알고 값을 검토하며 AI 원본과 수정값을 구분
- **Scope:** L
- **Prerequisites:** parameter schema에 unit/range/step/required/source metadata
- **Work:** schema-driven field presenter, locale-safe numeric draft, pristine/dirty deep comparison, field-level reset/diff, null semantics 정의
- **Risk:** backend schema가 parameter별 제약을 제공하지 않으면 frontend hard-code가 다시 부채가 됨
- **Completion criteria:** invalid value Save/Run 차단, revert 시 pristine, unit/range 100% 노출, AI original↔current diff 검증.

### 1.3 Auth guard와 데이터 손실 방지

- **Findings:** P1-05, P1-13, P1-14
- **User value:** 권한 없는 editor 노출 방지, chat/feedback에서 사용자 입력 유실 방지
- **Scope:** M/L
- **Prerequisites:** public/board 인증 경계와 `/simulation2` 인증의 분리 유지, role source of truth
- **Work:**
  - board edit deep-link route guard와 return URL
  - chat message sending/sent/failed/retry model, idempotency
  - Feedback dirty navigation guard와 draft persistence
- **Risk:** 게시판 앱과 PFM 시뮬레이션 앱의 token/session이 서로 충돌하면 안 됨
- **Completion criteria:** unauth editor request 0건, login return path 복귀, failed chat이 sent로 남지 않음, Feedback 전환·refresh에 draft 보호.

---

## 2. 1차 UI 안정화 — ACTUAL responsive blocker와 공통 feedback

### 2.1 Drawer root scroll lock 수정

- **Findings:** P1-02
- **User value:** drawer open 시 배경의 white line/깨짐 제거, modal과 같은 완결된 focus
- **Scope:** S/M
- **Prerequisites:** 현재 `PfmWorkbenchLayout` drawer lock lifecycle 및 Radix/inert 역할 확인
- **Work:** `documentElement`+`body` root scroll lock, scrollbar compensation, visual viewport/safe area 검증
- **Risk:** desktop scrollbar compensation에 의한 layout shift, iOS body lock regression, nested drawer internal scroll 차단
- **Completion criteria:**
  - 320×568/390×844에 white gutter 0px
  - open/close CLS 없음
  - root scroll position 보존
  - outside-click, Escape, focus trap/restore 기존 test 유지

### 2.2 Short-height landscape Home hero 재구성

- **Findings:** P1-03
- **User value:** landscape 첫 화면에서 제목과 핵심 CTA를 즉시 파악
- **Scope:** M
- **Prerequisites:** global fixed header 실측 높이/token, short-height breakpoint 정책
- **Work:** header-safe offset, short-height typography/spacing, compact CTA layout, background crop/contrast
- **Risk:** 과도한 축소로 touch target이 44px 미만이 되거나 portrait가 회귀할 수 있음
- **Completion criteria:** 844×390 initial viewport에 full h1+primary CTA, fixed header overlap 0, portrait↔landscape orientation 안정, 4-view visual regression.

### 2.3 CMS Asset Picker와 Publications narrow blocker

- **Findings:** P1-04, P1-09, P1-10
- **User value:** mobile에서 asset 선택과 게시물 편집 완료, 검색/페이지 상태의 정확성
- **Scope:** M
- **Prerequisites:** canonical full-height mobile dialog pattern
- **Work:** Asset Picker internal scroll+sticky action bar, query/year change page reset, compact/wrapping pagination
- **Risk:** nested portal scroll, virtual keyboard, long localized labels
- **Completion criteria:** 320/390/844-landscape에 asset action 접근; page 2 filter에 정확한 결과; 320px Previous/Next 100% viewport 내.

### 2.4 공유 loading/empty/error/permission state

- **Findings:** P1-16
- **User value:** 로딩, 데이터 없음, 권한 없음, 네트워크 실패를 구분하고 복구
- **Scope:** L
- **Prerequisites:** error taxonomy, retryable/non-retryable 기준, route boundary strategy
- **Work:** route `loading/error` boundary, feature state component, retry, stale/revalidate indicator
- **Risk:** 하나의 전역 error가 부분 실패를 모두 가려버리는 over-broad boundary
- **Completion criteria:** timeout/empty/401/403/404/500 fixture가 모두 다른 안내와 recovery action을 보임.

---

## 3. Mobile 및 adaptive UI 개선

### 3.1 Session tree와 drawer navigation model

- **Findings:** P2-01, P2-02, P2-03
- **User value:** expand와 select를 예측하고, 선택 후 작업 화면으로 즉시 복귀, 대량 session/simulation 탐색
- **Scope:** M/L
- **Prerequisites:** tree keyboard pattern, pagination/cursor API
- **Work:** expander/select target 분리, leaf-select auto-close/focus, simulation pagination, source별 loading/error
- **Risk:** 클릭 영역 분리로 도리어 touch target이 작아질 수 있음
- **Completion criteria:** expand 시 URL 불변, select 시 drawer close+heading focus, 100개 초과 데이터 탐색, source 하나의 loading이 전체를 lock하지 않음.

### 3.2 Feedback sheet adaptive representation

- **Findings:** P2-04, P1-14
- **User value:** tablet/mobile에서 row identity를 잃지 않고 편집·저장
- **Scope:** L
- **Prerequisites:** admin/authorized test role, 실제 wide schema/max columns fixture
- **Work:** row-card 또는 frozen key column, scroll affordance, cell accessible name, row-level dirty/save/error
- **Risk:** desktop spreadsheet 효율과 mobile card 편집 효율의 trade-off
- **Completion criteria:** authorized role로 768×1024/390×844/844×390에서 row create-edit-save-filter 완료, dirty data loss 0.

### 3.3 Viewer adaptive/recovery states

- **Findings:** P2-10, P1-07
- **User value:** supported file을 예측 가능하게 열고 parse/render 실패에서 복구
- **Scope:** L
- **Prerequisites:** browser upload E2E harness, valid/malformed/large VTI fixtures, real result fixture
- **Work:** staged progress/cancel, error location, retry/replace, data-table fallback, mobile control alternative
- **Risk:** main-thread parse/render freeze, file memory pressure
- **Completion criteria:** fixture 4종의 deterministic state, cancel/retry, WebGL unavailable fallback, keyboard-only field/reset 조작.

---

## 4. Interaction 일관성과 접근성

### 4.1 Semantic interaction conversion

- **Findings:** P1-06, P1-15, P2-05, P2-06
- **User value:** keyboard/screen reader/autofill 환경에서 public 탐색, editor, Contact/Auth 완료
- **Scope:** L
- **Prerequisites:** canonical LinkCard/ToggleCard/Filter/Field/Toolbar patterns
- **Work:** clickable DIV→link/button, focus return, filter selected state, visible labels/autocomplete/live errors, rich editor toolbar semantics, main/h1 hierarchy
- **Risk:** wrapper를 button/link로 바꾸며 nested interactive element가 생기지 않도록 component 구조 재설계 필요
- **Completion criteria:** keyboard-only route journey, focus-order snapshot, automated axe, coarse target 44px, modal opener focus restore.

### 4.2 Visualization의 동등한 조작·정보 경로

- **Findings:** P1-07, P1-08, P2-08
- **User value:** pointer·motion·WebGL 제약에 관계없이 research/result 정보 접근
- **Scope:** L/XL
- **Prerequisites:** real completed VTK fixture, 색상 외 상태 표시 규칙, reduced-motion policy
- **Work:** semantic list/table alternative, keyboard field/timestep/probe/reset, text status, reduced motion, carousel state/pause
- **Risk:** canvas와 alternative DOM state가 엇갈리는 이중 state source
- **Completion criteria:** 단일 state model에서 canvas+semantic view 동기화, reduced-motion에 perpetual animation 0, WebGL 없이도 핵심 값 조회.

### 4.3 용어와 action hierarchy 정리

- **Findings:** P2-07, P3-01, P3-02
- **User value:** Run/Save/Applied/Sheet의 의미를 일관되게 파악하고 현재 page를 식별
- **Scope:** M
- **Prerequisites:** product owner의 generated-input action 결정, locale/content glossary
- **Work:** domain/action/status glossary, Copy/Download 의사결정, localized metadata/lang
- **Risk:** 문구만 변경하고 실제 state contract가 안 바뀌면 오해가 더 커짐. P0/P1 state 수정 후 적용.
- **Completion criteria:** glossary lint/review, locale별 metadata, 동일 개념의 표현 일치, action set 기획 승인.

---

## 5. 디자인 시스템 구조화

### 5.1 Semantic token과 canonical adaptive component

- **Findings:** P2-09, P1-02, P1-03, P1-04, P1-10의 재발 방지
- **User value:** 화면별로 다른 breakage를 줄이고 일관된 크기·상태·피드백을 제공
- **Scope:** XL, incremental
- **Prerequisites:** current hard-coded value inventory, public/PFM app의 시각 변형 허용 범위
- **Work:**
  - semantic colors, typography, spacing, radius, shadow, z-index, motion token
  - Button/Input/Dialog/Drawer/Table/Card의 size/state/adaptive variants
  - overlay/root-scroll-lock utility와 viewport test contract
  - 신규 arbitrary interactive values의 review/lint rule
- **Risk:** 한 번에 전면 교체하면 visual regression 범위가 너무 커짐
- **Completion criteria:** feature별 순차 migration, canonical component visual/a11y tests, 신규 duplicate pattern 0, screenshot diff 승인.

### 5.2 회귀 검증 메트릭

- **Findings:** 전체, 특히 P0-01/P1-02/P1-03/P1-04/P1-09/P1-10
- **User value:** 수정한 adaptive/accessibility/state behavior가 후속 변경에서 다시 깨지지 않음
- **Scope:** M/L
- **Work:**
  - 1440×900, 1280×800, 1024×768, 768×1024, 390×844, 320×568, 844×390 viewport matrix
  - focus/keyboard/aria state assertions
  - empty/error/permission/stale/dirty fixtures
  - visual regression for drawer gutter, landscape hero, Asset Picker, pagination
  - API call-count assertion for Run/chat/cancel
- **Risk:** 데이터에 의존하는 flaky E2E. Stable fixture/test account와 side-effect-isolated backend가 필요.
- **Completion criteria:** 핵심 journey가 viewport×keyboard×state matrix에서 deterministic하게 통과하고 CI artifact로 screenshot을 남김.

---

## 6. 장기 UX 개선

### 6.1 실험 provenance, compare, rerun

- **Related findings:** P0-01, P1-01, P1-11
- **User value:** AI 제안→사용자 수정→실행 snapshot→결과를 재현하고 두 실행을 비교
- **Scope:** XL
- **Prerequisites:** Phase 0 artifact/version, parameter schema, result metadata
- **Work:** immutable run snapshot, AI/user diff, rerun-as-new, side-by-side parameter/result compare, data lineage
- **Risk:** “동일 실행”의 정의에 solver/runtime/environment version이 누락될 수 있음
- **Completion criteria:** 과거 job의 input, parameter, solver/runtime version, result를 하나의 provenance view에서 확인하고 immutable snapshot으로 rerun.

### 6.2 실제 연구자 usability study

- **Related findings:** P1-01, P1-11, P1-12, P2-04, P2-07
- **User value:** 기술적으로 올바른 파라미터 표시가 실제 연구 workflow에서 이해·검토·재현 가능한지 확인
- **Scope:** M research + follow-up implementation
- **Prerequisites:** representative novice/expert personas, safe sandbox jobs, task protocol
- **Study tasks:** natural-language request, clarification, parameter review/edit, pre-run review, failure recovery, result interpretation, history rerun/compare
- **Measures:** completion, critical error, time, backtracking, confidence, parameter provenance comprehension
- **Completion criteria:** severity별 관찰 결과가 backlog과 단어/검증 기준으로 전환되고 개선 후 반복 study를 수행.

---

## 권장 의존성

```text
P0 authoritative input contract
  └── Pre-run review / execution provenance
        ├── Parameter diff and validation
        ├── Safe submit / progress / cancel
        └── History compare and rerun

Shared overlay + viewport contract
  ├── Drawer gutter fix
  └── Mobile Asset Picker

Shared semantic/form/state components
  ├── Public card/filter accessibility
  ├── Contact/Auth/editor accessibility
  └── Loading/error/permission/recovery states
```

## 배포 전 완료 판정 체크리스트

- P0/P1의 acceptance criteria가 automated test 또는 재현 절차로 모두 검증됐다.
- 7개 viewport에서 핵심 journey의 overflow, clipping, overlay, orientation을 재검사했다.
- Keyboard-only로 login→session select→chat draft→parameter review→pre-run cancel까지 완료한다.
- Run/cancel/chat retry의 network call count가 의도한 횟수와 일치한다.
- Error/empty/permission/stale/dirty state가 서로 구분되고 recovery action이 있다.
- 320/390 drawer의 white gutter가 없고 outside-click/Escape/focus restore가 계속 통과한다.
- 844×390 Home hero에서 heading과 primary CTA가 initial viewport에 보인다.
- 감사에서 SOURCE-ONLY/BLOCKED였던 Feedback, VTK, Viewer upload을 권한/픽스처가 있는 환경에서 추가 검증했다.
