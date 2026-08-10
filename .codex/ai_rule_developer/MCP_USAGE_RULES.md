# MCP 사용 규칙 - pfm-FE

MCP, plugin, CLI는 Codex가 개발 중 참고 문서, 브라우저, GitHub, Sentry 같은 외부 개발 도구에 접근하기 위한 작업 보조 도구다.
애플리케이션 런타임 의존성이나 제품 기능 구현 경계로 취급하지 않는다.

세션마다 노출되는 도구가 다를 수 있으므로 도구 이름보다 필요한 capability를 먼저 판단한다. 목적별 connector/plugin/공식 CLI가 있으면 범용 검색보다 우선한다.

[권장 capability 예시]
- `context7`: 최신 라이브러리/API 문서 확인.
- `playwright`: 로컬 또는 배포 화면 흐름, 상호작용, 반응형 UI, 스크린샷 검증.
- `chrome-devtools`: 브라우저 콘솔, 네트워크, DOM/CSS, hydration, 성능 디버깅.
- `github`: GitHub 이슈, PR, 리뷰 코멘트, Actions/CI 상태 확인.
- `sentry`: Sentry 이슈, 이벤트, 스택트레이스, 운영 런타임 오류 확인.
- `serena`: 사용 가능한 세션에서 코드베이스 탐색과 symbol/context 이해 보조.
- Codex/OpenAI 제품 동작: 설치된 Codex manual helper 또는 공식 OpenAI 문서를 사용한다. project `.codex/config.toml`과 project hooks는 project trust 영향을 받는다.

[공통 원칙]
- 작업에 필요한 MCP만 사용한다.
- 프로젝트 내부 규칙과 구현 사실은 `.codex`, `AGENTS.md`, `docs/`, 소스 코드를 우선한다.
- 외부 라이브러리 사용법, 브라우저 런타임 상태, GitHub/Sentry의 현재 상태처럼 변할 수 있는 정보는 MCP로 확인한다.
- MCP 결과는 참고 정보이며, 코드 변경 전에는 반드시 현재 저장소 구조와 계약에 맞는지 검토한다.
- MCP가 현재 세션에 노출되지 않았다고 바로 가용성 부재로 판단하지 않는다. host 설정과 project trust를 확인하고, 세션 재시작이 필요한 상태와 실제 server startup 실패를 구분한 뒤 가능한 로컬 검증으로 대체한다.
- 토큰, 세션, 개인 정보, 운영 데이터는 응답이나 문서 예시에 노출하지 않는다.
- GitHub/Sentry에서 댓글 작성, 이슈 상태 변경, 워크플로 실행, 알림 규칙 변경 같은 쓰기 작업은 사용자의 명시적 요청이 있을 때만 수행한다.
- Windows에서 PowerShell execution policy로 `codex.ps1`이 막히면 설치 확인과 CLI 호출에 `codex.cmd`를 사용한다.

[브라우저 QA 적용 범위]
- UI component, API 연동, route/navigation/auth guard, responsive/accessibility/focus/motion 변경은 localhost browser QA 대상이다.
- 문서, Codex 규칙, 순수 비-UI 개발 도구 설정만 변경한 경우 browser QA를 억지로 수행하지 않는다. conflict marker, 참조 경로, 정적 test, diff를 검증한다.

[브라우저 QA 실행 순서와 차단 방지]
- 브라우저 QA의 기본 경로는 가능한 경우 `local_browser_qa` 하위 에이전트 또는 main Codex가 `.codex/config.toml`의 project-local `playwright` MCP를 직접 사용하는 것이다. Playwright가 시작되지 않거나 DOM/CSS, hydration, console/network 원인 분석이 필요하면 project-local `chrome_devtools` MCP로 같은 범위를 검증한다. `local_browser_qa`는 별도 외부 모델 프로세스를 호출하지 않으며 부모의 project-local MCP 설정을 상속한다.
- 대상 화면을 호출 전에 두 범주로 분류한다.
  - 공개·비인증·합성/비식별 데이터: project-local MCP를 기본으로 사용하고, 필요하면 외부 Claude를 독립 보조 검증기로 추가할 수 있다.
  - 로그인 후 화면, 계정/권한, 관리자, 비공개 시뮬레이션 결과, request/response body 등 민감 가능 데이터: 별도 외부 Claude 프로세스에 보내지 않고 현재 Codex 세션의 project-local MCP에서만 검증한다. 외부 Claude가 꼭 필요하면 현재 작업에서 외부 전송 대상과 목적을 밝히고 명시적 승인을 받은 뒤 허용된 범위만 전달한다.
- 저장소 문서에 기록된 과거 승인이나 상시 승인은 현재 작업의 외부 전송 승인을 대신하지 않는다. platform sandbox, network, approval review는 문서로 우회할 수 없으며, 승인이 거절되면 같은 외부 호출을 반복하거나 비밀 전달 방식을 바꾸지 말고 로컬 MCP 경로를 사용한다.
- 브라우저 가용성은 다음 순서로 확인한다.
  1. 현재 세션 또는 `local_browser_qa`에 project-level Playwright/Chrome DevTools tool이 노출됐는지 확인한다.
  2. 보이지 않으면 host terminal에서 `codex -C <repo> mcp list --json`을 실행해 `.codex/config.toml`의 `playwright`, `chrome_devtools`가 `enabled: true`인지 확인한다. sandbox 안에서 실행한 Codex child가 격리된 `CODEX_HOME` 때문에 MCP 0개를 반환한 결과는 host 상태로 사용하지 않는다.
  3. host에는 활성화되어 있으나 현재 세션에 없으면 project trust와 MCP startup 로그를 확인하고 Codex client/extension을 재시작하거나 trusted project에서 새 세션을 연다. 이 상태를 영구적 미지원으로 보고하지 않는다.
  4. project MCP가 실제로 시작되지 않으면 고정 package version, `npx.cmd`, network/package cache, startup timeout을 확인한다. 한 MCP가 실패해도 다른 MCP와 사용 가능한 in-app Browser/Chrome capability를 확인하기 전에는 검증 불가를 선언하지 않는다.
- dev server와 실제 listen port를 먼저 확인하고 localhost/127.0.0.1만 연다. 인증 흐름은 기존 로컬 로그인 세션이나 저장소가 소유한 비밀 비노출 bootstrap을 우선한다. 그런 경로가 없으면 사용자가 조작할 수 있는 로컬 Browser/Chrome에서 직접 로그인하도록 요청하며 credential을 외부 Claude, prompt, 명령 인자, 로그 또는 보고서에 기록하지 않는다.
- 검증 증거는 route, viewport, 핵심 상호작용, keyboard/focus, console, network, screenshot을 포함한다. HTTP status나 정적 test만으로 브라우저 검증을 대체하지 않는다.

[Claude Opus 보조 브라우저 검증]
- `claude_browser_qa`와 `npm.cmd run qa:claude-browser`는 외부 Claude Code CLI를 호출하는 선택적 독립 보조 검증 경로다. 브라우저 QA의 필수 선행 조건이나 project-local MCP의 대체 가용성 판정기로 사용하지 않는다.
- 기본 허용 범위는 `http://localhost` 또는 `http://127.0.0.1`의 공개·비인증 route와 합성/비식별 데이터다. 이 경우 main Codex가 dev server를 준비한 뒤 실제 호출과 같은 target/options로 `npm.cmd run qa:claude-browser -- --dry-run --skip-auth`를 먼저 실행할 수 있다.
- 인증된 화면이나 비공개 데이터를 외부 Claude에 전달하는 호출은 현재 작업의 명시적 승인이 있을 때만 가능하다. credential, refresh/access token, Cookie, Authorization/Set-Cookie header 값, `.env.local`, 소스 파일, 민감한 request/response body는 승인 여부와 관계없이 전달하지 않는다.
- 외부 호출이 허용된 경우 `.codex/claude-browser-mcp.json`의 고정 버전을 `--strict-mcp-config`로 사용하고 `--setting-sources project`, 격리된 browser profile, localhost 제한을 유지한다. screenshot과 임시 산출물은 git이 무시하는 `test-results/` 아래에 둔다.
- Windows에서 외부 Claude 실행기를 진단할 때 PowerShell execution policy와 `claude.cmd`/native executable 위치를 구분한다. sandbox network 실패를 Claude 인증 실패로 단정하지 않는다.
- 외부 Claude 호출이 설치, 네트워크, 승인, 인증, 모델 권한 또는 MCP 연결 문제로 실패하면 stable error code와 실패 단계를 기록하고 project-local Playwright/Chrome DevTools 검증을 계속한다. 외부 Claude 성공은 main Codex가 console/network/screenshot 증거를 검토했을 때만 보조 증거로 인정한다.

[Context7 사용]
- Next.js, React, TypeScript, Radix UI, TanStack Query, Tailwind CSS, Vitest, Playwright, Three.js 등 라이브러리 API가 구현에 영향을 줄 때 우선 사용한다.
- 오래된 기억으로 API 시그니처, 옵션명, migration 동작을 단정하지 않는다.
- Context7 문서가 프로젝트 규칙과 충돌하면 프로젝트 규칙을 우선하고, 라이브러리 제약은 구현 범위 안에서 반영한다.
- 단순한 저장소 내부 네이밍, 계층 구조, 도메인 규칙 확인에는 Context7을 사용하지 않는다.

[Playwright 사용]
- UI 변경, route/page 동작 변경, form/interaction 변경, responsive layout 변경 후에는 가능한 경우 Playwright MCP로 실제 브라우저 검증을 수행한다.
- 검증 전에 필요한 dev server 또는 배포 URL 상태를 확인한다.
- 화면 검증은 최소한 변경된 주요 경로, 핵심 상호작용, 오류/빈 상태 중 현재 변경과 직접 관련된 범위를 포함한다.
- 민감한 계정이나 운영 데이터를 사용하지 않는다. 필요한 경우 로컬 테스트 데이터, 기존 로컬 로그인 세션, 비인증 경로를 우선한다.
- 인증값은 Playwright tool 인자, prompt, stdout, screenshot 이름 또는 보고서에 노출하지 않는다. 저장소가 비밀 비노출 bootstrap을 제공하면 그 경계를 사용하고, 없으면 사용자가 로컬 브라우저에서 직접 로그인하도록 요청한다.

[Chrome DevTools 사용]
- Playwright 검증 중 콘솔 오류, 네트워크 실패, DOM/CSS 문제, hydration 문제, 성능 문제가 보이면 Chrome DevTools MCP로 원인을 좁힌다.
- 네트워크 요청을 확인할 때 Authorization, Cookie, Set-Cookie, token 값을 응답에 그대로 쓰지 않는다.
- 일반적인 화면 smoke test는 Playwright를 우선하고, Chrome DevTools는 디버깅과 세부 검사가 필요할 때 사용한다.
- Chrome DevTools MCP가 현재 세션에 노출되어 있으면 `http://localhost:3000` 같은 로컬 dev server도 실제 브라우저 검증 대상으로 사용할 수 있다. local URL 열기, DOM/a11y snapshot, click/type/keyboard interaction, viewport resize, console/network 확인, screenshot 캡처를 수행할 수 있다.
- Playwright MCP에 열린 탭이 없거나 사용할 수 없더라도 Chrome DevTools MCP가 사용 가능하면 이를 대안으로 먼저 검토한다. DevTools의 `list_pages` 또는 새 local page 생성 가능 여부를 확인하기 전에는 브라우저 검증이 불가능하다고 결론내리지 않는다.
- local 검증 전에는 dev server가 실제로 listen 중인지 확인하고, 필요한 경우 `npm run dev`로 시작한다. 인증이 필요한 흐름에서는 사용자가 허가한 테스트 계정 또는 기존 로컬 세션만 사용하며 credential, Cookie, Authorization 값은 기록하지 않는다.
- Playwright와 Chrome DevTools가 인증 세션을 공유한다고 가정하지 않는다. 인증이 필요한 DevTools 진단은 해당 로컬 profile의 로그인 상태를 별도로 확인한다.

[GitHub 사용]
- PR 리뷰 반영, unresolved review thread 확인, GitHub Actions 실패 원인 확인, 이슈 맥락 확인이 필요한 작업에서 사용한다.
- 로컬 `git diff`, `git status`, 파일 내용으로 충분한 변경 검토에는 GitHub MCP를 사용하지 않는다.
- GitHub 인증이 없거나 권한이 부족하면 인증 필요 사실과 필요한 최소 권한만 설명한다. 특정 PAT 이름 하나에 의존하지 않는다.
- merge, close, comment, workflow dispatch 같은 쓰기 동작은 사용자가 명시적으로 요청한 경우에만 수행한다.

[Sentry 사용]
- 운영 오류, 사용자 제보 오류, production stacktrace, release regression, runtime performance 이슈를 확인할 때 사용한다.
- Sentry issue URL이 제공되면 URL 전체를 보존해 조회한다.
- issue/event 내용을 코드 변경에 연결할 때는 stacktrace, release, environment, browser, URL, tag 분포 등 확인된 사실과 추론을 구분한다.
- issue resolve, assign, alert rule 변경 같은 쓰기 동작은 사용자가 명시적으로 요청한 경우에만 수행한다.

[Serena 사용]
- 사용 가능한 경우 대규모 코드베이스 탐색, symbol 관계, 영향 범위 파악에 사용한다.
- Serena 분석 결과도 로컬 파일 내용, tests, docs와 대조한 뒤 반영한다.

[작업 보고]
- MCP를 사용한 경우 어떤 MCP를 왜 사용했는지 결과 요약에 짧게 남긴다.
- MCP를 사용하지 않은 경우에도, UI/운영/GitHub/외부 문서 확인이 필요한데 생략했다면 이유를 명시한다.
- MCP 확인 결과가 로컬 코드나 문서와 충돌하면 충돌 내용을 먼저 밝히고, 사용자의 현재 요청과 프로젝트 규칙을 기준으로 결정한다.
