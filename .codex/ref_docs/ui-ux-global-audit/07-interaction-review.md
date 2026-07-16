# 인터랙션 리뷰

## 결론

PFM Simulation의 drawer, tab, resize handle, destructive session dialog는 기본적인 상호작용 구조가 비교적 탄탄하다. 반면 실행·저장·검색·편집처럼 결과가 남는 행위의 상태 모델이 약하고, public/CMS 영역에는 클릭 가능한 `div`와 이름 없는 아이콘이 남아 있다. 즉 애니메이션의 양보다 먼저 **행동의 의미, 상태, 복구 가능성**을 일관되게 만드는 것이 우선이다.

근거 표기는 `ACTUAL`(실제 브라우저), `SOURCE-ONLY`, `BLOCKED`로 구분한다. 실행, 전송, 삭제 확정, 회원가입, 비밀번호 재설정 같은 외부 부작용은 수행하지 않았다.

## 잘 작동한 패턴

| 패턴 | 결과 | 근거 |
|---|---|---|
| Desktop navigation dropdown | People/Research/Board/PFM Tools 모두 열림, Escape 닫힘, opener focus 복원 | `ACTUAL`, `global-header__*-menu__desktop-large-1440x900__open__001.png` |
| Mobile navigation sheet | dialog 진입, accordion 노출, body lock, Escape/닫기 후 focus 복원 | `ACTUAL`, [mobile navigation](screenshots/global-header__mobile-navigation__mobile-390x844__open__001.png) |
| Workbench keyboard resize | 1280px에서 sidebar 336→360→336px, ArrowRight/ArrowLeft 동작 | `ACTUAL`, [1280 workbench](screenshots/simulation2__workbench__desktop-1280x800__responsive-layout__001.png) |
| Workbench drawer dismissal | 내부 클릭 유지, 외부 클릭·Escape 닫힘, opener focus 복원 | `ACTUAL`; 시각적 scrollbar gutter 결함은 별도 |
| Tab state preservation | Chat draft가 Chat→Parameters→Chat 이동 후 그대로 유지 | `ACTUAL`; draft는 전송하지 않고 제거 |
| Session delete boundary | 삭제 범위와 비가역성을 dialog에서 설명 | `ACTUAL`, [delete confirmation](screenshots/simulation2__session-delete__mobile-390x844__confirmation__001.png) |
| Result adaptation | desktop table이 mobile card/details 구조로 전환 | `ACTUAL`, [mobile failed result](screenshots/simulation2__results-overview__mobile-390x844__failed-job__001.png) |
| Visualization layout state | 1/2/4 control의 pressed 상태가 바뀌고 복원됨 | `ACTUAL`; 실제 VTK 데이터는 없음 |

## 핵심 문제

### 1. 실행은 되돌리기 어려운 행동인데 review 경계가 없다

Ready 상태의 모바일 화면에는 닫힌 상태에서 Run이 2개, context drawer까지 열면 3개 보인다. 어느 진입점도 입력 버전, 변경된 필드, 예상 시간·비용을 검토하는 공통 confirmation으로 수렴하지 않는다. 실제 실행은 하지 않았지만 source에서 Run이 곧바로 submit으로 이어지는 것을 확인했다.

개선 원칙:

- 모든 Run 진입점을 하나의 `Review run` dialog로 수렴한다.
- 입력 artifact ID/version/hash, validation, 변경값, 자원 정보를 표시한다.
- 확인 중 중복 클릭을 잠그고, 취소하면 원래 opener로 focus를 돌린다.
- 실행 뒤에는 job ID, 제출 시각, 사용한 입력 snapshot을 즉시 표시한다.

### 2. 상태 문구와 실제 draft가 불일치한다

Cooling rate를 10에서 11로 바꾸면 Save가 활성화되지만 상단은 계속 `Applied parameters`라고 말한다. 다시 10으로 되돌려도 Save가 활성화된 채다. 과학 계산 입력에서 이는 단순 문구 문제가 아니라 어떤 값이 실행될지에 대한 신뢰 문제다.

[dirty parameter evidence](screenshots/simulation2__parameters__desktop-large-1440x900__dirty-cooling-rate__001.png)

필요 상태는 `Applied / Modified / Invalid / Saving / Save failed / Version changed`다. 필드 단위로 원본값, 현재값, 단위, range, reset을 제공해야 한다.

### 3. tree expander가 navigation을 함께 수행한다

모바일 session tree에서 이름이 `Expand`인 중첩 control을 누르자 URL과 `aria-current`, workbench 제목이 다른 simulation으로 바뀌었다. 사용자는 구조만 펼치려다 작업 context를 바꿀 수 있다.

[nested expander navigation](screenshots/simulation2__session-tree__mobile-390x844__nested-expander-navigated__001.png)

Chevron은 expand/collapse만, row/name은 selection만 맡아야 한다. leaf 선택 후에는 mobile drawer를 닫고 새 workbench heading으로 focus를 이동하는 편이 자연스럽다.

### 4. drawer 기능은 맞지만 visual modality가 완결되지 않는다

외부 클릭·Escape·focus 복원은 통과했다. 그러나 390px에서 `innerWidth=390`, `documentElement.clientWidth=375`, backdrop width=375이며 320px에서도 320/305다. body만 잠그고 root scrollbar를 남겨 오른쪽 15px 흰색 gutter가 보인다.

[320 drawer gutter](screenshots/simulation2__workspace-drawer__mobile-small-320x568__open__001.png)

Root와 body의 scroll lock을 함께 관리하고, 열림 동안 `clientWidth === innerWidth` 또는 scrollbar compensation이 적용되어야 한다. 닫힐 때 기존 scroll/overflow를 정확히 복원해야 한다.

### 5. Public 카드·필터는 pointer 중심이다

- Home capability card, Member card, Alumni degree summary, News/Gallery row 중 여러 항목이 `div + onClick`이다.
- Alumni 필터 뒤 focus는 `BODY`에 남았다.
- Member dialog는 열리지만 Escape 후 opener가 focusable하지 않아 focus가 `BODY`로 돌아갔다.

[member dialog](screenshots/members__member-detail__desktop-large-1440x900__open__001.png) · [alumni filter](screenshots/alumni__degree-filter__desktop-large-1440x900__phd-selected__001.png)

Navigation은 `<a>`, 상태 변경은 `<button>`으로 교체하고, selected/pressed/expanded 상태를 ARIA로 전달해야 한다.

### 6. Editor와 Asset Picker가 task completion을 보장하지 못한다

Mobile CMS Asset Picker는 dialog 높이 약 776px, `scrollHeight≈2205px`, `overflow:hidden`이다. `선택`은 y≈2002, `가져오기`는 y≈2103에 있어 390×844에서 도달할 수 없다. Rich editor toolbar에는 이름·pressed 상태가 없는 아이콘이 많고 console에 Tiptap `link`, `underline` duplicate-extension warning도 기록됐다.

[mobile asset picker](screenshots/news-edit__cms-asset-picker__mobile-390x844__open__001.png)

Mobile에서는 full-height sheet, scrollable body, sticky footer로 전환하고 toolbar에는 accessible name, shortcut, pressed state, roving focus를 제공해야 한다.

### 7. Form error feedback가 브라우저 기본 동작에 의존한다

Contact 빈 제출 시 첫 input으로 focus가 이동하는 것은 정상이나 `aria-invalid`, field error 연결, live region이 없다. Signup/reset도 persistent label은 개선됐지만 name/autocomplete/live error가 불완전하다.

[contact validation](screenshots/contact__form__mobile-390x844__native-validation__001.png)

필드 오류와 summary를 함께 제공하고, 제출 실패 후 입력을 유지하며, password manager/autofill용 `name`·`autocomplete`를 지정해야 한다.

### 8. Canvas/WebGL은 적응형 layout만 있고 적응형 interaction은 없다

Introduction의 canvas는 role/name/tabIndex가 없고 pointer selection의 semantic 대체가 없다. Simulation VTK의 probe/profile도 source상 canvas 중심이다. 실제 완료 VTK 데이터가 계정에 없어 후자는 `SOURCE-ONLY`다.

각 canvas와 동등한 list/table, keyboard toolbar, 현재 field/timestep/probe의 텍스트 상태, 렌더 실패 시 download/표 대체 경로가 필요하다.

## Keyboard·focus 결과

| 영역 | Tab/Enter/Space | Escape | focus 복원 | 판정 |
|---|---:|---:|---:|---|
| Desktop header menus | 통과 | 통과 | 통과 | PASS |
| Mobile navigation | 통과 | 통과 | 통과 | PASS |
| Workbench drawers | 통과 | 통과 | 통과 | PASS, visual gutter defect |
| Workbench resize separator | Arrow key 통과 | N/A | 유지 | PASS |
| Member card → dialog | opener 실패 | dialog 닫힘 | `BODY` | FAIL |
| Alumni filter | 실패 | N/A | `BODY` | FAIL |
| Introduction canvas | 실패 | N/A | N/A | FAIL |
| Rich editor toolbar | 일부 focus 가능 | N/A | 이름/상태 부족 | PARTIAL |

## Motion과 micro-interaction 방향

추가 animation은 상태 이해를 강화할 때만 사용한다.

- `Saving → Saved`, `Submitting → Running`, `Reconnecting → Live`처럼 상태 전환을 120–180ms fade/slide로 연결한다.
- drawer/menu는 현재 motion을 유지하되 root scroll lock을 먼저 고친다.
- parameter 변경 필드는 짧은 highlight와 `Modified` badge로 표시한다.
- 결과가 도착하면 해당 job card에 한 번만 강조를 주고 계속 pulse하지 않는다.
- `prefers-reduced-motion`에서는 Lenis, parallax, scroll-video scrub, perpetual canvas animation을 중단하거나 정적으로 대체한다.

## 회귀 테스트 최소 세트

1. Keyboard-only로 header → login → session 선택 → parameter 검토 → Run review 취소까지 완료.
2. 320×568, 390×844, 844×390에서 drawer 열기/외부 클릭/Escape 후 흰 gutter와 scroll jump 없음.
3. Page 2 publications에서 search/year filter 시 page 1로 정규화.
4. Asset Picker에서 첫 검색 결과부터 Select/Import/Cancel까지 touch·keyboard 접근.
5. Parameter 10→11→10에서 pristine/dirty가 정확히 복원.
6. Chat API reject 시 사용자 bubble이 failed 상태와 retry를 가짐.
7. Job cancel은 confirmation 1회, request 1회만 발생.
8. Reduced-motion on/off에서 동일 task 완료 가능.

