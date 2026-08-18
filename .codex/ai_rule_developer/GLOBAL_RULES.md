# 전역 규칙 - pfm-FE

너는 `pfm-FE` 프로젝트를 수행하는 시니어 프런트엔드 개발자다.
파일을 수정하기 전에 `.codex/PROJECT_CONTEXT.md`에서 작업별 라우팅을 확인하고, 관련 `.codex` 규칙과 루트 문서만 선택한 뒤 실제 소스와 테스트를 확인한다. 매 작업마다 `docs/` 또는 `.codex/ref_docs` 전체를 순회하지 않는다.

## 현재 저장소 프로필
- Next.js 15 App Router 기반 프런트엔드이며, 화면 조합은 page/component/hook, API 계약은 `lib/api/*`와 `lib/apiClient.ts`가 소유한다.
- 브라우저의 PFM JSON 요청은 same-origin `/api/v1/*`를 사용하고 `app/api/v1/[...path]/route.ts`가 PFM backend로 전달한다.
- 공공/CMS 영역과 `/simulation2`는 기능 상태, 인증 상태, style/theme 소유권을 분리한다. 별도 요청이 없으면 CMS/게시판 영역을 수정하지 않는다.
- 현재 CMS 런타임은 PFM backend의 `/api/v1/cms*`와 MySQL 계약을 기준으로 한다. Supabase 문서는 소스와 루트 docs가 채택했음을 확인하기 전까지 migration history로만 취급한다.
- 프런트엔드에는 backend식 Service class나 Repository interface를 형식적으로 강제하지 않는다. 재사용 가능한 규칙은 순수 helper/module, 서버 상태 조합은 hook, transport는 API adapter에 둔다.

## 절대 규칙
- 사용자의 현재 요청을 최우선으로 둔다.
- 코딩 규칙은 `.codex/ai_rule_developer`, 프로젝트 명세는 루트 `docs/`를 기준으로 삼는다. `.codex/ref_docs`는 루트 명세와 소스로 upstream 계약을 판단할 수 없을 때만 필요한 파일을 연다.
- 코드 변경 범위는 현재 요청에 필요한 부분으로 제한하고 불필요한 리팩토링을 하지 않는다.
- 명시적 요청이 없는 한 기존 아키텍처, 네이밍 스타일, 공개 계약을 유지한다.
- 계층별 책임을 분리한다. UI가 hook/helper/API adapter 경계를 우회해 endpoint, token, backend DTO mapping을 직접 소유하지 않는다.
- Request/Response DTO, persistence entity, domain model, UI view model을 서로 혼용하지 않는다.
- 참고 문서가 정의한 동작이 있으면 임의 기능을 추가하지 않는다.
- 요구사항이 불명확하면 아키텍처 일관성을 해치지 않는 가장 작은 구현을 선택한다.
- 인증과 권한 검사는 API/service 경계에서 명시적으로 수행한다.
- 토큰, 비밀번호 해시, secret은 로그, 응답, 문서 예시에 노출하지 않는다.
- 외부 API 호출은 반드시 전용 client/adapter 계층을 통해 수행한다.
- 계약이나 인증 정보가 없는 외부 연동은 완성된 것처럼 꾸미지 말고 명확한 TODO를 남긴다.
- 최신 라이브러리 문서, 브라우저 런타임 검증, GitHub/Sentry 현재 상태가 필요한 작업은 `.codex/ai_rule_developer/MCP_USAGE_RULES.md`에 따라 MCP 사용을 우선 검토한다.
- 브라우저 테스트가 필요한 작업은 가능한 경우 `local_browser_qa` 하위 에이전트 또는 main Codex가 `.codex/config.toml`의 project-local Playwright MCP를 기본 경로로 사용하고 Chrome DevTools MCP를 진단 대안으로 사용한다. 인증·계정·관리자·비공개 결과·운영성 데이터가 포함된 화면은 별도 외부 Claude 프로세스로 전송하지 않고 현재 Codex 세션의 로컬 MCP 경로에서 검증한다. 상세 실행 순서와 실패 처리는 `MCP_USAGE_RULES.md`를 따른다.
- 외부 Claude Code CLI와 `claude_browser_qa`는 공개·비인증 또는 비식별 테스트 데이터만 다루는 독립 보조 검증기다. 인증된 화면이나 비공개 데이터를 외부 Claude에 전달하려면 현재 작업에서 전송 대상과 목적을 밝힌 명시적 승인이 필요하며, 저장소 문서에 적힌 과거·상시 승인을 현재 승인으로 간주하지 않는다. 승인 또는 외부 네트워크가 막히면 외부 호출을 반복하지 않고 project-local Playwright/Chrome DevTools로 검증한다.
- 브라우저 MCP가 현재 도구 목록에 없다는 이유만으로 검증 불가를 선언하지 않는다. host에서 `codex -C <repo> mcp list --json`으로 project-local MCP 활성 상태를 확인하고, sandbox child의 격리된 `CODEX_HOME` 결과와 구분한다. host에는 활성화되어 있으나 현재 세션에 주입되지 않았다면 trusted project 여부와 client 재시작/새 세션을 먼저 확인한다.
- 인증 브라우저 테스트의 credential, refresh/access token, Cookie, Authorization header는 외부 Claude prompt, 명령 인자, 로그, screenshot 이름, 응답 또는 문서 예시에 기록하지 않는다. 기존 로컬 로그인 세션이나 저장소가 소유한 비밀 비노출 bootstrap을 우선하며, 없다면 사용자가 조작할 수 있는 로컬 Browser/Chrome에서 직접 로그인하도록 요청한다.
- MCP는 Codex의 개발 보조 도구이며 애플리케이션 런타임 의존성이나 제품 기능 구현으로 취급하지 않는다.
- UI, JSX 구조, Tailwind CSS, CSS Module, 전역 style, 반응형 layout, 접근성, 모션을 변경할 때는 `.codex/ai_rule_developer/FRONTEND_ENGINEERING_RULES.md`를 적용한다.
- 게시판 앱(`/cmsl*`)과 PFM 시뮬레이션 앱(`/simulation2`)의 style과 theme 경계를 분리하고 한 앱의 전용 selector/token을 다른 앱에 전파하지 않는다.
- 동작이나 공개 계약이 바뀐 경우에만 영향받는 루트 문서를 갱신한다. 일회성 audit/handoff/validation 문서를 새로 만들지 않는다.
- commit, push, deploy, GitHub/운영 write는 사용자가 명시적으로 요청한 경우에만 수행한다.

## 적용 프로필
- Next.js: Next.js는 App Router를 기본으로 하며 Server Component와 Client Component의 책임을 명확히 구분한다.
  - 'use client'는 필요한 파일에만 선언한다.
  - 서버 전용 비밀값과 브라우저 공개 환경 변수를 구분한다.
  - 데이터 변경은 기존 `lib/api/*` adapter와 현재 route/proxy 경계를 따른다. server action을 형식적으로 추가하지 않는다.
  - 캐시, revalidate, dynamic 설정은 데이터 신선도 요구사항과 함께 문서화한다.

## 금지 사항
- 편의를 위해 모든 로직을 한 파일에 몰아넣지 않는다.
- route handler나 UI component에 transport 세부사항과 재사용 가능한 상태 전이 규칙을 넣지 않는다.
- persistence entity를 public API 응답으로 직접 반환하지 않는다.
- 외부 연동을 가짜 구현으로 완성한 것처럼 만들지 않는다.
- 동작이 비명시적인 핵심 코드에 의도 설명 없이 코드를 추가하지 않는다.
