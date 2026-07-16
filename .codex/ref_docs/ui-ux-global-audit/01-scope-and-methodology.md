# 전역 UI/UX 감사 — 범위와 방법론

## 1. 감사 식별 정보

- 프로젝트 루트: `C:\Users\이총명\Documents\GitHub\pfm-FE`
- 감사 브랜치: `UI-개선`
- 감사일: 2026-07-16 KST
- 애플리케이션: `cmsl-nextjs`
- 기술 구성: Next.js 15 App Router, React 18, TypeScript, Tailwind CSS, shadcn/Radix UI
- 검사 빌드: 저장소의 기존 dependency만 사용한 production build 성공. 빌드가 보고한 실제 Next.js 버전은 15.5.19다.
- 로컬 접속 주소: `http://127.0.0.1:3100`
- 감사 결과 경로: `.codex/ref_docs/ui-ux-global-audit`
- 제품 소스 정책: 읽기 전용. 컴포넌트, 스타일, route, dependency, lockfile, 데이터베이스, branch, commit, push를 변경하지 않았다.

제공된 테스트 계정은 일반 사용자 session을 만드는 용도로만 사용했으며 자격 증명은 산출물에 기록하지 않았다.

## 2. 조사 범위

소스 전수 조사에서 사용자 UI route 25개를 발견했다.

- page 또는 접근 상태를 render하는 route 21개
- redirect route 4개
- 별도로 알 수 없는 URL을 이용해 custom not-found 상태 확인
- catch-all API proxy `/api/v1/[...path]`는 route inventory에는 포함하되 시각 UI coverage에서는 제외

감사 범위는 public site 공통 shell, 공개 콘텐츠, news/gallery 목록·상세·편집, 인증 dialog, PFM Simulation workbench, Feedback Sheet 권한 상태, VTK Viewer 진입 상태, admin 권한 상태, redirect, custom not-found를 포함한다.

컴포넌트와 interaction 전수 조사에는 공통 navigation, card, filter, pagination, carousel, WebGL/canvas, video, form, rich-text editor, CMS Asset Picker, dialog, drawer, menu, workbench tab과 nested tab, session tree action, parameter 편집, job/result 표현, visualization control, loading/empty/error/permission 상태, keyboard 동작, focus 복원, responsive/adaptive layout 전환을 포함했다.

## 3. 근거 우선순위와 표기

자료가 충돌할 때 다음 순서로 판단했다.

1. 실행 중인 애플리케이션에서 재현 가능한 동작
2. `UI-개선` 브랜치의 현재 소스
3. 현재 제품 요구사항
4. 제공된 UI feedback PPT와 이전 감사 문서
5. 기존 테스트와 오래된 문서

중요한 주장은 다음과 같이 구분했다.

- **ACTUAL**: 로컬 production 애플리케이션에서 직접 재현한 사실
- **SOURCE-ONLY**: 현재 소스에는 존재하지만 계정·데이터·안전 제한 때문에 실제 상태에 진입하지 못한 사실
- **INFERENCE**: 관찰과 소스 근거에서 도출한 추론이며 추론임을 명시한 내용
- **BLOCKED**: 권한, 테스트 데이터, 브라우저 도구 또는 부작용 제한 때문에 검증하지 못한 내용

SOURCE-ONLY나 INFERENCE를 실제 관찰 사실처럼 표현하지 않았다.

## 4. 소스 우선 인벤토리 절차

브라우저를 열기 전에 저장소에서 다음 항목을 조사했다.

- `package.json`, 실행 script, framework와 UI dependency
- App Router page, root/nested layout, redirect, not-found, API route
- Header, navigation, sidebar, route guard, 인증과 role check
- shared, domain, page-specific 사용자 노출 컴포넌트
- form, validation, state management, API helper, loading/error/empty/success/stale/permission 상태
- breakpoint, media query, global CSS, token, utility class, fixed/minimum width, z-index, overflow 규칙
- animation stack, transition 규칙, reduced-motion 처리, canvas, WebGL, VTK, video
- Vitest/component test, route smoke check, 이전 screenshot과 감사 문서, 제공된 `UI feedback.pptx`

이 결과로 route coverage, component inventory, interaction/state matrix를 먼저 구축하고 이를 브라우저 조사 기준으로 사용했다. 완전히 같은 조건으로 반복되는 shared component는 대표 인스턴스에서 상세 검증하고 모든 사용 route를 inventory에 연결했다.

## 5. 브라우저 조사 절차

소스에서 발견한 UI route 전부를 다음 두 baseline viewport에서 방문했다.

- Desktop Large: 1440 × 900
- Mobile: 390 × 844

Custom not-found도 두 baseline viewport에서 확인했다. 동적 콘텐츠 route는 현재 데이터의 유효 record인 news ID `12`, gallery ID `11`을 사용했다.

PFM workbench와 반응형 위험이 큰 화면은 다음 viewport에서도 조사했다.

- Laptop: 1280 × 800
- Desktop Narrow: 1024 × 768
- Tablet Portrait: 768 × 1024
- Mobile Narrow: 320 × 568
- Mobile Landscape: 844 × 390

추가 stress coverage는 workbench를 다섯 viewport 모두에서 확인하고, 고위험 public/auth 화면은 Home·Introduction을 844 × 390, Professor·Publications·Login을 320 × 568에서 확인하는 방식으로 구성했다.

각 화면에서는 적용 가능한 범위에서 다음 순서를 수행했다.

1. 진입 상태, 화면 목적, 시각적 계층, heading, 주요 control 확인
2. tab, nested tab, menu, dropdown, drawer, dialog, accordion, details 열기
3. 안전한 search, filtering, pagination, expansion, draft editing, validation 조작
4. interaction 전·중·후 feedback과 empty/error/failed/dirty/permission 상태 관찰
5. keyboard access, Escape, focus 이동·복원, accessible name, ARIA state, semantic role 확인
6. root/component overflow, geometry, touch size, scroll lock, overlay coverage, clipping, device별 재구성 측정
7. backend 변경 없이 가능한 경우 route 재방문 또는 reload로 local state 보존 확인
8. 복구하기 어렵거나 외부 부작용이 생기는 최종 확인 직전에서 중단

## 6. 테스트 데이터와 부작용 통제

- 제공된 일반 사용자 계정으로 `/simulation2`에 로그인했다.
- 계정에는 completed, failed, ready-to-run 예시를 포함한 기존 session 55개가 있었다.
- Chat 문구는 tab 상태 보존 확인을 위해 draft로만 입력한 뒤 전송하지 않고 제거했다.
- Parameter 값 하나를 로컬에서 변경해 dirty 상태를 확인한 뒤 저장 없이 원복/reload했다.
- Rename과 delete는 편집/확인 상태까지 연 뒤 Cancel했다.
- Contact, signup, password reset, message send, Run, job cancel, delete confirm 등 결과를 남기는 submit action은 완료하지 않았다.
- 운영 또는 backend record를 의도적으로 생성·변경·삭제·실행하지 않았다.

## 7. Screenshot 방법과 coverage

감사에는 `screenshots/` 아래 실제 PNG **93개**가 있다. 파일명은 다음 규칙을 따른다.

`route__component__viewport__state__sequence.png`

Coverage는 다음을 포함한다.

- UI route 25개의 1440 × 900과 390 × 844 진입 screenshot
- Custom not-found의 두 baseline viewport screenshot
- 대표 global menu와 mobile navigation
- 주요 dialog, drawer, filter, validation, parameter, job, result, visualization, permission, destructive confirmation 상태
- 핵심 workbench의 모든 추가 stress viewport와 고위험 public/auth 화면

각 이미지의 authoritative metadata는 `11-screenshot-manifest.csv`에 있다. `02-route-coverage.csv`의 route별 screenshot 수 합계도 93이다. Shared header screenshot 5개는 `/`에 배정하되 모든 public route에서 공유되는 근거임을 명시했다.

## 8. Responsive와 adaptive 평가 방법

Responsive 평가는 reflow, component geometry, overflow, clipping, sticky/fixed overlap, orientation 변화를 측정했다. Adaptive 평가는 navigation 방식, control 배치, 정보 우선순위, component 형태, 콘텐츠 밀도, keyboard·pointer·touch별 interaction 방식이 실제로 바뀌는지를 별도로 평가했다.

Root horizontal scroll이 없다는 사실만으로 적응형 품질이 높다고 판정하지 않았다. Hidden overflow로 잘린 control, 도달 불가능한 action, 과도하게 아래로 밀린 first fold, 중복 primary action, desktop interaction을 단순 축소한 경우도 결함으로 기록했다.

## 9. 접근·도구 제한

- 일반 계정으로 `/cmsl20043`과 `/simulation2/feedback-sheet`에 진입했지만 permission-restricted view에서 중단됐다. 내부 admin/feedback control은 BLOCKED다.
- 계정에 접근 가능한 successful VTK result, running/cancellable job, GeneratedInputFileCard가 없었다. 관련 상태는 SOURCE-ONLY 또는 BLOCKED다.
- In-app Browser는 file chooser upload를 지원하지 않는다. `/viewer`는 loaded empty/upload-entry까지 확인했고 valid/invalid/large-file/rendered-VTK 상태는 BLOCKED/SOURCE-ONLY다.
- 사용 가능한 viewport capability로 실제 browser zoom 200%를 설정할 수 없었다. 좁은 viewport는 zoom과 동일하지 않으므로 200% zoom은 BLOCKED로 유지했다.
- 실제 mobile virtual keyboard, screen reader, 저속 네트워크, offline/reconnect, 보정된 color contrast 측정은 이번 browser session에서 수행하지 못했다.
- Simulation Run, job cancel, destructive confirm, 실제 message send, account creation, password-reset request, contact submit은 의도적으로 완료하지 않았다.

## 10. 완료·무결성 확인 기준

최종 handoff에서 다음을 확인한다.

- 소스 UI route 25개가 모두 `02-route-coverage.csv`에 포함됨
- Custom not-found와 non-UI API route가 별도 구분됨
- `screenshots/`에 PNG 93개가 존재하고 manifest의 모든 경로가 실제 파일과 일치함
- 모든 CSV가 정상 parse됨
- 필수 Markdown과 CSV 산출물이 존재함
- `git diff --check` 성공
- 제품 소스 변경이 없고 지정된 감사 결과 경로만 새로 생성 또는 변경됨
