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
- MCP가 현재 세션에 노출되지 않았거나 인증이 없으면, 해당 사실을 사용자에게 알리고 가능한 로컬 검증으로 대체한다.
- 토큰, 세션, 개인 정보, 운영 데이터는 응답이나 문서 예시에 노출하지 않는다.
- GitHub/Sentry에서 댓글 작성, 이슈 상태 변경, 워크플로 실행, 알림 규칙 변경 같은 쓰기 작업은 사용자의 명시적 요청이 있을 때만 수행한다.
- Windows에서 PowerShell execution policy로 `codex.ps1`이 막히면 설치 확인과 CLI 호출에 `codex.cmd`를 사용한다.

[브라우저 QA 적용 범위]
- UI component, API 연동, route/navigation/auth guard, responsive/accessibility/focus/motion 변경은 localhost browser QA 대상이다.
- 문서, Codex 규칙, 순수 비-UI 개발 도구 설정만 변경한 경우 browser QA를 억지로 수행하지 않는다. conflict marker, 참조 경로, 정적 test, diff를 검증한다.

[Claude Opus 브라우저 검증 위임]
- UI, API 연동, route, 반응형, 접근성, focus, motion 변경 등으로 브라우저 테스트가 필요하면 main Codex는 가능한 경우 `claude_browser_qa` 사용자 정의 하위 에이전트에 위임한다. 이 wrapper 하위 에이전트는 `npm.cmd run qa:claude-browser`로 저장소 전용 Claude Code CLI 실행기를 적어도 한 번 호출해 독립 런타임 검증을 요청한다. 현재 클라이언트가 사용자 정의 하위 에이전트를 노출하지 않으면 main Codex가 같은 실행기를 직접 호출한다.
- `claude_browser_qa`는 Codex 네이티브 subagent지만 그 안에서 실행되는 `claude` 프로세스는 외부 CLI다. 외부 모델의 요약을 검증 증거로 대체하지 말고 main Codex가 실행 가능 여부, 보고된 상호작용, console/network 결과, screenshot 경로를 다시 검토한다.
- 이 저장소는 사용자가 2026-08-07에 인증된 localhost 외부 브라우저 검증의 상시 실행을 명시적으로 승인했다. 이 규칙이 유지되는 동안 `npm.cmd run qa:claude-browser`는 아래 승인 범위 안에서 작업마다 다시 승인받지 않고 실행할 수 있다.
  - 허용 origin은 실행기가 검증하는 `http://localhost`와 `http://127.0.0.1`뿐이다.
  - 외부 Claude API에 전달할 수 있는 자료는 인증된 localhost 화면, 접근성 tree, 민감값이 제거된 console/network metadata, 검증 screenshot, 현재 작업의 route와 기대 행동이다.
  - credential, refresh/access token, Cookie, Authorization/Set-Cookie header 값, 민감한 request/response body, `.env.local`, 저장소 소스 파일은 전달하지 않는다.
  - 이 승인은 localhost 관찰과 사용자의 현재 요청에 명시된 QA 상호작용에만 적용한다. 현재 요청에 포함된 실험 실행·폼 입력·탐색은 수행할 수 있지만, 이를 근거로 배포 URL, 운영 데이터, GitHub/Sentry/서비스 write, 계정·권한 변경, 요청에 없는 데이터 생성·삭제까지 허용된 것으로 확대 해석하지 않는다.
  - 사용자가 현재 요청에서 승인을 철회하거나 더 좁은 범위를 지정하면 그 요청을 우선한다. 실행기가 위 범위를 넘어서는 자료나 권한을 요구하면 별도 승인을 받는다.
- 호출 전에 main Codex가 dev server를 시작하고 대상 localhost port의 listen 상태를 확인한다. 이어서 `claude_browser_qa` 또는 main Codex가 실제 호출과 동일한 target/options로 `npm.cmd run qa:claude-browser -- --dry-run`을 실행해 실행 인자, `.env.local` 인증 bootstrap 설정, 고정 MCP config를 점검한다. 현재 dry-run은 Claude CLI 인증 상태, 외부 network 연결, MCP startup 성공을 보장하지 않으므로 실제 호출의 `CLAUDE_CLI_UNAVAILABLE`, 인증, MCP 연결 결과를 별도로 확인한다.
- Windows의 PowerShell execution policy가 `claude.ps1`을 차단할 수 있으므로 진단에는 `claude.cmd`를 사용한다. 저장소 실행기는 가능한 경우 설치된 native `claude.exe`를 직접 실행한다. VS Code 확장처럼 PATH 밖에 설치된 native CLI를 사용할 때는 사용자별 절대 경로를 저장소에 기록하지 말고 실행 환경의 `PFM_CLAUDE_EXECUTABLE`로 지정한다.
- Codex의 기본 sandbox는 Anthropic API와 MCP package 확인용 외부 네트워크를 차단할 수 있다. `ConnectionRefused` 또는 MCP list timeout이 발생하면 사용자 승인 범위에서 외부 네트워크 실행으로 재시도한다. sandbox 안의 실패를 Claude 인증 실패로 단정하지 않는다.
- `.codex/claude-browser-mcp.json`의 고정 버전을 `--strict-mcp-config`로 사용하고 `--setting-sources project`로 사용자 전역 hook/plugin/MCP를 제외한다. `@latest` 또는 사용자 전역 MCP 연결 결과를 저장소 QA 성공 조건으로 삼지 않는다.
- Claude Opus에게는 Playwright MCP를 우선 사용하게 하고, Playwright가 사용 불가능하거나 console, network, DOM/CSS, hydration 원인 분석이 필요하면 Chrome DevTools MCP를 사용하게 한다.
- 인증이 필요한 흐름은 실행기가 `.env.local`의 `PFM_LOGIN_ID`, `PFM_LOGIN_PASSWORD`로 same-origin login API를 호출하고 임시 init script에 access token만 기록해 정확한 localhost origin의 `sessionStorage`에 주입한다. Claude에는 `Read`를 포함한 built-in tool을 제공하지 않는다. 임시 파일은 실행 종료 시 개별 파일과 검증된 임시 디렉터리만 삭제한다.
- 인증 검증은 `--no-session-persistence`, Playwright `--isolated`, Chrome DevTools `--isolated`로 실행한다. credential, refresh token, Cookie, Authorization header를 Claude prompt, CLI 인자, stdout, screenshot 이름에 넣지 않는다.
- 작업별 prompt에는 변경 route와 핵심 행동, 대표 viewport, keyboard/focus 기대값, console/network 확인, screenshot 저장을 넣는다. screenshot과 기타 임시 산출물은 git이 무시하는 `test-results/` 아래에 두게 한다.
- 다음은 main Codex가 dev server를 먼저 준비한 후 `claude_browser_qa` 또는 main Codex가 사용하는 호출 형태다. `[변경 경로와 행동]`은 현재 작업에 맞게 구체화한다.

```powershell
npm.cmd run qa:claude-browser -- --route /simulation2 --task "[변경 경로와 행동]"
```

- 공개 route만 검증할 때는 `--skip-auth`를 사용한다. `--base-url`은 `http://localhost` 또는 `http://127.0.0.1`만 허용하며 배포 URL 검증에는 이 실행기를 사용하지 않는다.
- Claude 호출이 설치, 외부 네트워크 승인, 인증, 모델 권한, MCP 연결 문제로 실패하면 wrapper가 실행기의 stable error code와 실제 실패 사유를 main Codex에 반환한다. main Codex는 `.codex/config.toml`에서 노출된 project-level Playwright 또는 Chrome DevTools MCP로 같은 범위를 직접 검증한다. Claude 실행기를 확인하지 않고 바로 fallback하지 않는다.
- Claude가 회귀를 찾으면 main Codex가 원인을 확인하고 수정·정적 검증한 뒤 Claude Opus의 동일 핵심 흐름 재검증까지 완료한다.

[Context7 사용]
- Next.js, React, TypeScript, Radix UI, TanStack Query, Tailwind CSS, Vitest, Playwright, Three.js 등 라이브러리 API가 구현에 영향을 줄 때 우선 사용한다.
- 오래된 기억으로 API 시그니처, 옵션명, migration 동작을 단정하지 않는다.
- Context7 문서가 프로젝트 규칙과 충돌하면 프로젝트 규칙을 우선하고, 라이브러리 제약은 구현 범위 안에서 반영한다.
- 단순한 저장소 내부 네이밍, 계층 구조, 도메인 규칙 확인에는 Context7을 사용하지 않는다.

[Playwright 사용]
- UI 변경, route/page 동작 변경, form/interaction 변경, responsive layout 변경 후에는 가능한 경우 Playwright MCP로 실제 브라우저 검증을 수행한다.
- 검증 전에 필요한 dev server 또는 배포 URL 상태를 확인한다.
- 화면 검증은 최소한 변경된 주요 경로, 핵심 상호작용, 오류/빈 상태 중 현재 변경과 직접 관련된 범위를 포함한다.
- 민감한 계정이나 운영 데이터를 사용하지 않는다. 필요한 경우 로컬 테스트 데이터나 비인증 경로를 우선한다.
- Claude 위임 흐름의 로그인 계정은 저장소 실행기만 `.env.local`의 `PFM_LOGIN_ID`, `PFM_LOGIN_PASSWORD`에서 읽는다. Claude나 browser MCP가 이 파일을 읽게 하지 않는다.

[Chrome DevTools 사용]
- Playwright 검증 중 콘솔 오류, 네트워크 실패, DOM/CSS 문제, hydration 문제, 성능 문제가 보이면 Chrome DevTools MCP로 원인을 좁힌다.
- 네트워크 요청을 확인할 때 Authorization, Cookie, Set-Cookie, token 값을 응답에 그대로 쓰지 않는다.
- 일반적인 화면 smoke test는 Playwright를 우선하고, Chrome DevTools는 디버깅과 세부 검사가 필요할 때 사용한다.
- Chrome DevTools MCP가 현재 세션에 노출되어 있으면 `http://localhost:3000` 같은 로컬 dev server도 실제 브라우저 검증 대상으로 사용할 수 있다. local URL 열기, DOM/a11y snapshot, click/type/keyboard interaction, viewport resize, console/network 확인, screenshot 캡처를 수행할 수 있다.
- Playwright MCP에 열린 탭이 없거나 사용할 수 없더라도 Chrome DevTools MCP가 사용 가능하면 이를 대안으로 먼저 검토한다. DevTools의 `list_pages` 또는 새 local page 생성 가능 여부를 확인하기 전에는 브라우저 검증이 불가능하다고 결론내리지 않는다.
- local 검증 전에는 dev server가 실제로 listen 중인지 확인하고, 필요한 경우 `npm run dev`로 시작한다. 인증이 필요한 흐름에서는 사용자가 허가한 테스트 계정 또는 기존 로컬 세션만 사용하며 credential, Cookie, Authorization 값은 기록하지 않는다.
- Claude 위임 흐름의 인증은 Playwright MCP에 전달되는 일회성 init script가 담당한다. Chrome DevTools는 인증 세션을 공유한다고 가정하지 않고 비인증 진단 보조로 사용한다.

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
