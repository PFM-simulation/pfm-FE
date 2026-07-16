# 미해결 질문, 충돌, Blocker

## 1. 제품 의사결정 필요

### OQ-01 — Run은 어떤 input version을 실행하는가?

`GeneratedInputFileCard`는 local save된 input 표현을 보여줄 수 있지만 Run 경로는 simulation ID를 제출한다. 화면에서 표시·저장한 input file이 authoritative한가, backend가 저장된 parameter에서 input을 다시 만드는가? 사용자가 검토한 값과 실제 실행값이 동일함을 증명하는 하나의 version contract가 필요하다.

### OQ-02 — 최종 Run review는 무엇을 공개해야 하는가?

모든 Run에 confirmation이 필요한가, 예상 비용·시간이 임계값을 넘는 job에만 필요한가? Input version, 변경 field, validation 상태, 예상 runtime, resource/cost 영향, cancel 제한 중 무엇을 반드시 확인해야 하는지 결정해야 한다.

### OQ-03 — AI 값과 사용자 수정값을 어떻게 구분하는가?

현재 Parameters는 AI 생성값, persisted value, 저장되지 않은 사용자 수정값, 실제 execution value를 명확히 구분하지 않는다. 과학적 재현성을 위해 어떤 비교, provenance, restore 동작이 필요한가?

### OQ-04 — Session tree chevron의 의도는 무엇인가?

ACTUAL nested chevron interaction은 한 action에서 expand와 navigation/selection을 함께 수행할 수 있다. Chevron은 expand/collapse만 하고 row/title이 select해야 하는가, 결합 동작이 의도된 것인가?

### OQ-05 — Mobile selection 후 workspace drawer를 닫아야 하는가?

Simulation을 선택하면 URL과 background content가 바뀌지만 drawer는 열린 채다. 선택 성공 시 drawer를 닫을지, 새 context를 announce할지, multi-selection을 위해 계속 열어둘지 결정해야 한다.

### OQ-06 — Mobile에 Run entry point가 세 개인 이유는 무엇인가?

Ready-to-run mobile 상태에는 header, Parameters, context area 세 곳에 Run이 있다. Authoritative action을 하나로 지정하고 나머지는 status link로 바꾸거나 제거할지 결정해야 한다.

### OQ-07 — Publications filtering 계약은 무엇인가?

Filter/search 변경 시 pagination을 항상 page 1로 reset해야 하는가? 현재 ACTUAL 동작은 page 2에서 match 1개를 보고하면서 결과는 보여주지 않는다.

### OQ-08 — Feedback Sheet draft 정책은 무엇인가?

SOURCE-ONLY 조사에서 sheet/filter 변경이나 refresh 시 dirty row state를 잃을 수 있다. Autosave, explicit save, 전환 전 confirmation, local draft recovery 중 어떤 정책을 사용할지 결정해야 한다.

### OQ-09 — Simulation history 최대 수 정책은 무엇인가?

UI/source 경로는 simulation을 처음 100개로 제한하거나 100개만 요청한다. 100개가 제품 retention limit인가, pagination이 필요한 page size인가, 임시 구현 제한인가?

## 2. 인증·아키텍처 충돌

### OQ-10 — Board backend authority 충돌

Repository 지침은 board app이 Supabase를 사용하며 PFM Simulation backend와 분리되어야 한다고 설명한다. 현재 board/CMS source는 PFM sessionStorage token과 `/api/v1/cms/*`를 사용한다. 어느 구조가 authoritative하며 frontend가 어떤 인증 경계를 보장해야 하는가?

### OQ-11 — 비인증 edit deep link가 의도된 것인가?

News와 Gallery edit route는 frontend admin guard 없이 전체 editor form을 render한다. 이후 asset request에서 authorization error가 난다. Route render 전에 redirect할지, permission view를 보여줄지, 문서화된 public draft mode를 지원하는지 결정해야 한다.

### OQ-12 — Admin과 Feedback Sheet role은 어떻게 다른가?

`/cmsl20043`은 active admin을 요구하고 `/simulation2/feedback-sheet`는 admin 또는 `kmu_cmsl`을 허용한다. 이 role model이 의도적으로 분리된 것인가? Navigation visibility, route entry, read, edit, import, export별 role matrix가 필요하다.

## 3. 디자인·요구사항 충돌

### OQ-13 — 제공된 UI feedback PPT가 아직 normative한가?

PPT는 chat icon 제거/재배치, 두 요소를 한눈에 노출, visible field 8/10, Input download 이동, Copy 제거를 요구한다. 현재 승인된 요구사항과 새 workbench에서 대체된 항목을 구분해야 한다.

### OQ-14 — 언어 정책은 무엇인가?

Global language control을 전환해도 UI chrome과 technical content가 일관되게 localization되지 않는다. 어떤 domain term은 영어로 유지하고 어떤 control은 번역하며 bilingual CMS content의 fallback을 어떻게 표시할지 결정해야 한다.

### OQ-15 — 접근성 목표는 무엇인가?

WCAG 버전과 conformance level을 확정해야 한다. WCAG 2.2 AA를 권장한다. 이 결정은 touch target, focus, motion, error announcement, canvas alternative, acceptance test에 영향을 준다.

### OQ-16 — Motion 정책은 무엇인가?

Lenis scrolling, WebGL loop, video, Framer Motion, 기타 transition을 하나의 reduced-motion contract가 관리하지 않는다. 어떤 motion이 필수인지, 무엇을 비활성화할 수 있는지, rich surface별 static alternative가 무엇인지 결정해야 한다.

### OQ-17 — 낮은 높이의 hero는 무엇을 우선해야 하는가?

Home과 Introduction은 844 × 390에서 clipping된다. Global header, heading, supporting copy, CTA, 장식/video media의 compact-height 우선순위를 정해야 한다.

## 4. 테스트 데이터·기술 확인 질문

### OQ-18 — 안전한 comprehensive simulation seed를 제공할 수 있는가?

비용을 발생시키지 않는 다음 예시가 필요하다: GeneratedInputFileCard, successful VTK output, active progress, cancellable job, failed job with retry, stale/disconnected 상태, 긴 parameter 값, result comparison.

### OQ-19 — Role-enabled 감사 계정을 제공할 수 있는가?

Admin 계정과 `kmu_cmsl` 전용 계정이 필요하다. 이를 통해 role 동작을 분리해 확인하고 admin 8개 tab과 Feedback Sheet table/edit 상태를 전수 검증할 수 있다.

### OQ-20 — Viewer upload 제약은 무엇인가?

허용 extension/MIME type, 최대 크기, parser timeout, memory 정책, malformed file 처리, large-file progress, cancel, 사용자 error taxonomy를 문서화해야 한다.

### OQ-21 — Reconnect와 stale 상태에서 무엇을 보장하는가?

Chat, parameter save, job progress, result retrieval 연결이 끊길 때 기대 동작을 정의해야 한다. 자동 retry, stale timestamp, draft 보존, manual recovery 중 무엇이 필요한가?

### OQ-22 — Drawer scrollbar gutter를 어떻게 처리할 것인가?

390 × 844에서 modal backdrop은 약 375px document client width를 덮지만 약 15px 흰색 root scrollbar gutter가 남는다. Simulation shell에서 root scrollbar를 완전히 없앨지, root scroll lock/background painting으로 해결할지 확인해야 한다.

## 5. 현재 검증 Blocker

### B-01 — Admin 내부 기능

- 대상: `/cmsl20043`, `/cmsl2004`, `/cmsl20042`
- 원인: 제공된 계정이 active admin이 아님
- 확인: redirect와 permission-restricted 상태
- 미확인: admin tab 8개, CRUD form, asset flow, validation, table, loading/error/success 상태

### B-02 — Feedback Sheet 내부 기능

- 대상: `/simulation2/feedback-sheet`
- 원인: 제공된 계정에 admin/`kmu_cmsl` 권한이 없음
- 확인: role-denied 상태
- 미확인: sheet navigation, filter, 860–980px table, cell editing, dirty-state loss, import/export, tablet/mobile 동작

### B-03 — Viewer upload와 visualization

- 대상: `/viewer`
- 원인: In-app Browser가 file chooser upload를 지원하지 않음
- 확인: dynamic load 완료, upload entry, empty state, desktop/mobile layout
- 미확인: valid/invalid/large upload, progress, parser error, VTK control, render failure, keyboard/touch visualization

### B-04 — Simulation state/data 부족

- 계정에 없는 상태: 접근 가능한 successful VTK result, running/cancellable job, GeneratedInputFileCard, 의도적인 disconnect/reconnect, maximum-history 상태
- 안전한 seed가 제공될 때까지 관련 finding은 SOURCE-ONLY 또는 BLOCKED로 유지한다.

### B-05 — 실제 browser zoom 200%

- 원인: 사용 가능한 browser viewport capability가 browser zoom을 설정하지 못함
- Narrow viewport는 CSS pixel mapping, text scale, fixed/sticky 동작, reflow가 달라 zoom과 동등하지 않음
- 후속 수동 확인: global header, Login, Publications, editor dialog, workbench, Viewer를 desktop browser 200%에서 검사

### B-06 — 실제 mobile 환경

- 미확인: virtual keyboard resize, browser chrome/safe-area 변화, physical touch precision, screen reader gesture, device GPU/WebGL 제약
- 후속 확인: iOS Safari와 Android Chrome 실기기 각 1대 이상

### B-07 — 부작용 경계

감사는 실제 Simulation Run, job cancel, chat/contact send, account creation, password-reset request, destructive delete, data import를 실행하지 않았다. 가능한 confirmation UI는 확인했지만 backend success/failure, idempotency, duplicate-submit prevention, recovery는 disposable 환경이 필요하다.

## 6. Blocked coverage를 닫기 위해 필요한 결정

1. Disposable admin, `kmu_cmsl`, comprehensive simulation seed 계정을 제공한다.
2. File upload가 가능하고 안전한 VTK fixture를 사용할 수 있는 browser/test harness를 제공한다.
3. Run/input-version contract를 확정하고 non-billable execution fixture를 승인한다.
4. Board edit route의 인증/backend 경계를 확정한다.
5. WCAG 목표, browser/device 지원 matrix, 필수 manual 200% zoom/device test를 정의한다.
6. 제공된 UI feedback PPT가 현재 제품 방향인지 결정한다.
