# 사용자 여정 리뷰

## 감사한 핵심 여정

1. Public 탐색 → 연구 정보 → Contact
2. Login → PFM Simulation 진입
3. Session 탐색/선택 → Chat → Parameters → Run 준비
4. Results/Visualization → 실패·빈 상태 확인
5. Board detail → Editor → CMS Asset Picker
6. Viewer upload entry
7. Admin / Feedback role boundary

## Journey 1 — 방문자 탐색과 문의

### 현재 흐름

Home → Introduction/People/Research/Publications/Board → Contact

### 잘 되는 점

- desktop·mobile navigation이 분리되어 있고 핵심 destination을 찾을 수 있다.
- Home CTA는 `/contact`로 명확히 이동한다.
- Research template과 상세 콘텐츠는 desktop/mobile 모두 root overflow 없이 읽힌다.

### 마찰

- capability/member/alumni/news/gallery의 일부 카드가 pointer-only라 keyboard journey가 끊긴다.
- Introduction의 핵심 research-area canvas에 대체 navigation이 없다.
- 844×390에서 Home hero가 sticky header 아래로 가려지고 CTA는 첫 화면에 없다.
- Contact form은 placeholder/native validation에 의존해 오류 이해와 복구가 약하다.

### 목표 경험

모든 카드가 link/button semantics를 갖고, landscape에서도 제목·설명·주 CTA 하나가 겹치지 않아야 한다. Contact 오류는 field와 summary에서 동시에 설명되어야 한다.

## Journey 2 — 인증

### 현재 흐름

Login → 승인 사용자 인증 → `/simulation2`

Signup request, account status, password reset은 별도 dialog다.

### 잘 되는 점

- 제공된 일반 사용자 계정으로 실제 로그인과 redirect가 성공했다.
- Signup/Password reset dialog는 mobile에서 내부 스크롤이 가능하다.
- 관리자/feedback route는 일반 사용자에게 permission state를 보여 준다.

### 마찰

- 320×568에서 첫 login input은 y≈656, 로그인 버튼은 y≈811로 primary task가 첫 fold 아래에 있다.
- input `name`, `autocomplete`, live error 연결이 부족하다.
- edit deep link는 비로그인 상태에서도 전체 editor를 먼저 노출하고 API에서 뒤늦게 authorization 오류를 보인다.

### 목표 경험

Mobile first fold에서 최소한 ID, password, login action이 보이고 정책 설명은 disclosure로 이동한다. 권한 확인 전 editor 데이터나 bundle을 렌더링하지 않으며 로그인 후 원 deep link로 복귀한다.

## Journey 3 — PFM session 선택과 context 전환

### 현재 흐름

Workspace 열기 → session 펼치기 → simulation 선택 → workbench context 갱신

### 잘 되는 점

- 55개 session과 pagination/search가 노출된다.
- drawer 외부 클릭·Escape·focus 복원이 동작한다.
- session rename/delete의 취소 경로가 있다.

### 마찰

- nested `Expand` control이 selection과 URL navigation도 수행한다.
- mobile에서 leaf를 선택해도 drawer가 열린 채라 뒤 context 변경을 확인하기 어렵다.
- drawer가 root scrollbar를 잠그지 않아 오른쪽 15px 흰 gutter가 남는다.
- simulation 목록은 source상 첫 100개까지만 가져온다.

### 목표 경험

Expand와 select를 분리하고, leaf 선택 시 drawer를 닫은 뒤 새 제목으로 focus를 옮긴다. 검색·pagination은 전체 dataset을 탐색하고 stale/revalidating 상태를 구분한다.

## Journey 4 — Chat과 생성 입력

### 잘 되는 점

- Chat draft는 탭 이동 후 유지된다.
- 전송하지 않은 draft를 안전하게 제거할 수 있었다.

### 위험

- API 실패 시 optimistic 사용자 bubble에 failed/retry 상태가 붙지 않는 경로가 source에 있다.
- Generated Input Save는 로컬 workflow/recent cache를 갱신하지만 Run payload는 simulation ID 중심이다. 사용자가 본 입력과 실제 실행 입력이 다를 수 있는 P0 데이터 무결성 위험이다.
- 현재 계정에 GeneratedInputFileCard가 없어 실제 저장 흐름은 `SOURCE-ONLY`다.

### 목표 경험

메시지는 sending/sent/failed를 가지며, generated input은 server artifact version/hash로 저장된다. Run은 사용자가 검토한 정확한 version을 참조하고, 결과 상세에도 provenance를 남긴다.

## Journey 5 — Parameter 검토와 Run

### 현재 흐름

Parameters → 값 편집 → Save → Run

### 실제 관찰

- completed Al-Si7 session에서 Cooling rate 10→11을 편집했다.
- Save는 활성화됐지만 status는 `Applied parameters`였다.
- 11→10 복원 후에도 Save가 활성화됐다.
- mobile ready session에서 닫힌 context 기준 Run 2개, context drawer까지 열면 3개였다.
- Run은 부작용 방지 때문에 클릭하지 않았다.

### 마찰

- numeric field가 text input이며 unit/range/step이 없다.
- `null` literal과 길고 기계적인 label이 노출된다.
- 실행 전 final review/confirm이 없다.

### 목표 경험

Parameter 화면은 required/invalid/modified를 먼저 요약하고 advanced group을 progressive disclosure한다. Run review에서 입력 version, 변경값, validation, 자원 정보를 확인하며 한 번만 제출한다.

## Journey 6 — 결과와 복구

### 실제 관찰

- failed Al-Si5 job의 desktop table, mobile card, technical details를 확인했다.
- Visualization의 no-result 상태와 1/2/4 control을 확인했다.
- 완료 VTK 데이터, running/cancel 가능한 job은 계정에 없어 `SOURCE-ONLY/BLOCKED`다.

### 마찰

- 사용자-facing semantic progressbar와 stale/reconnecting 설명이 부족하다.
- cancel action이 source상 final confirmation 없이 직접 호출된다.
- 결과가 없는 이유는 보이지만 retry/rerun 및 입력 provenance 연결이 약하다.

### 목표 경험

Job timeline에 submitted/queued/running/post-processing/completed/failed를 표시하고 마지막 갱신 시각과 recovery action을 제공한다. 실패 결과에서 검증한 입력 snapshot으로 안전하게 수정·재실행할 수 있어야 한다.

## Journey 7 — CMS 편집과 asset 연결

### 실제 관찰

- 비인증 상태에서 news/gallery editor 전체가 렌더링됐다.
- EN/KO tab과 rich editor를 볼 수 있었다.
- Asset Picker desktop/mobile를 열었고 목록 API authorization 오류를 확인했다.
- Mobile에서 dialog action에 도달할 수 없었다.

### 목표 경험

Auth guard → editor load → asset search/upload/import → preview → selection → save가 하나의 완결된 흐름이어야 한다. Mobile dialog body만 스크롤되고 footer action은 항상 보여야 한다.

## Journey 8 — Viewer, Admin, Feedback

| 영역 | 실제 도달 | blocker | 필요한 후속 검증 |
|---|---|---|---|
| `/viewer` | Empty/upload entry | in-app browser file chooser 미지원 | valid/invalid/large VTI, parse/render/cancel |
| `/cmsl20043` | 일반 사용자 permission state | admin role 없음 | 8개 tab, CRUD, loading/error/destructive states |
| Feedback Sheet | permission state | role 없음 | dirty row 전환 guard, mobile table, save failure |
| VTK result | no-result state | completed result 없음 | pan/zoom/probe/profile/timestep/keyboard fallback |

## 핵심 journey 우선순위

| 우선순위 | Journey gate | 완료 조건 |
|---|---|---|
| 0 | Generated input → Run integrity | 저장·실행·다운로드 입력 byte-equivalent, version mismatch 차단 |
| 1 | Parameter → Run | 정확한 dirty/validation, 공통 review dialog, single submit |
| 1 | Editor → Asset selection | 권한 선확인, 320/390/844 landscape에서 task completion |
| 1 | Running job → recovery/cancel | progress/stale/reconnect, cancel confirmation, idempotency |
| 2 | Keyboard public exploration | 모든 card/filter/dialog focus journey 완료 |
| 2 | Mobile session selection | expander/select 분리, leaf select 후 drawer 닫힘 |
| 2 | Result analysis | semantic status, VTK 대체 데이터 경로, provenance |

## 후속 연구 제안

- 연구자 5명 이상과 “기존 session 재실행”, “AI 입력 수정”, “실패 job 원인 파악” task test.
- 초보/숙련 사용자별 parameter progressive disclosure 선호 조사.
- 실제 iOS/Android 가상 키보드와 landscape test.
- screen reader로 canvas 대체 정보와 job status announcement test.
- Admin/Feedback 역할 계정과 seeded completed/running/error dataset을 갖춘 QA fixture 제공.

