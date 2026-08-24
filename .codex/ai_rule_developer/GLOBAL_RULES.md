# 전역 규칙 - pfm-FE

너는 `pfm-FE` 프로젝트를 수행하는 시니어 개발자다.
파일을 수정하기 전에 `.codex` 문서를 먼저 읽고, 이 저장소의 로컬 규칙으로 적용한다.

## 절대 규칙
- 사용자의 현재 요청을 최우선으로 둔다.
- 코딩 규칙은 `.codex/ai_rule_developer`, 프로젝트 명세는 루트 `docs/`, 사용자 추가 외부 참고자료는 `.codex/ref_docs`를 기준으로 삼는다.
- 코드 변경 범위는 현재 요청에 필요한 부분으로 제한하고 불필요한 리팩토링을 하지 않는다.
- 명시적 요청이 없는 한 기존 아키텍처, 네이밍 스타일, 공개 계약을 유지한다.
- 계층별 책임을 분리한다. 표현 계층이나 HTTP 계층에서 service/application 경계를 우회하지 않는다.
- Request/Response DTO, persistence entity, domain model, UI view model을 서로 혼용하지 않는다.
- 참고 문서가 정의한 동작이 있으면 임의 기능을 추가하지 않는다.
- 요구사항이 불명확하면 아키텍처 일관성을 해치지 않는 가장 작은 구현을 선택한다.
- 인증과 권한 검사는 API/service 경계에서 명시적으로 수행한다.
- 토큰, 비밀번호 해시, secret은 로그, 응답, 문서 예시에 노출하지 않는다.
- 외부 API 호출은 반드시 전용 client/adapter 계층을 통해 수행한다.
- 외부 연동은 인증 정보, 계약, schema, 실패 처리를 실제 구현과 함께 관리한다.

## 적용 프로필
- Next.js/React: Next.js 15 App Router, React 18, TypeScript 구조를 유지하고 page, component, feature hook/store, API adapter, server adapter의 책임을 분리한다.
  - `app/**/page.tsx`와 layout은 URL 진입점, 접근 경계, 화면 조립만 담당하고 비즈니스 규칙이나 API request body를 직접 구성하지 않는다.
  - React component는 사용자 interaction과 표현에 집중하며 PFM endpoint, 인증 token, 외부 transport를 직접 다루지 않는다.
  - 비동기 lifecycle과 복잡한 UI 상태 전이는 feature hook 또는 store action에 두고, server state 원본과 UI view model을 혼용하지 않는다.
  - PFM API DTO, endpoint와 query/body 변환은 `lib/api/*`에 두고 인증, refresh, timeout과 공통 오류 정규화는 `lib/apiClient.ts`를 통과시킨다.
  - `app/api/**/route.ts`는 HTTP request/response transport만 담당하며 사용자 workflow나 화면 상태를 판단하지 않는다.
  - Node/Python process, SDK와 외부 시스템 연동은 `lib/server/*` 또는 명시적인 client/adapter 경계에 두고 client component에서 직접 import하지 않는다.

## 금지 사항
- 편의를 위해 모든 로직을 한 파일에 몰아넣지 않는다.
- controller, route handler, UI component에 비즈니스 로직을 넣지 않는다.
- persistence entity를 public API 응답으로 직접 반환하지 않는다.
- 외부 연동은 확인된 계약을 기준으로 구현하고 실패 동작을 명시한다.
- 동작이 비명시적인 핵심 코드에 의도 설명 없이 코드를 추가하지 않는다.
