# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
npm run dev      # Development server (http://localhost:3000)
npm run build    # Production build
npm run start    # Production server
npm run lint     # ESLint check

# shadcn component 추가
npx shadcn@latest add [component-name]
```

## Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript (relaxed strict mode)
- **Styling**: Tailwind CSS with custom 24-column grid
- **UI Library**: shadcn/ui (40+ Radix UI components)
- **Animation**: Framer Motion, GSAP, @bsmnt/scrollytelling
- **State**: TanStack Query
- **Forms**: React Hook Form + Zod
- **Backend**: PFM backend API (MySQL CMS, JWT auth)
- **3D**: Three.js, @react-three/drei, VTK.js
- **AI**: Google Generative AI (Gemini)
- **Deployment**: Vercel

## Architecture

### Directory Structure

```
app/                    # Next.js App Router
├── layout.tsx          # Root layout (metadata, providers)
├── page.tsx            # Home (delegates to HomePage component)
├── board/              # News, Gallery (CRUD pages)
├── people/             # Professor, Members, Alumni
├── research/           # Research topic pages
└── [route]/page.tsx    # Each route renders a component from components/pages/

components/
├── ui/                 # shadcn/ui primitives (DO NOT modify directly)
├── pages/              # Page-specific components (HomePage, AdminPage, etc.)
├── reactbits/          # Custom animation components (BlurText, GradientText, etc.)
├── Header.tsx          # Global navigation header
├── LanguageProvider.tsx # i18n context (Korean/English)
└── ...

lib/
├── apiClient.ts        # PFM backend request, auth header, token refresh
├── api/                # resource-specific API helpers
└── utils.ts            # cn() utility for Tailwind class merging

hooks/
├── use-mobile.ts       # Mobile breakpoint detection
└── use-toast.ts        # Toast notifications
```

### Key Patterns

**Client Components**: Mark with `'use client'` directive for hooks, browser state, and animations.

**Internationalization**: Custom `useLanguage()` hook.
```tsx
const { t, language } = useLanguage();
// CMS fields: title (English), title_ko (Korean)
```

**24-Column Grid**: Custom Tailwind grid system.
```tsx
className="grid grid-cols-24 gap-4"
className="col-span-13"
```

**Data Fetching**: use `lib/api/*` helpers instead of direct endpoint calls in UI components.
```tsx
const content = await getCmsPageContent('home');
```

### CMS Resources

- `pages` - CMS page content (with `_ko` language variants)
- `publications` - Research papers
- `projects` - Research projects
- `notices` - News/announcements
- `gallery` - Image gallery

## Git Workflow

**Branch Naming** (GitHub Issue-based):
```
<type>/#<issue-number>-<description>
feature/#12-gallery-page
fix/#30-login-bug
hotfix/#40-urgent-fix
release/#35-v1.0.0
```

**Commit Convention**:
```
<type>: <description> (#<issue-number>)

feat: 갤러리 페이지 추가 (#12)
fix: 로그인 버그 수정 (#40)
```

**Branch Flow**:
- `main` → Production (Vercel auto-deploy)
- `develop` → Integration
- `feature/*` → New features (from develop)
- `hotfix/*` → Emergency fixes (from main)

## Codex Tools

### Plugins

| Command | Purpose |
|---------|---------|
| `/code-review` | PR code review |
| `/frontend-design` | UI component design/generation |

### MCP Servers

| MCP | Purpose |
|-----|---------|
| Serena | Codebase analysis, context understanding |
| Playwright | Browser automation for web testing; project registration is in `.codex/config.toml` |
| Chrome DevTools | Console, network, DOM/CSS, hydration debugging; project registration is in `.codex/config.toml` |

### Claude 브라우저 QA 에이전트

- Claude는 Codex가 네이티브 하위 에이전트 모델로 직접 선택하는 모델이 아니다. 이 저장소에서는 Codex의 `claude_browser_qa` 사용자 정의 하위 에이전트가 `npm.cmd run qa:claude-browser`를 실행하여 외부 Claude Code CLI의 `opus` 모델을 독립 검증기로 호출한다.
- UI/API 연동/route/반응형/접근성/focus/motion 변경 후에는 가능한 경우 `claude_browser_qa` 하위 에이전트에 localhost 브라우저 QA를 위임한다. 현재 Codex 클라이언트가 사용자 정의 하위 에이전트를 노출하지 않으면 main Codex가 같은 `npm.cmd run qa:claude-browser` 명령을 직접 실행한다.
- 호출 전 main Codex가 dev server를 시작하고 실제 listen port를 확인한 뒤 동일한 `--base-url`, `--route`, 인증 옵션으로 `npm.cmd run qa:claude-browser -- --dry-run`을 실행한다. 공개 route만 `--skip-auth`를 사용한다.
- 현재 세션의 도구 목록에 Playwright/Chrome DevTools가 보이지 않는다는 이유만으로 브라우저가 없다고 결론 내리지 않는다. 먼저 저장소 실행기를 확인하고, 실패하면 `.codex/config.toml`의 project-level Playwright/Chrome DevTools MCP를 직접 사용한다.
- Claude 실행기는 `.codex/claude-browser-mcp.json`을 `--strict-mcp-config`로 로드한다. Codex의 직접 fallback MCP와 Claude의 strict MCP는 서로 독립된 경로다.
- 새 Codex 세션이나 클라이언트 재시작 후 host terminal의 `codex -C <repo> mcp list --json`에서 `playwright`, `chrome_devtools`가 enabled인지 확인할 수 있다. Codex sandbox 안에서 다시 실행한 `codex` child process는 격리된 `C:\Users\CodexSandboxOffline\.codex`를 사용하여 MCP 0개로 오탐할 수 있으므로 host 설정의 근거로 사용하지 않는다.

## 웹 변경사항 로컬 브라우저 테스트 워크플로우 (필수)

**웹 관련 수정 후에는 `http://localhost:3000`을 실행하고 Playwright 또는 Chrome DevTools MCP로 직접 브라우저 테스트한 뒤 완료 처리한다.**

이 검증은 위의 Claude 브라우저 QA 에이전트를 우선 사용하고, Claude 호출 실패 시 project-level Playwright/Chrome DevTools MCP로 동일 범위를 직접 재검증한다.

### 트리거 조건

다음 중 하나라도 해당하면 localhost 브라우저 테스트가 필수다:
- UI 컴포넌트 추가/수정
- API 연동 (SSE, WebSocket, REST 등)
- 페이지 라우팅 변경
- 백엔드 수정 후 프론트 동작 확인
- 반응형, 접근성, 키보드 포커스, 모션 변경

### 필수 테스트 단계

```
1. 코드 수정 완료
2. npm run dev로 localhost 개발 서버 실행
3. Playwright MCP로 변경된 localhost 경로 접속
   - mcp__playwright__browser_navigate("http://localhost:3000/변경경로")
   - mcp__playwright__browser_snapshot()  ← 렌더링 확인
4. 핵심 기능과 접근성 확인
   - 버튼 클릭, 폼 입력, 키보드 이동, focus 복귀, 반응형 viewport 등
5. console과 network 확인
   - mcp__playwright__browser_console_messages()  ← 에러 없는지 확인
   - mcp__playwright__browser_network_requests()  ← 요청 실패와 중복 확인
6. 대표 viewport screenshot 캡처 후 태스크 완료 처리
```

Playwright MCP를 사용할 수 없으면 Chrome DevTools MCP의 local page 열기, DOM/a11y snapshot, click/type/keyboard interaction, viewport resize, console/network 확인, screenshot 기능으로 같은 범위를 검증한다. Playwright에서 오류가 발견되면 Chrome DevTools로 DOM/CSS, hydration, console, network 원인을 좁힌다.

배포 URL 검증과 git commit/push는 사용자가 명시적으로 요청한 경우에만 수행한다. 로컬 검증을 생략하고 배포 결과만으로 완료 처리하지 않는다.

### 테스트 체크리스트

| 확인 항목 | Playwright | Chrome DevTools 대안 |
|----------|------------|----------------------|
| 페이지 렌더링 | `browser_snapshot()` | DOM/a11y snapshot |
| 콘솔 에러 없음 | `browser_console_messages()` | console message 확인 |
| 네트워크 요청 정상 | `browser_network_requests()` | network request 확인 |
| UI 인터랙션 | `browser_click()`, `browser_fill_form()` | click/type/keyboard interaction |
| 반응형 | viewport resize | viewport resize |
| 스크린샷 캡처 | `browser_take_screenshot()` | screenshot |

### 테스트 URL

- **Local dev (기본)**: http://localhost:3000
- **Local PFM Simulation**: http://localhost:3000/simulation2
- **Production**: https://cmsl.kookmin.ac.kr
- **Vercel pfmfe**: https://cmsl-git-pfmfe-cmsls-projects.vercel.app
- **PFM Simulation**: https://pfm.cmsl-kookmin.com/simulation2

## UI Development Guidelines

1. Use `components/ui/` shadcn components first
2. Icons: `lucide-react`
3. Animation: `framer-motion` preferred
4. Responsive: `sm:`, `md:`, `lg:`, `xl:`, `2xl:` breakpoints
5. New shadcn components: `npx shadcn@latest add [name]`

## Environment Variables

Required in `.env.local`:
```
NEXT_PUBLIC_PFM_API_URL
GOOGLE_GENERATIVE_AI_API_KEY
NEXT_PUBLIC_EMAILJS_SERVICE_ID
NEXT_PUBLIC_EMAILJS_TEMPLATE_ID
NEXT_PUBLIC_EMAILJS_PUBLIC_KEY
NEXT_PUBLIC_TURNSTILE_SITE_KEY
```

## 주의 사항

/cmsl* 경로는 게시판을 다루는 게시판 앱이라 명명한다
/simulation2 경로는 pfm 시뮬레이션을 위한 pfm 시뮬레이션 앱 이라 명명한다.
시뮬레이션 앱과 게시판 앱은 같은 도메인에 있는 전혀 다른 앱 인것을 인지하고 개발한다.
시뮬레이션 앱은 자체 개발한 백엔드를 기반으로 동작한다.
게시판 앱은 superbase를 기반으로 하는 백엔드를 사용한다.
인증부터 모든 부분에 있어서 두 앱은 충돌해선 안된다.
단 cmsl 이라는 하나의 프론트 상에는 존재해야한다.
** 중요 ** 별도의 요청이 없다면 게시판 앱에 대한 수정은 지양한다.
