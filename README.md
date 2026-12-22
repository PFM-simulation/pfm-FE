# CMSL (Computational Materials Science Laboratory)

## Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript
- **UI**: React 18, shadcn/ui, Tailwind CSS
- **Backend API**: PFM backend CMS API backed by MySQL
- **Deployment**: Vercel

## Prerequisites

- Node.js 24.12.0 and npm 11.6.2
- Python 3.12 for the standalone local PyCalphad phase calculator
- We recommend using nvm: [nvm Installation Guide](https://github.com/nvm-sh/nvm#installing-and-updating)

## Getting Started

### Install Dependencies

```sh
nvm install 24.12.0
nvm use 24.12.0
npm install
npm run setup:phase-calculator
```

`setup:phase-calculator`는 Python 3.12로 `.phase-calculator-venv`를 만들고
PyCalphad를 설치한다. Windows 표준 venv의 `Scripts/python.exe`, POSIX venv의
`bin/python`, Conda prefix의 `python.exe`를 모두 지원한다. Windows에 Python 3.12
명령이 없다면 먼저 프로젝트 내부 Conda 환경을 만든 뒤 setup을 실행할 수 있다.

```powershell
conda create --prefix .\.phase-calculator-venv python=3.12 pip -y
npm.cmd run setup:phase-calculator
```

### Environment Variables

Copy `.env.example` to `.env.local` and fill in the values:

```sh
cp .env.example .env.local
```

전체 변수 목록과 API base URL 폴백 체인은 [아키텍처 문서의 환경 변수 절](docs/architecture/architecture.md#환경-변수)을 참고한다.

### Development Server

```sh
npm run dev
```

### Build for Production

```sh
npm run build
```

## Project Structure

```
app/                    # Next.js App Router pages
├── layout.tsx          # Root layout
├── page.tsx            # Home page
├── board/              # Board pages (news, gallery)
├── people/             # People pages (professor, members, alumni)
├── research/           # Research pages
└── ...
components/
├── pages/              # Page-specific components
├── ui/                 # shadcn/ui components
└── ...
lib/                    # Utility functions
hooks/                  # Custom React hooks
public/                 # Static assets
```

---

## Git Flow Strategy

이 프로젝트는 **Git Flow** 브랜치 전략을 사용합니다.

### Branch Types

| Branch | Purpose | Base Branch | Merge To |
|--------|---------|-------------|----------|
| `main` | 프로덕션 배포 코드 | - | - |
| `develop` | 개발 통합 브랜치 | `main` | `main` |
| `feature/*` | 새 기능 개발 | `develop` | `develop` |
| `release/*` | 릴리즈 준비 | `develop` | `main`, `develop` |
| `hotfix/*` | 긴급 버그 수정 | `main` | `main`, `develop` |

### Branch Flow Diagram

```
main ─────●─────────────────●─────────────●──────
          │                 ↑             ↑
          │            (release)      (hotfix)
          │                 │             │
develop ──●──●──●──●──●─────●─────────────●──────
             │     ↑
         (feature) │
             │     │
feature/* ───●─────┘
```

### GitHub Issue 기반 브랜치 네이밍

**모든 작업은 GitHub Issue에서 시작합니다:**

1. GitHub에서 Issue 생성 (예: `갤러리 페이지 추가` → Issue #12)
2. Issue 번호를 브랜치 이름에 포함

**브랜치 네이밍 규칙:**
```
<type>/#<issue-number>-<short-description>

- type: feature, chore, fix, hotfix, release  중 하나
- issue-number: GitHub Issue 번호
- short-description: 영문 소문자, 단어는 하이픈(-)으로 연결
```

**Examples:**
| Issue | Issue 제목 | 브랜치 이름 |
|-------|-----------|------------|
| #12 | 갤러리 페이지 추가 | `feature/#12-gallery-page` |
| #25 | 다크모드 기능 구현 | `feature/#25-dark-mode` |
| #30 | 로그인 버그 수정 | `hotfix/#30-login-bug` |
| #35 | v1.2.0 릴리즈 | `release/#35-v1.2.0` |
| #42 | 회원가입 폼 유효성 검사 | `feature/#42-signup-validation` |
| #55 | 이미지 업로드 성능 개선 | `feature/#55-image-upload-perf` |

### Workflow

#### 1. 새 기능 개발 (Feature)

```sh
# 1. GitHub에서 Issue 생성 (예: #12 갤러리 페이지 추가)

# 2. develop에서 feature 브랜치 생성 (이슈 번호 포함)
git checkout develop
git pull origin develop
git checkout -b feature/#12-gallery-page

# 3. 개발 작업...
git add .
git commit -m "feat: 갤러리 페이지 추가 (#12)"

# 4. develop에 머지
git checkout develop
git merge feature/#12-gallery-page
git push origin develop

# 5. feature 브랜치 삭제
git branch -d feature/#12-gallery-page
```

#### 2. 릴리즈 준비 (Release)

```sh
# 1. GitHub에서 Release Issue 생성 (예: #35 v1.0.0 릴리즈)

# 2. develop에서 release 브랜치 생성
git checkout develop
git checkout -b release/#35-v1.0.0

# 3. 버전 업데이트, 버그 수정 등...
git commit -m "chore: prepare release v1.0.0 (#35)"

# 4. main에 머지 및 태그
git checkout main
git merge release/#35-v1.0.0
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin main --tags

# 5. develop에도 머지
git checkout develop
git merge release/#35-v1.0.0
git push origin develop

# 6. release 브랜치 삭제
git branch -d release/#35-v1.0.0
```

#### 3. 긴급 수정 (Hotfix)

```sh
# 1. GitHub에서 Hotfix Issue 생성 (예: #40 로그인 버그 긴급 수정)

# 2. main에서 hotfix 브랜치 생성
git checkout main
git checkout -b hotfix/#40-login-bug

# 3. 버그 수정...
git commit -m "fix: 로그인 버그 긴급 수정 (#40)"

# 4. main에 머지 및 태그
git checkout main
git merge hotfix/#40-login-bug
git tag -a v1.0.1 -m "Hotfix v1.0.1"
git push origin main --tags

# 5. develop에도 머지
git checkout develop
git merge hotfix/#40-login-bug
git push origin develop

# 6. hotfix 브랜치 삭제
git branch -d hotfix/#40-login-bug
```

### Commit Message Convention

```
<type>: <description> (#<issue-number>)

[optional body]
```

**Types:**
- `feat`: 새로운 기능
- `fix`: 버그 수정
- `docs`: 문서 변경
- `style`: 코드 포맷팅 (기능 변경 없음)
- `refactor`: 리팩토링
- `chore`: 빌드, 설정 변경

**Examples:**
```
feat: 갤러리 페이지 추가 (#12)
fix: 로그인 버그 수정 (#40)
docs: README 업데이트 (#5)
chore: dependencies 업데이트 (#22)
```

> **Tip**: 커밋 메시지에 `(#이슈번호)`를 포함하면 GitHub에서 자동으로 해당 이슈에 링크됩니다.

### Initial Setup

Git Flow를 처음 설정하는 경우:

```sh
# develop 브랜치 생성 (아직 없다면)
git checkout main
git checkout -b develop
git push -u origin develop
```

### Vercel Deployment

- `main` 브랜치 → Production 배포
- `develop` 브랜치 → Preview 배포 (선택사항)

#### Required PFM API Environment

Copy `.env.example` to `.env.local` for local development. `.env.local` is
intentionally ignored by Git and must contain machine-local values only.

PFM HTTP 인증·시뮬레이션 호출은 browser의 same-origin `/api/v1/*`를 거쳐
`app/api/v1/[...path]`가 PFM API 서버에 전달한다. Chat/catalog/Simulation/Job/Result/node 변경
WebSocket은 같은 PFM base URL의 scheme을 `ws:`/`wss:`로 바꿔 API 서버에 직접 연결한다.
Vercel의 Production, Preview, Development 환경에 아래 값을 등록한다.

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_PFM_API_URL` | Yes | PFM backend base URL. 예: `https://v2-dev.cmsl-kookmin.com` |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` | Yes for login | reCAPTCHA v2 checkbox site key. Embedded in the browser build. |
| `RECAPTCHA_SECRET_KEY` | Yes for login | Matching reCAPTCHA v2 secret key. Set only on the Next.js server; never use a `NEXT_PUBLIC_` prefix. |

Use a matching reCAPTCHA v2 checkbox key pair for each deployed hostname. For local development, add these lines to the ignored `.env.local` file and restart Next.js:

```dotenv
NEXT_PUBLIC_RECAPTCHA_SITE_KEY=your_site_key
RECAPTCHA_SECRET_KEY=your_secret_key
```

The login proxy rejects requests when `RECAPTCHA_SECRET_KEY` is absent and checks the Google verification hostname before forwarding credentials. The public PFM API login endpoint can still be called directly; enforce reCAPTCHA there as well before treating this as bot protection for the API itself.
| `NEXT_PUBLIC_PFM_API_BASE_URL` | Fallback | 구 이름. 신규 설정에서는 쓰지 않는다. |
| `NEXT_PUBLIC_EMAILJS_SERVICE_ID` | Yes | 미설정 시 `/contact` 프리렌더 실패로 빌드가 깨진다. |
| `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID` | Yes | 위와 동일 |
| `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY` | Yes | 위와 동일 |
| `GEMINI_API_KEY` | Yes | 서버 전용. `api/chat.js`에서 사용. |

PFM API URL이 누락되면 same-origin proxy가 `500 CONFIGURATION_ERROR`를 반환하고 direct
WebSocket도 시작할 수 없다. Browser WebSocket은 access token query를 사용하므로 credential URL을
로그나 문서에 기록하지 않는다. LLM worker URL은 PFM API origin으로 사용하지 않는다. 자세한 계약은
[아키텍처 문서의 환경 변수 절](docs/architecture/architecture.md#환경-변수)에 정리했다.

피드백 첨부 업로드는 50MiB까지 허용한다. Vercel Function의 요청 본문 제한을 피하기 위해
`next.config.ts`가 빌드 시 위 PFM API URL로 업로드 경로의 external rewrite를 만든다.
Vercel 환경마다 URL을 설정한 뒤 재배포하고, 배포된 환경에서 50MiB 업로드를 확인한다.

---

## License

MIT
