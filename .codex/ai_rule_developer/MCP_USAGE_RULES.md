# MCP 사용 규칙 - pfm-FE

MCP는 Codex가 개발 중 참고 문서, 브라우저, GitHub, Sentry 같은 외부 개발 도구에 접근하기 위한 작업 보조 도구다.
애플리케이션 런타임 의존성이나 제품 기능 구현 경계로 취급하지 않는다.

[MCP 및 연결 도구]
- `context7`: 최신 라이브러리/API 문서 확인.
- `playwright`: 로컬 화면 흐름, 상호작용, 반응형 UI, 스크린샷 검증.
- `chrome-devtools`: 브라우저 콘솔, 네트워크, DOM/CSS, 성능 디버깅.
- `serena`: TypeScript/React symbol 탐색, reference 조회, 범위가 큰 리팩토링 보조.
- `figma`: Figma design file, node, component, asset 확인을 위한 Codex connector plugin.
- `github`: GitHub 이슈, PR, 리뷰 코멘트, Actions/CI 상태 확인.
- `sentry` (선택): 프로젝트/조직과 인증이 확인된 세션에서 Sentry 이슈, 이벤트, 스택트레이스, 운영 런타임 오류 확인.

[공통 원칙]
- 작업에 필요한 MCP만 사용한다.
- 프로젝트 내부 규칙과 구현 사실은 `.codex`, `docs/`, 소스 코드를 우선한다.
- 외부 라이브러리 사용법, 브라우저 런타임 상태, GitHub/Sentry의 현재 상태처럼 변할 수 있는 정보는 MCP로 확인한다.
- MCP 결과는 참고 정보이며, 코드 변경 전에는 반드시 현재 저장소 구조와 계약에 맞는지 검토한다.
- MCP가 현재 세션에 노출되지 않았거나 인증이 없으면, 해당 사실을 사용자에게 알리고 가능한 로컬 검증으로 대체한다.
- 토큰, 세션, 개인 정보, 운영 데이터는 응답이나 문서 예시에 노출하지 않는다.
- GitHub/Sentry에서 댓글 작성, 이슈 상태 변경, 워크플로 실행, 알림 규칙 변경 같은 쓰기 작업은 사용자의 명시적 요청이 있을 때만 수행한다.

[Context7 사용]
- Next.js, React, TypeScript, Radix UI, TanStack Query, Tailwind CSS, Vitest, Playwright, Three.js 등 라이브러리 API가 구현에 영향을 줄 때 우선 사용한다.
- 오래된 기억으로 API 시그니처, 옵션명, migration 동작을 단정하지 않는다.
- Context7 문서가 프로젝트 규칙과 충돌하면 프로젝트 규칙을 우선하고, 라이브러리 제약은 구현 범위 안에서 반영한다.
- 단순한 저장소 내부 네이밍, 계층 구조, 도메인 규칙 확인에는 Context7을 사용하지 않는다.

[Playwright 사용]
- UI 변경, route/page 동작 변경, form/interaction 변경, responsive layout 변경 후에는 가능한 경우 Playwright MCP로 실제 브라우저 검증을 수행한다.
- 검증 전에 필요한 dev server 상태와 URL을 확인한다.
- 화면 검증은 최소한 변경된 주요 경로, 핵심 상호작용, 오류/빈 상태 중 현재 변경과 직접 관련된 범위를 포함한다.
- 민감한 계정이나 운영 데이터를 사용하지 않는다. 필요한 경우 로컬 테스트 데이터나 비인증 경로를 우선한다.

[Chrome DevTools 사용]
- Playwright 검증 중 콘솔 오류, 네트워크 실패, DOM/CSS 문제, hydration 문제, 성능 문제가 보이면 Chrome DevTools MCP로 원인을 좁힌다.
- 네트워크 요청을 확인할 때 Authorization, Cookie, Set-Cookie, token 값을 응답에 그대로 쓰지 않는다.
- 일반적인 화면 smoke test는 Playwright를 우선하고, Chrome DevTools는 디버깅과 세부 검사가 필요할 때 사용한다.

[Serena 사용]
- 여러 파일에 걸친 symbol 탐색, reference 조회, rename, 구조적 리팩토링처럼 의미 기반 분석이 필요한 작업에 사용한다.
- 단순 파일 검색이나 작은 문자열 수정에는 Serena를 강제하지 않고 로컬 검색과 기존 편집 도구를 우선할 수 있다.
- Serena가 세션에 노출되면 현재 저장소를 `pfm-FE` project로 활성화하고 `initial_instructions`를 먼저 확인한다.
- Serena memory와 cache는 보조 정보이며 `.codex`, `docs/`, 현재 소스 코드를 프로젝트 사실의 기준으로 삼는다.
- `.serena/cache`와 `.serena/project.local.yml`은 로컬 생성물로 유지하고 버전 관리하지 않는다.

[Figma 사용]
- 사용자가 Figma file/node URL을 제공하거나 디자인 기준 구현·비교를 요청한 경우에 사용한다.
- Figma 결과를 현재 component architecture, design token, responsive rule과 대조한 뒤 요청 범위 안에서만 반영한다.
- private design content, access token, 사용자 정보를 응답이나 저장소 문서에 노출하지 않는다.
- comment 작성, design 수정, asset 교체 같은 쓰기 작업은 사용자가 명시적으로 요청한 경우에만 수행한다.
- connector가 새로 설치되어 현재 세션에 노출되지 않으면 Codex 재시작 또는 새 세션 필요 사실을 보고한다.

[GitHub 사용]
- PR 리뷰 반영, unresolved review thread 확인, GitHub Actions 실패 원인 확인, 이슈 맥락 확인이 필요한 작업에서 사용한다.
- 로컬 `git diff`, `git status`, 파일 내용으로 충분한 변경 검토에는 GitHub MCP를 사용하지 않는다.
- `GITHUB_PAT_TOKEN`이 없거나 권한이 부족하면 인증 필요 사실과 필요한 최소 권한만 설명한다.
- merge, close, comment, workflow dispatch 같은 쓰기 동작은 사용자가 명시적으로 요청한 경우에만 수행한다.

[Sentry 사용]
- 운영 오류, 사용자 제보 오류, production stacktrace, release regression, runtime performance 이슈를 확인할 때 사용한다.
- Sentry issue URL이 제공되면 URL 전체를 보존해 조회한다.
- issue/event 내용을 코드 변경에 연결할 때는 stacktrace, release, environment, browser, URL, tag 분포 등 확인된 사실과 추론을 구분한다.
- issue resolve, assign, alert rule 변경 같은 쓰기 동작은 사용자가 명시적으로 요청한 경우에만 수행한다.

[작업 보고]
- MCP를 사용한 경우 어떤 MCP를 왜 사용했는지 결과 요약에 짧게 남긴다.
- MCP를 사용하지 않은 경우에도, UI/운영/GitHub/외부 문서 확인이 필요한데 생략했다면 이유를 명시한다.
- MCP 확인 결과가 로컬 코드나 문서와 충돌하면 충돌 내용을 먼저 밝히고, 사용자의 현재 요청과 프로젝트 규칙을 기준으로 결정한다.
